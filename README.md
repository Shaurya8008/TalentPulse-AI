# TalentPulse AI

A local workforce-intelligence workspace for the HCLTech synthetic HR capstone. React 19 serves ten analytical workspaces backed by FastAPI and the supplied Stage 2 scikit-learn pipelines. All data, fonts and calculations stay on the application host or in the local browser.

## Launch

Use Python 3.12 and Node.js 24 with npm. From this directory, build the frontend before starting the API. FastAPI serves the compiled application, client-side routes and API from a single origin.

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
npm ci --prefix frontend
npm run build --prefix frontend
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Open [TalentPulse](http://127.0.0.1:8000) or [the interactive API reference](http://127.0.0.1:8000/docs). Run commands from the monorepo root. If port 8000 is occupied, select another with `--port`.

For frontend development, start the API on port 8000 and run `npm run dev --prefix frontend` in another terminal. Open the local URL printed by Vite. Its development proxy forwards API requests to port 8000. Restart FastAPI after the first production build if it started before the build existed.

### Container deployment

```sh
docker compose up --build
```

The multi-stage Dockerfile builds the frontend and serves it from a non-root Python container on port 8080. Compose binds the host port to loopback. To stop it, run `docker compose down`. This repository does not require a database, cloud credentials or external inference services.

### Antideploy

Connect this GitHub repository in Antideploy as an app with a server. Select the default branch and use the repository root as the build context. Antideploy uses the root Dockerfile to build the React frontend and start FastAPI on the same origin. The image listens on port 8080 by default and respects an injected `PORT`. Use `/api/health` if prompted for a health check path. The first startup validates both saved models against the bundled holdout.

The demo needs no credentials or database. Custom Dockerfile eligibility depends on how the Antideploy account was created and its plan. [Antideploy Docker guide](https://antideploy.com/blog/how-to-deploy-a-docker-app-with-your-own-dockerfile)

## Demonstration

1. Open **Overview**. The metric strip distinguishes historical records from the shared holdout. Filter the landscape by department or select a point for its employee profile.
2. Open **Retention Intelligence**. Change either cutoff, highlight a department, or isolate one of the four segments. Choose Brush selection and drag a rectangle. Reset view clears the selection and restores the original axes. Shift-drag pans a zoomed view, and Ctrl-wheel zooms. The table and department summary follow the selection. CSV exports honor table search, filters, sorting and visible columns.
3. Open **Prediction Studio**. Load a held-out profile and run it. Save a comparison baseline, change one input, then run again. Both results come from the same fitted pipelines. Blank inputs use their fitted imputers. The editor limits values to the observed input ranges.
4. In **Model Observatory**, inspect acceptance targets, training-fold model selection, held-out curves, threshold analysis and regression errors. **Explainability** shows permutation importance, coefficients, signed local contributions and direct sensitivity runs.
5. **Data Quality** reconciles the supplied raw and cleaned files. **Dataset Explorer** includes all 5,500 employees. Use Cmd/Ctrl+K anywhere to search employees or navigate to another workspace. Display preferences are saved in browser local storage.

## Data and model contract

| Directory | Contents |
| --- | --- |
| data | Original extract, Stage 2 exploratory table, held-out predictions |
| models | Original classifier, regressor and optimized threshold |
| notebooks | Both original notebooks and a copy of the Stage 2 training script |
| reports | Project brief, graph report, audit log, evaluation metrics, permutation importances and training log |
| backend | Model bundle loader, source normalization, validated inference and analytical API |
| frontend | Strict TypeScript application, feature workspaces, accessible dialogs, ECharts views and TanStack employee table |
| tests | API integration and artifact parity checks |

The source contains 5,566 rows and 27 columns. Removing 66 exact duplicates leaves 5,500 unique historical records. Both Stage 2 models use the same stratified 80/20 split, with 1,100 employees held out. Earlier notebook outputs use a different evaluation cohort. The original Streamlit project and earlier artifacts are preserved in the parent workspace.

The model loader rebuilds inference inputs from raw records. It strips currency formatting, reconciles category labels, parses five date formats, treats negative distances as missing, derives days since joining from 1 January 2026, and computes role years divided by company years plus one. The model feature list comes from the fitted classifier. It excludes identifiers, demographics and both target outcomes. The fitted numerical and categorical imputers, scaler and one-hot encoder run within the saved pipelines. Regression outputs are clipped to 0–100 as in the training script.

The exploratory CSV uses its own median/mode imputations and date reference. Scenario inputs therefore come from the normalized raw profile, while the employee drawer shows recorded exploratory attributes. Extreme and negative monthly incomes remain in the supplied model data after currency parsing. The application preserves these observations for reproducibility.

Original dependency notes specify scikit-learn 1.8.0. The actual serialized Stage 2 estimators record **1.9.1**. The runtime requirements use the artifact version. On startup, the service compares both live predictions with every saved held-out prediction and stops on a mismatch. Models are loaded once per server process. Only load trusted local model artifacts.

### Evaluation

| Target | Required | Achieved on shared holdout | Result |
| --- | ---: | ---: | --- |
| Classification accuracy | ≥ 0.83 | 0.8882 | Met |
| ROC-AUC | ≥ 0.78 | 0.9204 | Met |
| Recall | ≥ 0.60 | 0.6990 | Met |
| Regression R² | ≥ 0.68 | 0.4459 | Unmet |
| Regression RMSE | ≤ 10.5 | 7.9645 | Met |

The optimized logistic-regression decision threshold is approximately 36%. At that cutoff, 205 held-out employees meet the risk criterion. Applying the illustrative performance cutoff of 75 leaves **89 employees**, or 8.1% of the holdout. The overview uses this intersection for retention exposure. Both thresholds can be adjusted in Retention Intelligence. Historical attrition is the observed departure rate across all 5,500 cleaned records.

Classification coefficients and local terms use log-odds. Regression coefficients and terms use score points before clipping. Local terms multiply each transformed feature by its fitted coefficient. The complete terms plus intercept recover the linear predictor. Permutation importance measures held-out score loss after shuffling a feature. Scenario differences measure model sensitivity. Neither supports causal employment claims.

## API and tests

Read-only endpoints cover health, overview, workforce, paginated employee search, individual profiles, retention, schema, quality, metrics, importance and individual explanations. The OpenAPI reference includes the dynamically constructed profile contract. Protected and unknown fields, unsupported categories and out-of-range inputs return validation errors.

- `POST /api/predict` accepts one complete profile. Retrieve an example from the `profile` field of `GET /api/employees/{employee_id}`.
- `POST /api/predict/batch` accepts an object with a `profiles` array of 1–256 profiles.
- `POST /api/scenario` accepts `baseline` and `alternative` profiles and returns predictions for both.

Run backend tests from the monorepo root in the activated environment.

```sh
python -m pip install -r tests/requirements.txt
python -m unittest discover -s tests -v
```

Run the browser suite against the running production build. It uses installed Google Chrome via Playwright, captures each workspace at 1440, 1280, 768 and 390 pixels, checks document overflow, and exercises inference, scenario comparisons, filters, CSV export, drawers, search, column visibility and theme switching.

```sh
cd frontend
APP_URL=http://127.0.0.1:8000 node qa.mjs
```

Screenshots go into the ignored test-results directory. Set CHROME_CHANNEL to use another installed Playwright-supported browser channel.

## Deployment scope

The bundled data is synthetic. The local demonstration has no authentication and sends the exploratory dataset to the browser. Before introducing real workforce records, restrict access at the server, minimize fields by role, use encrypted transport and storage, define consent and retention policies, and audit access and exports. Validate calibration, prediction errors and subgroup outcomes on representative, independently held-out organizational data. Monitor drift and feature availability. Excluding demographic inputs does not eliminate proxy effects. Require human review and an employee appeal process before using outputs in any consequential workflow.

### Score a new dataset

In **Prediction Studio**, download the CSV template, fill in the fitted feature columns and upload the file. The template includes one sample row. Replace it with your own records. Category names must match the schema in the profile editor or `GET /api/schema`. Supply `days_since_reference` as days from joining to 1 January 2026. Extra columns are ignored, and blank feature cells use the fitted imputers. The service accepts UTF-8 CSV files up to 2 MB and 5,000 records per upload. Valid rows are scored even when some records fail validation. The results export includes both predictions and any row errors. Uploads are processed in memory.
