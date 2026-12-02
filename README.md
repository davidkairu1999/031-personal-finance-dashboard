# Ledger — Personal Finance Dashboard

Project 031 of Project 100. A local React + FastAPI application for exploring fictional USD income, spending and monthly budgets. Transactions and budgets persist in SQLite; the browser talks to the real API.

## Run locally

Requirements: Python 3.12 and Node 24.22.3 (see `.nvmrc`). No global installation changes are required.

```sh
python3.12 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements-dev.txt
backend/.venv/bin/python -m pip install --no-build-isolation -e backend
cd frontend
npm ci
npm run build
cd ..
backend/.venv/bin/python -m finance --db .data/finance.sqlite --frontend frontend/dist --port 8031 --seed
```

Open <http://127.0.0.1:8031>. The seed contains fictional December 2026 records. Omit `--seed` for an empty transaction ledger. Reusing the same database preserves your changes. The API is loopback-only; this educational application has no authentication and must not be exposed publicly.

For frontend development, keep the API running and run `npm run dev` inside `frontend`; its loopback Vite server proxies `/api`. Production serves both layers from one origin.

## Behavior

- Create, edit and delete income or expense transactions, with category and calendar dates.
- Filter a half-open date interval `[start, end)` and an optional category; the table and summary use identical filters.
- Inspect total income, expenses, balance, chronological activity and category spending, with accessible tabular values.
- Set a unique monthly budget for each category, including a zero budget. Budget progress uses that whole month, independently of transaction filters.
- See loading, empty, validation, retry and deletion-confirmation states.

Amounts are positive integer cents for transactions and nonnegative integer cents for budgets. USD is the only currency. No bank, payment or account connection exists. Use fictional records only.

## Verification

```sh
cd backend
.venv/bin/ruff check --config pyproject.toml . ../scripts
.venv/bin/ruff format --config pyproject.toml --check . ../scripts
.venv/bin/pytest --cov=finance --cov-branch --cov-report=term-missing --cov-report=json
.venv/bin/python -m pip check
.venv/bin/pip-audit --disable-pip --no-deps -r requirements-dev.txt
.venv/bin/python -m build --no-isolation
cd ..
backend/.venv/bin/python scripts/verify_wheel.py
cd frontend
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm audit
```

The browser suite starts an isolated real backend and SQLite database, drives the production frontend and captures actual screenshots. Inside `frontend`, install its project-local browser with `PLAYWRIGHT_BROWSERS_PATH=../.qa/browsers npx playwright install chromium`. CI installs Chromium with its system dependencies.

See [architecture](docs/architecture.md), [verification](docs/verification.md), [demonstration](docs/demo.md), [learning guide](docs/learning-guide.md) and [project report](docs/project-report.md). OpenAPI is available at `/openapi.json`, with a local schema reference at `/docs`.

Personal documentation review, code walkthrough and the independent savings-goal exercise remain pending. Implementation does not establish personal mastery.
