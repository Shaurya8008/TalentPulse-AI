"""Read the original Stage 2 bundle and reconstruct its pre-imputation input."""
import hashlib
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from pydantic import ConfigDict, Field, create_model
from typing import Literal, Optional, Annotated

ROOT = Path(__file__).resolve().parents[1]
DATA, MODELS, REPORTS = (ROOT / name for name in ("data", "models", "reports"))
DATE_FORMATS = ["%m/%d/%Y", "%Y/%m/%d", "%d-%m-%Y", "%d-%b-%y", "%Y-%m-%d"]


def records(frame):
    return json.loads(frame.to_json(orient="records", double_precision=15))


def model_inputs(raw):
    frame = raw.drop_duplicates().set_index("employee_id").copy()
    frame.monthly_income = pd.to_numeric(frame.monthly_income.astype("string").str.replace(r"[^0-9.\-]", "", regex=True), errors="coerce")
    frame.department = frame.department.str.strip().str.title().replace({"Hr": "HR", "It": "IT"})
    frame.overtime = frame.overtime.str.strip().str.title()
    frame.business_travel = frame.business_travel.replace({"Travel_Rarly": "Travel_Rarely", "NonTravel": "Non-Travel"})
    frame.loc[frame.distance_from_home_km.lt(0), "distance_from_home_km"] = np.nan
    dates = pd.Series(pd.NaT, index=frame.index, dtype="datetime64[ns]")
    for fmt in DATE_FORMATS:
        dates = dates.fillna(pd.to_datetime(frame.date_of_joining, format=fmt, errors="coerce"))
    frame["days_since_reference"] = (pd.Timestamp("2026-01-01") - dates).dt.days
    frame["role_tenure_ratio"] = frame.years_in_current_role / (frame.years_at_company + 1)
    return frame


class Bundle:
    def __init__(self):
        self.classifier, self.regressor, self.threshold = [joblib.load(MODELS / f"{key}.pkl") for key in ("attrition_pipeline", "performance_pipeline", "threshold")]
        raw_path = DATA / "hr_attrition_performance.csv"
        self.version = hashlib.sha256(raw_path.read_bytes()).hexdigest()[:7]
        self.raw = pd.read_csv(raw_path)
        self.clean = pd.read_csv(DATA / "hr_cleaned.csv")
        held = pd.read_csv(DATA / "retention_predictions.csv").drop(columns="department")
        self.employees = self.clean.merge(held, on="employee_id", how="left", validate="one_to_one")
        self.features = list(self.classifier.feature_names_in_)
        self.inputs = model_inputs(self.raw)[self.features]
        scores = self.predict_frame(self.inputs.loc[held.employee_id])
        np.testing.assert_allclose(scores[:, 0], held.attrition_probability, atol=1e-10)
        np.testing.assert_allclose(scores[:, 1], held.predicted_performance, atol=1e-9)
        self.held = held
        self.schema = {}
        fields = {}
        for name in self.features:
            if name == "role_tenure_ratio":
                continue
            series = self.inputs[name].dropna()
            if pd.api.types.is_numeric_dtype(series):
                low, high = float(series.min()), float(series.max())
                self.schema[name] = {"min": low, "max": high}
                kind = Annotated[float, Field(ge=low, le=high, allow_inf_nan=False)]
            else:
                values = sorted(series.unique().tolist())
                self.schema[name] = {"options": values}
                kind = Literal[tuple(values)]
            fields[name] = (Optional[kind], ...)
        self.Profile = create_model("Profile", __config__=ConfigDict(extra="forbid"), **fields)

    def predict_frame(self, frame):
        return np.column_stack((self.classifier.predict_proba(frame)[:, 1], np.clip(self.regressor.predict(frame), 0, 100)))

    def infer(self, profiles):
        frame = pd.DataFrame(profiles).fillna(np.nan)
        numeric = [key for key, spec in self.schema.items() if "min" in spec]
        frame = frame.astype({key: float for key in numeric})
        frame["role_tenure_ratio"] = frame.years_in_current_role / (frame.years_at_company + 1)
        scores = self.predict_frame(frame[self.features])
        return [dict(probability=p, performance=s, priority=bool(p >= self.threshold and s >= 75)) for p, s in scores]
