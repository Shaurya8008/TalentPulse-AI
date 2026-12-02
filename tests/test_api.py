import unittest
from fastapi.testclient import TestClient
from backend.main import app, bundle


class PlatformTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def test_artifact_contracts_and_routes(self):
        for path in ["health", "overview", "workforce", "retention", "employees?limit=10", "schema", "models/metrics", "models/importance", "data-quality"]:
            with self.subTest(path=path):
                self.assertEqual(self.client.get("/api/" + path).status_code, 200)
        self.assertEqual(self.client.get("/api/overview").json()["exposure"], int(bundle.held.retention_priority.sum()))

    def test_every_held_out_prediction_through_api(self):
        for start in range(0, len(bundle.held), 128):
            cohort = bundle.held.iloc[start:start+128]
            from backend.domain import records
            profiles = records(bundle.inputs.loc[cohort.employee_id].drop(columns="role_tenure_ratio"))
            response = self.client.post("/api/predict/batch", json={"profiles": profiles})
            self.assertEqual(response.status_code, 200, response.text[:180])
            for result, row in zip(response.json(), cohort.itertuples()):
                self.assertAlmostEqual(result["probability"], row.attrition_probability, places=10)
                self.assertAlmostEqual(result["performance"], row.predicted_performance, places=9)
                self.assertEqual(result["priority"], row.retention_priority)

    def test_scenario_and_input_validation(self):
        sample = self.client.get("/api/employees/"+bundle.held.employee_id.iloc[0]).json()["profile"]
        base = self.client.post("/api/predict", json=sample).json()
        changed = {**sample, "overtime": "Yes" if sample["overtime"]=="No" else "No"}
        result = self.client.post("/api/scenario", json={"baseline":sample,"alternative":changed}).json()
        for key in ["probability", "performance"]:
            self.assertAlmostEqual(base[key], result["baseline"][key], places=10)
        self.assertEqual(base["priority"], result["baseline"]["priority"])
        self.assertNotEqual(base["probability"], result["alternative"]["probability"])
        for invalid in [{**sample,"gender":"Male"},{**sample,"job_satisfaction":15},{**sample,"department":"Unknown"},{}]:
            self.assertEqual(self.client.post("/api/predict",json=invalid).status_code,422)
        self.assertEqual(self.client.get("/api/employees/unknown").status_code,404)
        self.assertEqual(self.client.get("/api/models/explanation/"+bundle.held.employee_id.iloc[0]).status_code,200)

    def test_csv_scores_valid_rows_and_reports_invalid_rows(self):
        import csv
        import io

        sample_id = bundle.held.employee_id.iloc[0]
        sample = self.client.get("/api/employees/" + sample_id).json()["profile"]
        source = io.StringIO()
        writer = csv.DictWriter(source, fieldnames=["employee_id", *sample])
        writer.writeheader()
        writer.writerow({"employee_id": sample_id, **sample})
        writer.writerow({"employee_id": "invalid", **sample, "department": "Unknown"})
        writer.writerow({"employee_id": "missing-features"})
        response = self.client.post("/api/predict/csv", content=source.getvalue().encode())
        self.assertEqual(response.status_code, 200, response.text)
        result = response.json()
        self.assertEqual(result["scored"], 2)
        self.assertAlmostEqual(result["rows"][0]["probability"], bundle.held.attrition_probability.iloc[0])
        self.assertIn("department", result["rows"][1]["error"])
        self.assertEqual(result["rows"][2]["error"], "")
        self.assertEqual(self.client.post("/api/predict/csv", content=b"employee_id\n1").status_code, 422)
