# Verification record

Verification date: **2026-12-02**. **PASS — local verification and the published application release.** These checks use fictional records and isolated local databases. The public repository and matching successful GitHub Actions run were verified for the application commit recorded below. At this application-release checkpoint, shared portfolio and master index integration were pending; subsequent synchronization is tracked separately in the consolidated batch report.

## Backend checks

Runtime: Python **3.12.14**. The backend owns a project-local virtual environment and a pinned runtime/development dependency list.

| Check | Actual result |
| --- | --- |
| Ruff lint | Passed |
| Ruff formatting check | Passed |
| pytest | **86 passed** |
| Statement coverage | **375 / 394 statements, 95.18%** |
| Branch coverage | **90 / 96 branches, 93.75%** |
| Combined statement/branch coverage | **94.90%** |
| `pip check` | Passed; no broken requirements |
| Pinned dependency vulnerability audit | 52 pinned packages audited; no known vulnerabilities reported |
| Source distribution and wheel | Both built successfully with `python -m build --no-isolation` |
| Clean installed-wheel verification | Passed in a fresh virtual environment |

Coverage is measured for the `finance` package by pytest-cov. The CLI module's 19 statements and six branches are not executed by the unit suite. Separate installed-package checks exercise the CLI over real HTTP; their execution is not added to the pytest coverage percentage. The application, database, models and service modules each reached 100% within this measured unit-test scope. Coverage is a description of executed code, not a correctness guarantee.

The 86 tests cover exact arithmetic, transaction CRUD, half-open date boundaries, category-filter agreement, chronological summaries, empty data, strict numeric/calendar validation, budget uniqueness and zero-budget behavior. Failure tests cover invalid references, rollback after a partial transaction, seed rollback, and synchronized competing budget upserts. Database tests check ownership/version/schema rejection, preservation of foreign WAL databases, unsafe symlinks/hardlinks/sidecars, file replacement and connection closure. HTTP tests cover Host rebinding, missing/duplicate/untrusted Origin values, mutation headers, content type, local static serving and generated OpenAPI documentation.

The installed-wheel script verifies an import from that fresh environment's `site-packages` using Python `-I`, then launches the installed application on a loopback port. It creates a 12,345-cent transaction, restarts against the same SQLite file, confirms persistence and totals, updates the amount to 54,321 cents, deletes the transaction and confirms an empty ledger. It also runs `pip check`. This is real HTTP CRUD and restart persistence outside the source package directory.

Package artifacts are `backend/dist/project100_personal_finance-1.0.0.tar.gz` and `backend/dist/project100_personal_finance-1.0.0-py3-none-any.whl`. Generated local evidence includes `backend/coverage.json`, `backend/audit.json`, and `.qa/wheel-verification.log`; coverage and temporary logs are excluded from source control; the dependency audit report is included. A Starlette TestClient/HTTPX deprecation warning was observed without a test failure.

## Frontend and browser checks

Frontend checks use Node 24.22.3, the npm lockfile, strict TypeScript, Vitest, React Testing Library and V8 coverage.

| Check | Actual result |
| --- | --- |
| `npm ci` | Passed; 207 packages installed, 208 audited |
| ESLint | Passed |
| Strict TypeScript | Passed |
| Vitest/React Testing Library | **37 tests passed across three files** |
| Statement coverage | **204 / 213, 95.77%** |
| Branch coverage | **148 / 169, 87.57%** |
| Function coverage | **81 / 87, 93.10%** |
| Line coverage | **139 / 139, 100%** |
| Production build | Passed |
| `npm audit` | Zero vulnerabilities reported |
| Real full-stack browser suite | **Seven tests passed in 7.5 seconds** |
| Responsive layout | No document overflow at 375, 768 or 1440 CSS pixels |
| Accessibility | Zero axe violations in the configured checks at all three widths |
| Keyboard behavior | Skip link, dialog focus and Escape dismissal passed |
| Browser errors | No page errors in the responsive checks |
| Screenshot review | Actual screenshots at all three widths captured and visually reviewed |

