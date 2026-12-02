import csv
import io
from fastapi import Request
from pydantic import ValidationError
from typing import Annotated
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.gzip import GZipMiddleware
from pydantic import BaseModel, Field
from sklearn.metrics import roc_curve, precision_recall_curve
import numpy as np
import pandas as pd
from .domain import Bundle, ROOT, REPORTS, DATE_FORMATS, records

# One immutable bundle per worker, validated before the application accepts traffic.
bundle = Bundle()
Profile = bundle.Profile
app = FastAPI(title="TalentPulse", version="2.0")
app.add_middleware(GZipMiddleware, minimum_size=1000)
rows = records(bundle.employees)
lookup = {r["employee_id"]: r for r in rows}
held = [r for r in rows if r["attrition_probability"] is not None]


@app.get("/api/health")
def health():
    return {"status": "ready", "version": bundle.version, "threshold": bundle.threshold, "models": 2}


@app.get("/api/overview")
def overview():
    d, h = bundle.clean, bundle.held
    return dict(records=len(d), attrition=d.attrition.eq("Yes").mean(), engagement=d.engagement_survey_score.mean(),
                exposure=int(h.retention_priority.sum()), performance=h.predicted_performance.mean(), held=len(h))


@app.get("/api/workforce")
def workforce():
    return rows


@app.get("/api/employees")
def employees(q: str = "", offset: Annotated[int, Query(ge=0)] = 0, limit: Annotated[int, Query(ge=1, le=250)] = 50):
    matches = [r for r in rows if q.lower() in (r["employee_id"]+" "+r["department"]+" "+r["job_role"]).lower()]
    return {"total": len(matches), "rows": matches[offset:offset+limit]}


@app.get("/api/employees/{employee_id}")
def employee(employee_id: str):
    if employee_id not in lookup:
        raise HTTPException(404, "Employee ID was not found")
    profile = bundle.inputs.loc[[employee_id]].drop(columns="role_tenure_ratio")
    return {"employee": lookup[employee_id], "profile": records(profile)[0]}


@app.get("/api/retention")
def retention():
    return held


@app.get("/api/schema")
def schema():
    return bundle.schema


@app.post("/api/predict")
def predict(profile: Profile):
    return bundle.infer([profile.model_dump()])[0]


class Batch(BaseModel):
    profiles: Annotated[list[Profile], Field(min_length=1, max_length=256)]


@app.post("/api/predict/batch")
def batch(body: Batch):
    return bundle.infer([p.model_dump() for p in body.profiles])


@app.post("/api/predict/csv")
async def score_csv(request: Request):
    payload = bytearray()
    async for chunk in request.stream():
        if len(payload) + len(chunk) > 2_000_000:
            raise HTTPException(413, "CSV files must be at most 2 MB")
        payload.extend(chunk)
    from starlette.concurrency import run_in_threadpool
    return await run_in_threadpool(parse_and_score, payload)


def parse_and_score(payload):
    try:
        reader = csv.reader(io.StringIO(payload.decode("utf-8-sig"), newline=""), strict=True)
        headers = [value.strip().lower() for value in next(reader, [])]
        if len(headers) != len(set(headers)):
            raise HTTPException(422, "CSV contains duplicate column names")
        missing = set(bundle.schema) - set(headers)
        if missing:
            raise HTTPException(422, "Missing feature columns: " + ", ".join(sorted(missing)))
        results, profiles, positions = [], [], []
        for number, values in enumerate(reader, start=2):
            if not any(value.strip() for value in values):
                continue
            if len(results) >= 5000:
                raise HTTPException(413, "CSV files must contain at most 5,000 data records")
            row = dict(zip(headers, values))
            entry = {"record": number, "employee_id": row.get("employee_id", ""), "error": ""}
            results.append(entry)
            if len(values) != len(headers):
                entry["error"] = "Column count differs from the header"
                continue
            try:
                profile = Profile.model_validate({key: row[key].strip() or None for key in bundle.schema})
            except ValidationError as error:
                entry["error"] = "; ".join(f"{item['loc'][0]}: {item['msg']}" for item in error.errors())
                continue
            profiles.append(profile.model_dump())
            positions.append(entry)
        if not results:
            raise HTTPException(422, "CSV has no employee records")
        for entry, prediction in zip(positions, bundle.infer(profiles) if profiles else []):
            entry.update(prediction)
        return {"rows": results, "scored": len(profiles)}
    except (UnicodeDecodeError, csv.Error) as error:
        raise HTTPException(422, "Upload a valid UTF-8 CSV file") from error


