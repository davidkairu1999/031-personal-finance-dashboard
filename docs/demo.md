# Local demonstration

Ledger is a real React/FastAPI/SQLite application. Its backend is not publicly deployed, and GitHub Pages is not used to represent a running Python service. All records below are fictional.

**Implemented; local demonstration verified.** The [public source release](https://github.com/davidkairu1999/031-personal-finance-dashboard/tree/68f30614905990a9fa452084c0d76e45472614e0) has a [matching successful full-stack CI run](https://github.com/davidkairu1999/031-personal-finance-dashboard/actions/runs/46941410423). See the [release checkpoint](release.md). At this application-release checkpoint, portfolio and master index integration were pending; subsequent synchronization is tracked separately in the consolidated batch report.

## Start the application

Complete the [README installation](../README.md#run-locally), build the frontend, and run from the repository root:

```sh
backend/.venv/bin/python -m finance --db .data/finance.sqlite --frontend frontend/dist --port 8031 --seed
```

Open `http://127.0.0.1:8031`. The database path is local to this checkout. The seed is applied only once; restarting the same file preserves edits and does not restore deleted fixtures. To explore an empty ledger, choose a new database filename and omit `--seed`. Do not reuse an unrelated existing SQLite file.

The deterministic December 2026 fixtures contain eight transactions: $4,800.00 income, $2,285.00 expenses and a $2,515.00 net balance. The food category has $530.00 in expenses. These are fixture values, not financial measurements about a person.

## Reproducible walkthrough

1. Inspect the overview, select a cash-flow day, and open the daily and category data tables to compare exact values with the charts.
2. Choose **Add transaction**, enter a fictional description, select **Food**, and use a date inside December 2026. An amount of `12.345` is rejected; `12.34` is accepted as exactly 1,234 cents.
3. Reload the page. The saved transaction remains because the API persisted it in SQLite. Edit the amount to `0.30`, then use **Delete** and verify both **Keep transaction** and **Confirm deletion** behavior.
4. Select the food filter. Overview totals, category bars and transaction rows use the same filters. The start date is included and the end date is excluded. A range with no matching records shows zero totals and an empty state.
5. Set a monthly budget for **Other** to `0`. The application shows a zero-dollar limit without an invalid percentage. Edit it to `99.99` and reload to verify persistence and one budget per category/month. Budget calculations use the whole selected month, independently of the overview filters.
6. Stop the server normally and restart the same command. Persisted records remain. Use only synthetic data, and keep the service bound to loopback.

The automated browser suite runs equivalent workflows against a disposable database, including recovery after an intentionally failed summary request. The installed-wheel check separately proves persistence across a real server restart.

## Captured application screenshots

These images were captured on 2026-12-02 by the passing seven-test browser suite from the production frontend connected to its real local FastAPI/SQLite backend. All three captures were visually inspected. They are screenshots of the functioning application, not illustrations or fixture-only frontend previews.

| Viewport width | Actual full-page screenshot |
| --- | --- |
| 375px | [Mobile, 375 × 3358](screenshots/finance-375.png) |
| 768px | [Tablet, 768 × 2335](screenshots/finance-768.png) |
| 1440px | [Desktop, 1440 × 2189](screenshots/finance-1440.png) |

![Actual Ledger application at a 1440px viewport, showing the fictional December overview, interactive cash-flow/category charts, monthly budgets and persisted transactions.](screenshots/finance-1440.png)

At each width, the suite verified no document overflow and no axe violations in its configured checks, plus keyboard skip navigation, dialog focus and Escape dismissal. The narrow-screen transaction table uses an intentional horizontally scrollable region. These checks do not establish complete accessibility conformance.

## Limits

This is a local demonstration with six fixed categories, USD-only integer-cent amounts and no authentication. It does not connect to banks, payment services, investment accounts or personal financial records. Concurrent edits to one transaction use last-writer-wins behavior. Summary aggregation is designed for small local datasets. No public full-stack demo URL is claimed.