V8 coverage includes frontend source files except the entry point, test setup and environment declaration. The 20 formatting tests, eight API-client tests and nine application tests cover decimal bounds/conversion, runtime response rejection, request methods and headers, filter construction, form drafts after failures, confirmed deletion/retry, zero/upsert budgets and chart data tables. Component tests use controlled API responses; actual persistence is tested separately in the browser and installed-package checks. Raw measured coverage is in `frontend/coverage/coverage-summary.json`.
The browser harness serves the production React build through the real FastAPI application on `127.0.0.1:8031`, using a newly created temporary SQLite database. The suite contains real transaction CRUD, exact-cent input validation, reload persistence, date/category filtering, chart/table comparisons, budget updates, empty states and recovery after an intentionally failed API request. Core successful workflows do not use mocked API responses. Responsive checks target 375, 768 and 1440 CSS pixels and include keyboard interactions and axe checks.

The seven browser tests passed against the actual backend and database. They comprise transaction CRUD and persisted deletion; half-open filtering/chart-table parity/empty state; zero-budget and unique persisted updates; network recovery; and one responsive/keyboard/accessibility test at each width. The narrow-screen transaction table deliberately scrolls within its own region, without overflowing the document.

Actual full-page captures are `docs/screenshots/finance-375.png` (375 × 3358), `finance-768.png` (768 × 2335), and `finance-1440.png` (1440 × 2189). All were visually inspected. See the [demonstration](demo.md#captured-application-screenshots). The browser harness owns its temporary database directory and uses graceful shutdown so the final runs leave no new temporary browser database directories.

## Reproduce

Install the pinned environments using the [README](../README.md), then run its complete verification command sequence. `frontend`'s `npm test` includes V8 coverage. Browser installation uses the project-local `.qa/browsers` directory, and `npm run test:e2e` starts its own isolated backend; port 8031 must be available. The installed-wheel verification requires the backend distribution build first.

The CI definition is [`.github/workflows/ci.yml`](../.github/workflows/ci.yml). The [matching successful application run](https://github.com/davidkairu1999/031-personal-finance-dashboard/actions/runs/46941410423) completed backend lint, formatting, tests, dependency checks, auditing, packaging, installed-wheel verification, frontend lint/type checking/tests/build/audit, and real full-stack browser tests. Its completed run/job result and logs confirm 86 backend tests, 37 frontend tests and seven browser tests, as well as the package and audit checks.

## Review and evidence boundaries

A separate source review examined monetary/date contracts, database ownership/path handling, transaction boundaries, origin/Host checks, runtime response validation, filter consistency and UI request lifecycle. Findings about connection closure, foreign-database side effects, frontend amount bounds, local API documentation, stale budget controls and busy-dialog dismissal were addressed in source. This review and the automated checks are not a security certification.

Audits report known dependency advisories available at execution time. Automated accessibility checks cover the configured cases and do not establish complete WCAG conformance. Local HTTP, synthetic records, a fixed category catalog and small-dataset aggregation are deliberate constraints. Personal documentation review, walkthrough and independent practice remain pending.

## Publication checkpoint

| Evidence | State |
| --- | --- |
| Public repository | [davidkairu1999/031-personal-finance-dashboard](https://github.com/davidkairu1999/031-personal-finance-dashboard), public ownership verified |
| Verified application commit | [`68f30614905990a9fa452084c0d76e45472614e0`](https://github.com/davidkairu1999/031-personal-finance-dashboard/commit/68f30614905990a9fa452084c0d76e45472614e0) |
| Matching successful GitHub Actions run | [Full-stack verification, run 46941410423](https://github.com/davidkairu1999/031-personal-finance-dashboard/actions/runs/46941410423) |
| Portfolio integration and live verification | At this application-release checkpoint: pending; tracked separately in the consolidated batch report |
| Master index synchronization | At this application-release checkpoint: pending; tracked separately in the consolidated batch report |

All 52 published file blobs at the application checkpoint matched the local files, including the screenshots; the working tree was clean and synchronized at that checkpoint. This documentation update records the already verified application release. See [release checkpoint](release.md) for the distinction between the immutable application commit and the subsequent documentation-only checkpoint.
