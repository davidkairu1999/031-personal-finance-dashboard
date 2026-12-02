import sqlite3

import pytest
from fastapi.testclient import TestClient

from finance import create_app

from .conftest import HEADERS, ORIGIN


def create(client, transaction, **changes):
    response = client.post("/api/transactions", json={**transaction, **changes})
    assert response.status_code == 201, response.text
    return response.json()


def test_health_schema_and_categories(client):
    assert client.get("/api/health").json() == {
        "status": "ok",
        "application": "project100-finance",
        "schema_version": 1,
    }
    assert len(client.get("/api/categories").json()) == 6
    assert "/api/transactions" in client.get("/openapi.json").json()["paths"]
    assert client.get("/docs").status_code == 200


def test_crud_and_restart_persistence(client, transaction, db_path):
    item = create(client, transaction)
    assert item["description"] == transaction["description"]
    assert item["created_at"].endswith("+00:00")
    payload = {**transaction, "description": " Updated groceries ", "amount_cents": 29}
    response = client.put("/api/transactions/" + item["id"], json=payload)
    assert response.status_code == 200
    assert response.json()["description"] == "Updated groceries"
    assert response.json()["created_at"] == item["created_at"]
    with TestClient(create_app(db_path), base_url=ORIGIN, headers=HEADERS) as reopened:
        stored = reopened.get("/api/transactions").json()
        assert len(stored) == 1
        assert stored[0]["amount_cents"] == 29
        assert reopened.delete("/api/transactions/" + item["id"]).status_code == 204
    assert client.get("/api/transactions").json() == []
    assert client.delete("/api/transactions/" + item["id"]).status_code == 404
    assert client.put("/api/transactions/unknown", json=transaction).status_code == 404


@pytest.mark.parametrize(
    "amount", [True, False, 1.0, 1.25, "12", 0, -1, 1_000_000_000, None]
)
def test_invalid_transaction_money(client, transaction, amount):
    assert (
        client.post(
            "/api/transactions", json={**transaction, "amount_cents": amount}
        ).status_code
        == 422
    )
    assert client.get("/api/transactions").json() == []


@pytest.mark.parametrize(
    "field,value",
    [
        ("occurred_on", "2026-02-29"),
        ("occurred_on", "2026-12-32"),
        ("occurred_on", "20261215"),
        ("occurred_on", "2026-2-01"),
        ("occurred_on", "2026-12-15T00:00:00"),
        ("occurred_on", 123),
        ("description", "  "),
        ("description", "x" * 161),
        ("description", 123),
        ("kind", "transfer"),
        ("category_id", "missing"),
        ("category_id", "food' OR 1=1 --"),
        ("category_id", "x" * 65),
        ("currency", "EUR"),
    ],
)
def test_invalid_transaction_fields(client, transaction, field, value):
    assert (
        client.post("/api/transactions", json={**transaction, field: value}).status_code
        == 422
    )
    assert client.get("/api/transactions").json() == []


def test_exact_arithmetic_dates_filters_and_chart_consistency(client, transaction):
    create(client, transaction, amount_cents=1, occurred_on="2026-11-30")
    first = create(client, transaction, amount_cents=10, occurred_on="2026-12-01")
    second = create(client, transaction, amount_cents=20, occurred_on="2026-12-31")
    create(client, transaction, amount_cents=999, occurred_on="2027-01-01")
    create(client, transaction, kind="income", category_id="salary", amount_cents=100)
    create(client, transaction, category_id="housing", amount_cents=50)
    params = {"start": "2026-12-01", "end": "2027-01-01"}
    summary = client.get("/api/summary", params=params).json()
    assert (
        summary["income_cents"],
        summary["expense_cents"],
        summary["balance_cents"],
    ) == (100, 80, 20)
    assert summary["transaction_count"] == 4
    assert sum(point["expense_cents"] for point in summary["trend"]) == 80
    assert sum(point["expense_cents"] for point in summary["categories"]) == 80
    assert [point["date"] for point in summary["trend"]] == sorted(
        point["date"] for point in summary["trend"]
    )
    params["category_id"] = "food"
    rows = client.get("/api/transactions", params=params).json()
    assert [row["id"] for row in rows] == [second["id"], first["id"]]
    summary = client.get("/api/summary", params=params).json()
    assert summary["expense_cents"] == sum(row["amount_cents"] for row in rows) == 30
    assert summary["income_cents"] == 0
    assert len(summary["categories"]) == 1
    assert (
        client.get("/api/summary", params={"start": "2027-01-01"}).json()[
            "expense_cents"
        ]
        == 999
    )
    assert (
        client.get("/api/summary", params={"end": "2026-12-01"}).json()["expense_cents"]
        == 1
    )


@pytest.mark.parametrize(
    "params",
    [
        {"start": "2026-12-01", "end": "2026-12-01"},
        {"start": "2026-12-02", "end": "2026-12-01"},
        {"start": "2026-02-30"},
        {"end": "no"},
        {"category_id": "unknown"},
    ],
)
def test_invalid_filters_both_routes(client, params):
    for endpoint in ["transactions", "summary"]:
        assert client.get("/api/" + endpoint, params=params).status_code == 422


