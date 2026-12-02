# Project 031 report — Personal Finance Dashboard

Report date: **2026-12-02**. Curriculum: Level 4, Full-Stack Engineering. Product name: **Ledger**.

## Delivery status

**Implemented — PASS for local verification and the published application release.** At this application-release checkpoint, shared portfolio deployment and master index synchronization were pending; subsequent synchronization is tracked separately in the consolidated batch report. The original curriculum title and ID remain unchanged. Project 000 is separate from curriculum progress, and this project is not marked Completed.

| Release evidence | State |
| --- | --- |
| Public repository | [davidkairu1999/031-personal-finance-dashboard](https://github.com/davidkairu1999/031-personal-finance-dashboard), authorized ownership and public visibility verified |
| Verified application commit | [`68f30614905990a9fa452084c0d76e45472614e0`](https://github.com/davidkairu1999/031-personal-finance-dashboard/commit/68f30614905990a9fa452084c0d76e45472614e0) |
| Matching successful CI workflow | [Full-stack verification, run 46941410423](https://github.com/davidkairu1999/031-personal-finance-dashboard/actions/runs/46941410423) |
| Portfolio record/deployment | At this application-release checkpoint: pending; tracked separately in the consolidated batch report |
| Master index record | At this application-release checkpoint: pending; tracked separately in the consolidated batch report |
| Personal documentation review | Pending |
| Personal code walkthrough | Pending |
| Independent learner change | Pending; savings goals deliberately unimplemented |

## Delivered application scope

The React frontend provides transaction creation, editing and confirmed deletion; income/expense types; date/category filters; total income, expenses and balance; interactive category and chronological charts; accessible data tables; and monthly budget editing with progress. Loading, empty, validation, request failure and retry states are implemented. Amount input converts validated USD decimal text to integer cents. Unknown API responses are validated with Zod before entering application state.

The FastAPI backend exposes validated `/api` routes, `GET /api/health`, generated OpenAPI JSON and a local API reference. It persists transactions and budgets in SQLite using parameterized SQL, foreign keys, constraints and explicit transactions. An application factory owns configuration. The production frontend and API share a loopback origin; Host, Origin and mutation-header checks limit browser request exposure. There is no authentication or public backend deployment.

Transactions use positive integer cents, explicit income/expense types, server-assigned stable IDs, calendar dates and UTC creation timestamps. Budget limits allow zero and are unique by category/month. Summaries share half-open date filters with transaction lists. A zero budget has a null percentage; remaining cents can be negative. The six-category catalog and demonstration records are fictional.

## Architecture and engineering decisions

`models.py` defines strict Pydantic contracts; `db.py` owns file safety, schema and connection lifecycle; `service.py` implements finance operations and exact calculations; `app.py` maps HTTP requests to services. Frontend `api.ts` supplies the typed, runtime-validated client; `format.ts` performs decimal-input conversion; React components manage forms, filters and charts. See [architecture](architecture.md) for tables and endpoint contracts.

The database is identified by an application ID, schema version and ownership metadata. Existing files are inspected without adopting an unrelated database. Unsafe symlink/hardlink paths and foreign or malformed schemas are rejected. Each mutation holds a transaction and rolls back on failure. Read queries use deterministic ordering. Integer cents avoid binary floating-point currency arithmetic; percentages alone use rounded display values.

The source review led to explicit connection closure, immutable ownership inspection, aligned frontend/backend monetary limits, locally generated API documentation compatible with the content security policy, and controls that prevent editing stale budget data or dismissing a saving dialog. These are implementation decisions supported by review, not security certification claims.

## Verification evidence

| Area | Actual evidence |
| --- | --- |
| Backend tests | 86 pytest tests passed |
| Backend coverage | 375/394 statements (95.18%); 90/96 branches (93.75%); combined 94.90% |
| Backend quality/dependencies | Ruff lint/format and `pip check` passed; all 52 pinned packages audited with no known vulnerabilities |
| Packaging | Source distribution and wheel built successfully with the documented no-isolation command |
| Installed package | Fresh isolated environment, installed-package import, real HTTP CRUD, exact totals and persistence after server restart passed |
| Frontend tests and coverage | 37 tests in three files passed; statements 204/213 (95.77%), branches 148/169 (87.57%), functions 81/87 (93.10%), lines 139/139 (100%) |
| Frontend quality/build/audit | `npm ci`, ESLint, strict TypeScript and production build passed; `npm audit` reported zero vulnerabilities |
| Real full-stack browser tests | Seven tests passed in 7.5 seconds against the actual backend and SQLite database |
| Responsive/accessibility/screenshot review | No document overflow or page errors; zero configured axe violations; keyboard checks and actual screenshot capture/visual review passed at 375/768/1440px |
| Published application and remote CI | Application commit `68f30614905990a9fa452084c0d76e45472614e0` verified with successful matching run 46941410423; all 52 published file blobs matched local source and screenshots |

Backend negative tests cover invalid money/date types, invalid category relationships, transaction rollback, schema/path safety and mutation request boundaries. Other tests verify exact arithmetic, filter consistency, budget uniqueness, competing budget upserts, zero/empty states and seed behavior. CLI statements remain in the coverage denominator but are not executed by the unit suite; the separate installed-wheel check is additional evidence and does not change the coverage figure. Frontend component tests use controlled API responses and verify runtime validation, forms, recovery and chart tables. See [verification](verification.md) for measured scope and reproduction commands.

## Demonstration and documentation

[README](../README.md) covers reproducible installation and startup. [Architecture](architecture.md) documents the API and schema. [Learning guide](learning-guide.md) provides source-reading order, prediction/debugging exercises and interview prompts. [Demonstration](demo.md) contains the local walkthrough and verified screenshots. [Verification](verification.md) records actual QA and publication evidence. The [release checkpoint](release.md) links the verified immutable application revision and CI run.

No public full-stack demonstration is claimed. Actual full-page screenshots were captured and visually reviewed at [375px](screenshots/finance-375.png), [768px](screenshots/finance-768.png) and [1440px](screenshots/finance-1440.png), using the production frontend connected to the local backend.

## Limitations and pending learning

- Synthetic local use only: no real accounts, payments, banking data or public service deployment.
- No authentication; origin defenses are not user authorization.
- Six fixed categories, USD only, and amounts capped at 999,999,999 cents per transaction or budget.
- Summaries load matching records for small local datasets; no pagination or large-ledger performance claim.
- Concurrent edits to the same transaction use last-writer-wins behavior; this project does not implement collaborative revision conflicts.
- Dependency audits and automated accessibility tests are bounded checks, not universal safety or conformance guarantees.

Personal review, walkthrough and independent practice remain pending. This work does not establish personal mastery and must not be marked Completed.

The reserved independent challenge is to **add configurable savings goals with exact progress calculations, backend endpoints, frontend controls and focused tests**. It remains unimplemented.

## Draft résumé evidence

Draft implementation bullet, subject to personal review:

> Built a React/TypeScript and FastAPI finance dashboard with SQLite persistence, exact integer-cent calculations, transactional budgets and runtime API validation; verified 86 backend tests, 37 frontend tests, seven real full-stack browser tests and installed-package restart persistence.

This describes implemented, tested and published software. It does not claim that the learner independently authored every change or completed the reserved exercise. The subsequent documentation-only checkpoint's final published SHA will be recorded in the consolidated batch report after that checkpoint is committed, pushed and verified; it is not substituted for the application SHA above.
