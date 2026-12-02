"""Finance operations and deterministic calculations, independent of HTTP."""

import sqlite3
from datetime import UTC, date, datetime
from uuid import uuid4

from .db import Database
from .models import BudgetInput, TransactionInput, valid_date, valid_month


class MissingResource(ValueError):
    pass


class InvalidReference(ValueError):
    pass


def month_range(month: str) -> tuple[str, str]:
    valid_month(month)
    year, number = map(int, month.split("-"))
    next_month = date(year + (number == 12), 1 if number == 12 else number + 1, 1)
    return month + "-01", next_month.isoformat()


def filter_sql(
    start: str | None, end: str | None, category_id: str | None
) -> tuple[str, list[str]]:
    if start is not None:
        valid_date(start)
    if end is not None:
        valid_date(end)
    if start and end and start >= end:
        raise ValueError("End date must be later than start date")
    clauses, values = [], []
    for value, clause in [
        (start, "occurred_on >= ?"),
        (end, "occurred_on < ?"),
        (category_id, "category_id = ?"),
    ]:
        if value is not None:
            clauses.append(clause)
            values.append(value)
    return (" WHERE " + " AND ".join(clauses) if clauses else ""), values


class Finance:
    def __init__(self, database: Database):
        self.database = database

    def categories(self) -> list[dict]:
        with self.database.connect() as conn:
            return [
                dict(row)
                for row in conn.execute("SELECT * FROM categories ORDER BY name")
            ]

    @staticmethod
    def _category(conn: sqlite3.Connection, category_id: str) -> None:
        if (
            conn.execute(
                "SELECT id FROM categories WHERE id=?", (category_id,)
            ).fetchone()
            is None
        ):
            raise InvalidReference("Category does not exist")

    def transactions(
        self,
        start: str | None = None,
        end: str | None = None,
        category_id: str | None = None,
    ) -> list[dict]:
        where, values = filter_sql(start, end, category_id)
        with self.database.connect() as conn:
            if category_id is not None:
                self._category(conn, category_id)
            rows = conn.execute(
                "SELECT * FROM transactions"
                + where
                + " ORDER BY occurred_on DESC, id ASC",
                values,
            )
            return [dict(row) for row in rows]

    def save_transaction(
        self, data: TransactionInput, identifier: str | None = None
    ) -> dict:
        with self.database.connect(write=True) as conn:
            self._category(conn, data.category_id)
            if identifier is None:
                identifier = str(uuid4())
                conn.execute(
                    """INSERT INTO transactions
                    (id,description,amount_cents,kind,category_id,occurred_on,created_at)
                    VALUES (?,?,?,?,?,?,?)""",
                    (
                        identifier,
                        data.description,
                        data.amount_cents,
                        data.kind,
                        data.category_id,
                        data.occurred_on,
                        datetime.now(UTC).isoformat(),
                    ),
                )
            else:
                cursor = conn.execute(
                    """UPDATE transactions SET description=?,amount_cents=?,kind=?,
                    category_id=?,occurred_on=? WHERE id=?""",
                    (
                        data.description,
                        data.amount_cents,
                        data.kind,
                        data.category_id,
                        data.occurred_on,
                        identifier,
                    ),
                )
                if cursor.rowcount != 1:
                    raise MissingResource("Transaction does not exist")
            return dict(
                conn.execute(
                    "SELECT * FROM transactions WHERE id=?", (identifier,)
                ).fetchone()
            )

    def delete_transaction(self, identifier: str) -> None:
        with self.database.connect(write=True) as conn:
            if (
                conn.execute(
                    "DELETE FROM transactions WHERE id=?", (identifier,)
                ).rowcount
                != 1
            ):
                raise MissingResource("Transaction does not exist")

    def summary(
        self, start: str | None, end: str | None, category_id: str | None
    ) -> dict:
        where, values = filter_sql(start, end, category_id)
        with self.database.connect() as conn:
            if category_id is not None:
                self._category(conn, category_id)
            rows = list(
                conn.execute(
                    "SELECT * FROM transactions" + where + " ORDER BY occurred_on,id",
                    values,
                )
            )
            categories = list(conn.execute("SELECT * FROM categories ORDER BY name"))
        income = sum(row["amount_cents"] for row in rows if row["kind"] == "income")
        expense = sum(row["amount_cents"] for row in rows if row["kind"] == "expense")
        spending = {row["id"]: 0 for row in categories}
        trend: dict[str, dict] = {}
        for row in rows:
            point = trend.setdefault(
                row["occurred_on"],
                {
                    "date": row["occurred_on"],
                    "income_cents": 0,
                    "expense_cents": 0,
                    "balance_cents": 0,
                },
            )
            point[row["kind"] + "_cents"] += row["amount_cents"]
            point["balance_cents"] = point["income_cents"] - point["expense_cents"]
            if row["kind"] == "expense":
                spending[row["category_id"]] += row["amount_cents"]
        return {
            "start": start,
            "end": end,
            "income_cents": income,
            "expense_cents": expense,
            "balance_cents": income - expense,
            "transaction_count": len(rows),
            "categories": [
                {
                    "category_id": row["id"],
                    "name": row["name"],
                    "color": row["color"],
                    "expense_cents": spending[row["id"]],
                }
                for row in categories
                if category_id is None or row["id"] == category_id
            ],
            "trend": list(trend.values()),
        }

    @staticmethod
    def _budgets(conn: sqlite3.Connection, month: str) -> list[dict]:
        start, end = month_range(month)
        rows = conn.execute(
            """SELECT b.category_id,b.month,b.amount_cents,
            COALESCE((SELECT SUM(t.amount_cents) FROM transactions t
            WHERE t.category_id=b.category_id AND t.kind='expense'
            AND t.occurred_on>=? AND t.occurred_on<?),0) AS spent_cents
            FROM budgets b JOIN categories c ON c.id=b.category_id
            WHERE b.month=? ORDER BY c.name""",
            (start, end, month),
        )
        return [
            {
                **dict(row),
                "remaining_cents": row["amount_cents"] - row["spent_cents"],
                "percentage": round(row["spent_cents"] * 100 / row["amount_cents"], 2)
                if row["amount_cents"]
                else None,
            }
            for row in rows
        ]

    def budgets(self, month: str) -> list[dict]:
        with self.database.connect() as conn:
            return self._budgets(conn, month)

    def save_budget(self, category_id: str, data: BudgetInput) -> dict:
        with self.database.connect(write=True) as conn:
            self._category(conn, category_id)
            conn.execute(
                """INSERT INTO budgets VALUES (?,?,?)
                ON CONFLICT(category_id,month) DO UPDATE
                SET amount_cents=excluded.amount_cents""",
                (category_id, data.month, data.amount_cents),
            )
            return next(
                row
                for row in self._budgets(conn, data.month)
                if row["category_id"] == category_id
            )

    def delete_budget(self, category_id: str, month: str) -> None:
        valid_month(month)
        with self.database.connect(write=True) as conn:
            if (
                conn.execute(
                    "DELETE FROM budgets WHERE category_id=? AND month=?",
                    (category_id, month),
                ).rowcount
                != 1
            ):
                raise MissingResource("Budget does not exist")

    def seed(self) -> None:
        """Insert deterministic fictional fixtures once, within one transaction."""
        with self.database.connect(write=True) as conn:
            if conn.execute("SELECT 1 FROM metadata WHERE key='seeded'").fetchone():
                return
            if conn.execute("SELECT 1 FROM transactions LIMIT 1").fetchone():
                raise ValueError("Seed requires an empty transaction database")
            fixtures = [
                (
                    "01",
                    "Fictional studio salary",
                    480000,
                    "income",
                    "salary",
                    "2026-12-01",
                ),
                (
                    "02",
                    "December apartment",
                    145000,
                    "expense",
                    "housing",
                    "2026-12-01",
                ),
                (
                    "03",
                    "Neighborhood groceries",
                    18540,
                    "expense",
                    "food",
                    "2026-12-03",
                ),
                (
                    "04",
                    "Monthly transit pass",
                    12500,
                    "expense",
                    "transport",
                    "2026-12-04",
                ),
                ("05", "Weekend market", 16980, "expense", "food", "2026-12-08"),
                ("06", "Museum and cinema", 8800, "expense", "leisure", "2026-12-10"),
                ("07", "Weekly groceries", 17480, "expense", "food", "2026-12-15"),
                ("08", "Fictional book club", 9200, "expense", "leisure", "2026-12-18"),
            ]
            conn.executemany(
                "INSERT INTO transactions VALUES (?,?,?,?,?,?,?)",
                [(*row, "2026-12-01T12:00:00+00:00") for row in fixtures],
            )
            conn.executemany(
                "INSERT INTO budgets VALUES (?,?,?)",
                [
                    ("housing", "2026-12", 150000),
                    ("food", "2026-12", 65000),
                    ("transport", "2026-12", 20000),
                    ("leisure", "2026-12", 25000),
                ],
            )
            conn.execute("INSERT INTO metadata VALUES ('seeded','1')")
