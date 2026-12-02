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