def test_empty_summary_and_zero_budgets(client, transaction):
    empty = client.get("/api/summary").json()
    assert empty["balance_cents"] == empty["transaction_count"] == 0
    assert empty["trend"] == []
    assert all(row["expense_cents"] == 0 for row in empty["categories"])
    assert client.get("/api/budgets?month=2026-12").json() == []
    create(client, transaction, amount_cents=101)
    data = {"month": "2026-12", "amount_cents": 0}
    zero = client.put("/api/budgets/food", json=data).json()
    assert zero["percentage"] is None
    assert zero["remaining_cents"] == -101
    assert zero["spent_cents"] == 101
    data["amount_cents"] = 200
    updated = client.put("/api/budgets/food", json=data).json()
    assert updated["percentage"] == 50.5
    assert updated["remaining_cents"] == 99
    assert client.put("/api/budgets/food", json=data).status_code == 200
    assert len(client.get("/api/budgets?month=2026-12").json()) == 1
    assert client.get("/api/budgets?month=2027-01").json() == []
    assert client.delete("/api/budgets/food?month=2026-12").status_code == 204
    assert client.delete("/api/budgets/food?month=2026-12").status_code == 404


@pytest.mark.parametrize(
    "month", ["2026-13", "2026-00", "2026-1", "0000-01", "9999-12", "banana"]
)
def test_invalid_budget_months(client, month):
    assert (
        client.put(
            "/api/budgets/food", json={"month": month, "amount_cents": 100}
        ).status_code
        == 422
    )
    assert client.get("/api/budgets", params={"month": month}).status_code == 422


@pytest.mark.parametrize("value", [True, 1.0, "1", -1, None, 1_000_000_000])
def test_invalid_budget_money(client, value):
    assert (
        client.put(
            "/api/budgets/food", json={"month": "2026-12", "amount_cents": value}
        ).status_code
        == 422
    )


def test_budget_boundaries_and_invalid_reference(client, transaction):
    create(client, transaction, amount_cents=50, occurred_on="2026-12-31")
    create(client, transaction, amount_cents=300, occurred_on="2027-01-01")
    create(client, transaction, amount_cents=900, kind="income")
    data = {"month": "2026-12", "amount_cents": 40}
    assert client.put("/api/budgets/missing", json=data).status_code == 422
    budget = client.put("/api/budgets/food", json=data).json()
    assert (budget["spent_cents"], budget["percentage"]) == (50, 125)


def test_failed_update_preserves_original_and_sql_constraint(client, app, transaction):
    item = create(client, transaction)
    response = client.put(
        "/api/transactions/" + item["id"],
        json={**transaction, "category_id": "missing", "amount_cents": 5},
    )
    assert response.status_code == 422
    assert client.get("/api/transactions").json() == [item]
    with (
        pytest.raises(sqlite3.IntegrityError),
        app.state.finance.database.connect(write=True) as conn,
    ):
        conn.execute(
            "UPDATE transactions SET amount_cents=999 WHERE id=?", (item["id"],)
        )
        conn.execute("INSERT INTO budgets VALUES ('missing','2026-12',40)")
    assert client.get("/api/transactions").json() == [item]


def test_duplicate_budget_constraint_and_deterministic_order(client, app, transaction):
    first = create(client, transaction)
    second = create(client, transaction)
    assert [row["id"] for row in client.get("/api/transactions").json()] == sorted(
        [first["id"], second["id"]]
    )
    with (
        pytest.raises(sqlite3.IntegrityError),
        app.state.finance.database.connect(write=True) as conn,
    ):
        conn.execute("INSERT INTO budgets VALUES ('food','2026-12',1)")
        conn.execute("INSERT INTO budgets VALUES ('food','2026-12',2)")
    assert client.get("/api/budgets?month=2026-12").json() == []


def test_seed_once_preserves_changes(client, app):
    app.state.finance.seed()
    summary = client.get("/api/summary").json()
    assert summary["transaction_count"] == 8
    assert summary["income_cents"] == 480000
    assert summary["expense_cents"] == 228500
    assert len(client.get("/api/budgets?month=2026-12").json()) == 4
    assert client.delete("/api/transactions/01").status_code == 204
    app.state.finance.seed()
    assert client.get("/api/summary").json()["transaction_count"] == 7


def test_seed_refuses_existing_transactions(client, app, transaction):
    create(client, transaction)
    with pytest.raises(ValueError, match="empty"):
        app.state.finance.seed()
    assert client.get("/api/summary").json()["transaction_count"] == 1


def test_seed_operation_rolls_back_all_rows_on_budget_conflict(client, app):
    original = {"month": "2026-12", "amount_cents": 7}
    assert client.put("/api/budgets/food", json=original).status_code == 200
    with pytest.raises(sqlite3.IntegrityError):
        app.state.finance.seed()
    assert client.get("/api/transactions").json() == []
    assert len(client.get("/api/budgets?month=2026-12").json()) == 1
    with app.state.finance.database.connect() as conn:
        assert (
            conn.execute("SELECT 1 FROM metadata WHERE key='seeded'").fetchone() is None
        )


def test_competing_budget_upserts_preserve_unique_record(app, client):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    ready = Barrier(2)

    def write(amount):
        with TestClient(app, base_url=ORIGIN, headers=HEADERS) as connection:
            ready.wait(timeout=5)
            return connection.put(
                "/api/budgets/food", json={"month": "2026-12", "amount_cents": amount}
            ).status_code

    with ThreadPoolExecutor(max_workers=2) as executor:
        assert list(executor.map(write, [100, 200])) == [200, 200]
    rows = client.get("/api/budgets?month=2026-12").json()
    assert len(rows) == 1
    assert rows[0]["amount_cents"] in {100, 200}
