"""Connection ownership, schema validation, and transactional SQLite access."""

import os
import sqlite3
import stat
from collections.abc import Iterator
from contextlib import closing, contextmanager
from pathlib import Path

APPLICATION_ID = 0x50313031
SCHEMA_VERSION = 1
OWNER = "project100-personal-finance"
CATEGORIES = [
    ("salary", "Salary", "#086b57"),
    ("housing", "Housing", "#5b50b5"),
    ("food", "Food", "#cc6d22"),
    ("transport", "Transport", "#2875a8"),
    ("leisure", "Leisure", "#ac4777"),
    ("other", "Other", "#60727a"),
]
SCHEMA = [
    "CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
    """CREATE TABLE categories (
        id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, color TEXT NOT NULL)""",
    """CREATE TABLE transactions (
        id TEXT PRIMARY KEY,
        description TEXT NOT NULL CHECK(length(trim(description)) BETWEEN 1 AND 160),
        amount_cents INTEGER NOT NULL CHECK(typeof(amount_cents)='integer'
            AND amount_cents BETWEEN 1 AND 999999999),
        kind TEXT NOT NULL CHECK(kind IN ('income','expense')),
        category_id TEXT NOT NULL REFERENCES categories(id),
        occurred_on TEXT NOT NULL CHECK(length(occurred_on)=10),
        created_at TEXT NOT NULL)""",
    "CREATE INDEX transactions_date ON transactions(occurred_on, id)",
    "CREATE INDEX transactions_category ON transactions(category_id, occurred_on)",
    """CREATE TABLE budgets (
        category_id TEXT NOT NULL REFERENCES categories(id),
        month TEXT NOT NULL CHECK(length(month)=7),
        amount_cents INTEGER NOT NULL CHECK(typeof(amount_cents)='integer'
            AND amount_cents BETWEEN 0 AND 999999999),
        PRIMARY KEY (category_id, month))""",
]


class DatabaseError(ValueError):
    """An unsafe path, foreign database, or unsupported schema was rejected."""


def safe_path(path: Path) -> Path:
    path = path.absolute()
    if path.suffix not in {".db", ".sqlite", ".sqlite3"}:
        raise DatabaseError("Database path must end in .db, .sqlite, or .sqlite3")
    for part in [path, *path.parents]:
        if part.is_symlink():
            raise DatabaseError("Database path cannot contain symbolic links")
    if path.exists():
        info = path.stat()
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
            raise DatabaseError("Database must be a regular file with one link")
    for ending in ["-wal", "-shm", "-journal"]:
        sidecar = path.with_name(path.name + ending)
        if sidecar.is_symlink() or (
            sidecar.exists() and (not sidecar.is_file() or sidecar.stat().st_nlink != 1)
        ):
            raise DatabaseError("Unsafe database sidecar rejected")
    return path


class Database:
    def __init__(self, path: Path):
        self.path = safe_path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        if self.path.exists():
            self._validate_existing()
        else:
            for ending in ["-wal", "-shm", "-journal"]:
                if self.path.with_name(self.path.name + ending).exists():
                    raise DatabaseError("Orphaned database sidecar rejected")
            fd = os.open(self.path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
            os.close(fd)
            with self._connection() as conn:
                conn.execute("BEGIN IMMEDIATE")
                for statement in SCHEMA:
                    conn.execute(statement)
                conn.execute(f"PRAGMA application_id={APPLICATION_ID}")
                conn.execute(f"PRAGMA user_version={SCHEMA_VERSION}")
                conn.execute("INSERT INTO metadata VALUES (?, ?)", ("owner", OWNER))
                conn.executemany("INSERT INTO categories VALUES (?, ?, ?)", CATEGORIES)
                conn.commit()
        info = self.path.stat()
        self.identity = (info.st_dev, info.st_ino)

    def _validate_existing(self) -> None:
        try:
            with closing(
                sqlite3.connect(self.path.as_uri() + "?mode=ro&immutable=1", uri=True)
            ) as conn:
                app_id = conn.execute("PRAGMA application_id").fetchone()[0]
                version = conn.execute("PRAGMA user_version").fetchone()[0]
                if app_id != APPLICATION_ID or version != SCHEMA_VERSION:
                    raise DatabaseError("Existing database is unrelated or unsupported")
                owner = conn.execute(
                    "SELECT value FROM metadata WHERE key=?", ("owner",)
                ).fetchone()
                if owner != (OWNER,):
                    raise DatabaseError("Database ownership marker does not match")
                expected = {"metadata", "categories", "transactions", "budgets"}
                actual = {
                    row[0]
                    for row in conn.execute(
                        "SELECT name FROM sqlite_master WHERE type='table'"
                    )
                }
                if actual != expected:
                    raise DatabaseError(
                        "Database schema does not match the application"
                    )
                conn.execute("SELECT id,name,color FROM categories LIMIT 0")
                conn.execute(
                    "SELECT id,description,amount_cents,kind,category_id,"
                    "occurred_on,created_at FROM transactions LIMIT 0"
                )
                conn.execute(
                    "SELECT category_id,month,amount_cents FROM budgets LIMIT 0"
                )
        except sqlite3.DatabaseError as exc:
            raise DatabaseError("Existing file is not a valid owned database") from exc

    @contextmanager
    def _connection(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(
            self.path.as_uri() + "?mode=rw", uri=True, timeout=10, isolation_level=None
        )
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys=ON")
        try:
            yield conn
        finally:
            conn.close()

    @contextmanager
    def connect(self, *, write: bool = False) -> Iterator[sqlite3.Connection]:
        safe_path(self.path)
        info = self.path.stat()
        if (info.st_dev, info.st_ino) != self.identity:
            raise DatabaseError("Database file was replaced; restart after inspection")
        with self._connection() as conn:
            conn.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            try:
                yield conn
                conn.commit()
            except BaseException:
                conn.rollback()
                raise
