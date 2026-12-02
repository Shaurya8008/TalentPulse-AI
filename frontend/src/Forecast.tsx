import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Header, Panel, Select, State } from "./ui";
import { Chart } from "./Chart";
import { avg, fmt, unique, useApi, useWorkspace, type Metrics } from "./data";
import { EmployeeTable } from "./Table";

export function Forecast() {
  const { held } = useWorkspace();
  const metrics = useApi<Metrics>("models/metrics");
  const [department, setDepartment] = useState("");
  if (!metrics.data)
    return <State error={metrics.error} retry={metrics.refetch} />;
  const selected = held.filter(
    (r) => !department || r.department === department,
  );
  const forecasts = selected.map((r) => r.predicted_performance);
  const observed = selected.map((r) => r.actual_performance);
  const actualMean = avg(observed),
    predictedMean = avg(forecasts);
  const bounds = Array.from({ length: 10 }, (_, i) => i * 10);
  const count = (values: number[]) =>
    bounds.map(
      (low) =>
        values.filter((v) => v >= low && (low === 90 ? v <= 100 : v < low + 10))
          .length,
    );
  const regression = metrics.data.regression.at(-1)!;
  return (
    <>
      <Header
        name="Performance forecast"
        desc="Compare next-year performance estimates with observed outcomes in the held-out cohort."
        action={
          <Select
            label="Forecast department"
            all="All departments"
            options={unique(held, "department")}
            value={department}
            onChange={setDepartment}
          />
        }
      />
      <div className="land-grid">
        <Panel
          name="Forecast and observed distributions"
          desc={
            fmt(selected.length) +
            " held-out employees · scores grouped in ten-point bands"
          }
        >
          <Chart
            height={305}
            label="Distribution of forecast and observed performance"
            option={{
              tooltip: {
                trigger: "axis",
                confine: true,
                renderMode: "richText",
              },
              xAxis: {
                type: "category",
                data: bounds.map((n) =>
                  n === 90 ? "90–100" : n + "–" + (n + 9),
                ),
              },
              yAxis: { type: "value" },
              series: [
                {
                  type: "bar",
                  name: "Observed",
                  data: count(observed),
                  itemStyle: { color: "#bccbc1" },
                  barMaxWidth: 22,
                },
                {
                  type: "bar",
                  name: "Forecast",
                  data: count(forecasts),
                  itemStyle: { color: "#39785f" },
                  barMaxWidth: 22,
                },
              ],
            }}
          />
          <div className="legend">
            <span>
              <i style={{ background: "#bccbc1" }} />
              Observed score
            </span>
            <span>
              <i style={{ background: "#39785f" }} />
              Forecast score
            </span>
          </div>
        </Panel>
        <Panel name="Cohort forecast" desc={department || "All departments"}>
          <div className="result-body">
            <small>Mean predicted score / 100</small>
            <strong>{fmt(predictedMean, 1)}</strong>
            <small>Mean observed score / 100</small>
            <strong>{fmt(actualMean, 1)}</strong>
            <p className="note">
              Mean absolute error for this selection is{" "}
              {fmt(
                avg(
                  selected.map((r) =>
                    Math.abs(r.actual_performance - r.predicted_performance),
                  ),
                ),
                2,
              )}{" "}
              points.
            </p>
          </div>
        </Panel>
      </div>
      <div className="model-foot">
        <strong>Regression target unmet</strong>
        <span>
          Full holdout R² {fmt(Number(regression.R2), 3)} · required ≥ 0.680
        </span>
        <Link to="/models?task=regression">
          Inspect evaluation <ArrowUpRight size={13} />
        </Link>
      </div>
      <EmployeeTable
        name="Employee forecasts"
        rows={selected}
        initial={[
          "employee_id",
          "department",
          "job_role",
          "predicted_performance",
          "actual_performance",
        ]}
      />
    </>
  );
}
