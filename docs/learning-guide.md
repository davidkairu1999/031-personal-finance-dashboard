# Learning guide

Status: personal study pending. Do not mark this project Completed until you have reviewed its documentation, explained the code and implemented an independent change yourself.

## Read in this order

1. `backend/src/finance/models.py`: boundaries between JSON, strict cents and calendar dates.
2. `backend/src/finance/db.py`: database identity, schema and connection ownership.
3. Backend service and routes: follow a transaction from validation to commit and response.
4. `frontend/src/api.ts` and `format.ts`: runtime response validation and exact decimal conversion.
5. `frontend/src/App.tsx`, transaction form and chart components: fetch state, forms and accessible summaries.
6. Backend tests and `frontend/e2e`: distinguish isolated component checks from actual browser/API/database tests.

## Predict, then inspect

- Predict the summary for a transaction dated exactly at the start and exactly at the end of the selected range.
- Explain why a zero budget cannot produce an ordinary spending percentage.
- Predict what JSON `true`, `1.5`, and `"100"` should do when sent as `amount_cents`.
- Add two temporary fictional records worth $0.10 and $0.20 and explain every representation between the input and SQLite.
- Stop the API while a form is open. Explain which data remains, which error appears and how recovery works.

## Debugging exercises

Trace a failing request in the browser network panel, the Pydantic model and the SQL constraint. Explain why each layer has a different responsibility. Inspect the database after a failed mutation and demonstrate that it has not partially changed. Compare the chart, table and API summary for a category-filtered interval.

## Interview prompts

- Why are binary floating-point dollars unsuitable for exact money totals?
- Why use half-open date intervals, and what happens at a month boundary?
- How does the application distinguish its database from an unrelated SQLite file?
- Why do parameterized values not replace the need for authorization or schema constraints?
- What does a successful browser test establish that a mocked component test cannot?
- What authentication, operational and privacy work would be needed before considering a real financial application?

## Reserved independent challenge — unimplemented

Add configurable savings goals with exact progress calculations, backend endpoints, frontend controls and focused tests. Decide explicitly whether progress is assigned manually or derived from income/expense records. Preserve integer cents. This exercise is reserved for the learner and is not part of the delivered implementation.
