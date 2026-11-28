# PathFortune Finances

PathFortune Finances is a final-year AIML project developed with PathFortune Pvt Ltd. It demonstrates how a small business can review recorded income and expenses, spot spending that warrants a closer look, and explore budgets, forecasts, and what-if scenarios. The project combines a React and TypeScript frontend with a FastAPI backend, SQLite, pandas, and scikit-learn.

The [public demo](https://path-fortune-finances.vercel.app/) uses synthetic data. Use sample records only. The frontend is hosted on Vercel and calls a separately hosted API. The demo API may take time to wake up. Any edits may be visible to other visitors and may disappear after a restart.

## Run locally

Use Python 3.12 and Node.js 24. From the repository root, start the API in one terminal.

```bash
cd backend
python -m venv venv
source venv/bin/activate
python -m pip install -r requirements-dev.txt
python main.py
```

On Windows, activate the environment with `venv\Scripts\activate`. In a second terminal, start the frontend.

```bash
cd frontend
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The API runs on port 8000 and serves [interactive API documentation](http://localhost:8000/docs). On the first run, the API creates `backend/data/pathfortune.db` and seeds roughly two years of sample transactions and budgets. The seed history ends in July 2026, so the Overview uses the latest recorded month instead of today's month. Local changes are stored in SQLite between runs.

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:8000/api` | Backend URL used by the frontend. Set before starting or building Vite. |
| `DATABASE_URL` | Local SQLite file | Use a separate SQLite path to try the demo with fresh data. |
| `GEMINI_API_KEY` | Unset | Enables Gemini and sends workspace context to Google. Leave unset for local rule-based answers. |
| `GEMINI_MODEL` | `gemini-1.5-flash` | Override the legacy default with a model available to your API key. |

## Try a sample import

Save the following as a CSV, open **Import data**, and confirm that the date, amount, and type columns are mapped. XLSX files are supported too. Use Excel date cells or dates written as `YYYY-MM-DD`.

```csv
date,type,amount,description,category
2026-07-15,Income,12500,Sample consulting,Consulting
2026-07-16,Expense,1500,Sample supplies,Office Supplies
2026-07-16,Expense,1500,Sample supplies,Office Supplies
2026-07-17,Transfer,100,Sample invalid type,Other
```

With a fresh demo database this imports two rows, skips one duplicate, and reports one invalid row. Amounts must be finite and positive. The type carries the direction of the transaction. Correct invalid rows in the file and upload it again. A retry compares the date, amount, type, description, category, payment method, department, and vendor or customer. Matching text is trimmed and case-insensitive. Valid rows save together, and the report shows counts and up to 20 row details per issue category.

This duplicate check uses matching values because the source files have no required transaction identifier. It can therefore skip two legitimate records with exactly the same fields. Data imports add to the existing workspace, including its synthetic seed. The app has one ledger and does not track the provenance of individual records.

## How to read the figures

- **Recorded results.** Revenue is the sum of records marked Income. Expenses are the sum marked Expense. The app's net profit is the difference between those two sums. The current ledger aggregates recorded rows by transaction date and type and does not reconcile settlement status or account balances. The latest recorded month can be partial.
- **Cash-flow proxy.** The cash-flow series repeats the income-minus-expenses calculation. The app lacks the information needed to build a cash-flow statement, including reconciled cash settlements, financing and investing flows, and balances.
- **Health score.** The experimental score combines margin, revenue growth, positive net movement, expense ratio, budget adherence, and anomaly penalties using project-defined thresholds. It requires six consecutive recorded months and positive revenue in the latest two. If there are no budgets, the budget component is omitted and the available points are rescaled. Related measures can overlap, and the weights and ratings have not been externally validated.
- **Unusual spending.** Isolation Forest screens expense amounts and integer-encoded categories. A flagged record must also be unusually high relative to its category, using the category mean and standard deviation. A separate rule flags the latest recorded expense month when category spending is over 40% and ₹30,000 above the average of the preceding three recorded expense months. The model and thresholds are sensitive to the available history. Review the invoice and context before drawing conclusions.
- **Assistant.** The backend computes the figures and builds a context for Gemini. Gemini can still misstate figures or draw unsupported conclusions. The rule-based fallback answers supported questions using the same context, reports missing figures, and has limited language and date-range support. Check either response against the records. The app labels Gemini-generated and rule-based answers separately.

## Forecast evaluation

The comparison includes last observed value, a three-month moving average, linear regression, and ridge regression. The two regressions use the last three values and a month index. The candidates use the most recent consecutive sequence of recorded months. A missing month breaks the sequence because the app cannot tell whether a gap represents no activity or missing records.

For each historical cutoff, the app fits the candidates on the months through the cutoff, forecasts the requested number of months ahead, and compares the final prediction against the recorded value for that month. At longer horizons, each model feeds its own predictions into the next step. The app selects the candidate with the lowest mean absolute error (MAE) and also displays root mean squared error (RMSE), which gives more weight to large errors. Both are in rupees and can be computed when recorded results are zero or negative.

Six consecutive recorded months are required to produce a forecast. If there are fewer than three eligible historical cutoffs at the chosen horizon, the app uses the last recorded value and shows why model comparison is unavailable. The selected model then uses the full consecutive sequence for the future forecast. The historical errors informed model selection and are not an independent final test or evidence of performance on real businesses. Forecasts are point estimates. The app does not provide statistical prediction intervals.

## Security and storage

This is an academic prototype. The API has no authentication or per-business authorization. The same records can be read or edited by anyone with API access. The hosted SQLite file can reset and is not suitable for reliable retention. If enabled, Gemini receives the supplied workspace context, which can include transaction descriptions. Production use would require authentication, business-level authorization and data isolation, secured API access and rate limits, durable storage with backups and restore tests, audit logging, and an approved policy on what data can be sent to providers.

## Checks

```bash
cd backend
python -m pytest -q
```

The tests use disposable SQLite storage. Gemini calls are mocked. Run the frontend checks from `frontend/`.

```bash
npm run lint
npm run build
```

Frontend views are in `frontend/src/pages`. They call the FastAPI routes through `frontend/src/services/api.ts`. Financial and forecasting logic lives in `backend/app/services`, with API routes in `backend/app/api/endpoints`.

## Team

Built by a three-person team:

- **Krish**: data foundation, financial health score, budgets, anomaly detection
- **Arjun**: forecasting, scenario simulator, recommendations, smart alerts
- **Sarthak**: codebase audit and integration, grounded GenAI assistant, reports/exports, final polish, deployment

## License & Ownership

This project was developed as a final-year project in collaboration with **PathFortune Pvt Ltd**. All rights reserved. The code is shared for demonstration and academic evaluation only; it may not be copied, redistributed, or used commercially without permission from the project team and PathFortune Pvt Ltd.
