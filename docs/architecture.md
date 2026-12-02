# Architecture

The production React build and FastAPI API share one loopback origin. Vite is a development tool and production bundler; it does not replace the Python backend. There are no cross-repository runtime dependencies.

```mermaid
flowchart LR
  UI[React forms and dashboard] --> Client[Typed API client and Zod response validation]
  Client --> API[FastAPI routes and Pydantic contracts]
  API --> Service[Finance operations and summaries]
  Service --> DB[Owned SQLite database]
```

## Database

The database records application ownership and schema version 1. Startup rejects an unrelated database, unsupported schema or unsafe path. Connections enable foreign keys, close reliably and use explicit transactions. Mutations acquire a SQLite write transaction, and exceptions roll back. Parameterized SQL carries request values.

| Table | Purpose and important constraints |
| --- | --- |
| `metadata` | Application ownership marker |
| `categories` | Stable fictional category IDs, unique names and presentation colors |
| `transactions` | Stable ID, description, positive integer cents, income/expense kind, category foreign key, date and UTC creation timestamp |
| `budgets` | Composite primary key `(category_id, month)`, category foreign key, nonnegative integer cents |

Transaction dates and category/date combinations are indexed. Results have deterministic ordering. Transaction identifiers and timestamps are assigned by the server.

## Contracts and arithmetic

Each transaction is bounded to 1–999,999,999 cents. Budgets allow zero within the same upper limit. Booleans, floating-point values and numeric strings are invalid monetary JSON values. A browser decimal string is validated and converted to cents before transmission; it is never trusted as an authoritative dollar amount.

Dates are real calendar dates in `YYYY-MM-DD`, and months use `YYYY-MM`. Transaction lists, totals, category spending and trend values all use the same `[start, end)` bounds and optional category. The balance is income minus expenses. Category spending includes expenses only. Each trend row reports a day's income, expenses and net balance. Empty data produces zero totals and no fabricated activity.

Budgets describe a whole calendar month and are independent of the dashboard date range. A budget of zero returns a null percentage, while remaining cents can be negative. The UI explains zero-budget spending rather than dividing by zero. Budget updates are upserts against a database-enforced unique key.

## HTTP surface

| Method and route | Contract |
| --- | --- |
| `GET /api/health` | Application and schema health |
| `GET /api/categories` | Fixed fictional categories |
| `GET /api/transactions` | Optional `start`, `end`, `category_id` filters |
| `POST /api/transactions` | Create a validated transaction |
| `PUT /api/transactions/{id}` | Replace transaction values, preserving identity |
| `DELETE /api/transactions/{id}` | Delete an existing transaction |
| `GET /api/summary` | Same filters as transaction list; exact totals, categories and trend |
| `GET /api/budgets?month=YYYY-MM` | Configured budgets and full-month spending |
| `PUT /api/budgets/{category_id}` | Upsert `{month, amount_cents}` |
| `DELETE /api/budgets/{category_id}?month=YYYY-MM` | Remove a configured budget |

Generated `/openapi.json` is the authoritative machine-readable contract. `/docs` renders a local reference from that schema without external scripts. For mutation requests, include the allowed loopback `Origin` and `X-Requested-With: Project100` headers. The browser supplies Origin automatically. The application validates Host and Origin and does not enable unrestricted CORS.

## Boundaries and trade-offs

This is a single-user educational ledger with synthetic data, no authentication, no bank integration and no public service deployment. Origin checks reduce cross-site browser mutation risk; they are not user authentication. SQLite is appropriate for this local workload, and its serialized writes favor correctness over high write concurrency. Categories are a fixed catalog. USD-only integer cents deliberately avoid exchange rates and decimal-money ambiguity. Accessibility checks and automated tests provide evidence for the tested cases, not a security or accessibility certification.

Reference documentation: [FastAPI testing](https://fastapi.tiangolo.com/tutorial/testing/), [Pydantic strict mode](https://pydantic.dev/docs/validation/latest/concepts/strict_mode/), [Vite guide](https://vite.dev/guide/).
