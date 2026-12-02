import pytest
from fastapi.testclient import TestClient

from finance import create_app

ORIGIN = "http://127.0.0.1:8031"
HEADERS = {"Origin": ORIGIN, "X-Requested-With": "Project100"}


@pytest.fixture
def db_path(tmp_path):
    return tmp_path / "finance.sqlite3"


@pytest.fixture
def app(db_path):
    return create_app(db_path)


@pytest.fixture
def client(app):
    with TestClient(app, base_url=ORIGIN, headers=HEADERS) as connection:
        yield connection


@pytest.fixture
def transaction():
    return {
        "description": "Fictional groceries",
        "amount_cents": 1234,
        "kind": "expense",
        "category_id": "food",
        "occurred_on": "2026-12-15",
    }