class Scenario(BaseModel):
    baseline: Profile
    alternative: Profile


@app.post("/api/scenario")
def scenario(body: Scenario):
    a, b = bundle.infer([body.baseline.model_dump(), body.alternative.model_dump()])
    return {"baseline": a, "alternative": b}


@app.get("/api/models/metrics")
def metrics():
    h = bundle.held
    y, p = h.actual_attrition, h.attrition_probability
    fpr, tpr, _ = roc_curve(y, p)
    precision, recall, _ = precision_recall_curve(y, p)
    return {**{k: records(pd.read_csv(REPORTS / f"{k}_metrics.csv")) for k in ("classification", "regression")},
            "roc": list(zip(fpr, tpr)), "pr": list(zip(recall, precision))}


@app.get("/api/models/importance")
def importance():
    result = {}
    for key, model in [("classification", bundle.classifier), ("regression", bundle.regressor)]:
        imp = pd.read_csv(REPORTS / f"{key}_importance.csv")
        imp.columns = ["feature", "value"]
        weights = np.ravel(model.named_steps["model"].coef_)
        names = model.named_steps["prep"].get_feature_names_out()
        result[key] = {"importance": records(imp), "coefficients": [{"feature": n.split("__",1)[-1], "value": v} for n,v in sorted(zip(names,weights),key=lambda pair:-abs(pair[1]))]}
    return result


@app.get("/api/data-quality")
def quality():
    raw, clean = bundle.raw, bundle.clean
    missing = raw.isna()
    cols = list(raw.columns[missing.any()])
    blocks = np.array_split(np.arange(len(raw)), 24)
    audit = pd.read_csv(REPORTS / "data_quality_log.csv", index_col=0).iloc[:, 0].to_dict()
    return {"raw": len(raw), "clean": len(clean), "audit": audit, "missing": missing.sum()[cols].to_dict(),
            "matrix": [[i,j,round(float(missing[c].iloc[idx].mean()*100),2)] for i,idx in enumerate(blocks) for j,c in enumerate(cols)],
            "ages": [raw.age.dropna().tolist(), clean.age.tolist()],
            "formats": {fmt:int(pd.to_datetime(raw.date_of_joining,format=fmt,errors="coerce").notna().sum()) for fmt in DATE_FORMATS}}


@app.get("/api/models/explanation/{employee_id}")
def explanation(employee_id: str):
    if employee_id not in lookup:
        raise HTTPException(404, "Unknown employee")
    frame = bundle.inputs.loc[[employee_id]]
    contributions = {}
    for name, estimator in [("classification", bundle.classifier), ("regression", bundle.regressor)]:
        prep, model = estimator.named_steps["prep"], estimator.named_steps["model"]
        terms = np.ravel(prep.transform(frame)) * np.ravel(model.coef_)
        contributions[name] = {"intercept": float(np.ravel(model.intercept_)[0]), "terms": [
            {"feature": key.split("__",1)[-1], "value": value}
            for key, value in sorted(zip(prep.get_feature_names_out(), terms), key=lambda pair: -abs(pair[1]))]}
    settings = [("Original", {}), ("Income −10%", {"monthly_income":frame.monthly_income.iloc[0]*.9}),
                ("Income +10%", {"monthly_income":frame.monthly_income.iloc[0]*1.1}),
                ("Overtime yes", {"overtime":"Yes"}), ("Overtime no", {"overtime":"No"}),
                ("Satisfaction 1", {"job_satisfaction":1}), ("Satisfaction 5", {"job_satisfaction":5})]
    samples = pd.concat([frame.assign(**values) for _,values in settings])
    scores = bundle.predict_frame(samples)
    return {"contributions":contributions,"sensitivity":[{"label":name,"risk":p,"score":s}
            for (name,_),(p,s) in zip(settings,scores)]}


dist = ROOT / "frontend/dist"
if dist.is_dir():
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(404, "Unknown API route")
        return FileResponse(dist / "index.html")
