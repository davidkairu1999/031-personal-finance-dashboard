# Personal Finance API

Python 3.12, FastAPI, and an owned SQLite database for fictional USD transactions.
See the repository README and docs for the complete frontend setup and verification.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -e . -r requirements-dev.txt
.venv/bin/python -m finance --db .data/finance.sqlite3 --port 8031 --seed --frontend ../frontend/dist
```

Open http://127.0.0.1:8031 and the generated schema at `/openapi.json`.
The locally rendered, generated API reference is at `/docs`. Mutation requests require an allowed
`Origin` and `X-Requested-With: Project100`; no CORS is enabled. The frontend uses
same-origin requests. This local synthetic-data application has no authentication
and must not be exposed publicly or used for actual financial information.
