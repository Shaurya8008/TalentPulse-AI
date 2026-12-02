import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { Header, Panel, State } from "./ui";
import { Chart, bars, hist, line } from "./Chart";
import {
  fmt,
  pct,
  avg,
  title,
  useWorkspace,
  useApi,
  type Metrics,
  type Metric,
  type ModelKind,
  type Importance,
} from "./data";
export function Bench({ data }: { data: Metric[] }) {
  const keys = Object.keys(data[0]);
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {keys.map((k) => (
              <th key={k}>{k}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((r, i) => (
            <tr key={i}>
              {keys.map((k) => (
                <td key={k}>
                  {typeof r[k] === "number" ? fmt(r[k], 3) : r[k]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Models() {
  const [params] = useSearchParams();
  const { held, health, open } = useWorkspace(),
    q = useApi<Metrics>("models/metrics"),
    [kind, setKind] = useState<ModelKind>(
      params.get("task") === "regression" ? "regression" : "classification",
    ),
    [t, setT] = useState(Math.round(health.threshold * 100));
  if (!q.data) return <State error={q.error} retry={q.refetch} />;
  const cls = kind === "classification",
    data = q.data[kind],
    best = data[data.length - 1],
    thresholds = cls
      ? ([
          ["Accuracy", 0.83],
          ["ROC-AUC", 0.78],
          ["Recall", 0.6],
        ] as const)
      : ([
          ["R2", 0.68],
          ["RMSE", 10.5],
        ] as const);
  const matrix = [0, 0, 0, 0];
  held.forEach(
    (r) =>
      matrix[
        Number(r.actual_attrition) * 2 +
          Number(r.attrition_probability >= t / 100)
      ]++,
  );
  const errors = held.map(
    (r) => r.actual_performance - r.predicted_performance,
  );
  return (
    <>
      <Header
        name="Model observatory"
        desc="Compare the trained models against held-out outcomes and HCLTech acceptance targets."
      />
      <div className="tabs">
        {(["classification", "regression"] as const).map((k) => (
          <button aria-pressed={kind === k} key={k} onClick={() => setKind(k)}>
            {title(k)}
          </button>
        ))}
      </div>
      <Panel
        name="HCLTech acceptance targets"
        desc={
          String(best.Model) + " · " + fmt(held.length) + " held-out records"
        }
      >
        <div className="targets">
          {thresholds.map(([key, target]) => {
            const val = Number(best[key]),
              met = key === "RMSE" ? val <= target : val >= target;
            return (
              <div key={key}>
                <small>{key === "R2" ? "R²" : key}</small>
                <strong>{fmt(val, 3)}</strong>
                <span className={met ? "good" : "warn"}>
                  {met ? (
                    <CircleCheck size={14} />
                  ) : (
                    <TriangleAlert size={14} />
                  )}
                  {met ? "Met" : "Unmet"} · target {key === "RMSE" ? "≤" : "≥"}{" "}
                  {target}
                </span>
              </div>
            );
          })}
        </div>
      </Panel>
      {cls ? (
        <>
          <div className="grid2">
            <Panel
              name="Receiver operating characteristic"
              desc="False positive rate (x) against true positive rate (y)"
            >
              <Chart label="ROC curve" option={line(q.data.roc)} />
            </Panel>
            <Panel
              name="Precision–recall curve"
              desc="Recall (x) against precision (y)"
            >
              <Chart label="Precision recall curve" option={line(q.data.pr)} />
            </Panel>
          </div>
          <Panel
            name="Threshold analysis"
            desc="Adjust the cutoff to inspect held-out classification outcomes"
          >
            <div className="control-band">
              <label>
                Decision threshold{" "}
                <input
                  aria-label="Decision threshold"
                  type="range"
                  value={t}
                  onChange={(e) => setT(+e.target.value)}
                />
                <b>{t}%</b>
              </label>
              <span>
                Precision {pct(matrix[3] / (matrix[3] + matrix[1] || 1))} ·
                Recall {pct(matrix[3] / (matrix[3] + matrix[2] || 1))}
              </span>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Actual / predicted</th>
                  <th>Stayed</th>
                  <th>Left</th>
                </tr>
              </thead>
              <tbody>
                {["Stayed", "Left"].map((s, i) => (
                  <tr key={s}>
                    <td>{s}</td>
                    <td>{matrix[i * 2]}</td>
                    <td>{matrix[i * 2 + 1]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </>
      ) : (
        <>
          <div className="grid2">
            <Panel
              name="Actual versus predicted"
              desc="Observed score (x) and forecast score (y) · dashed line indicates exact agreement"
            >
              <Chart
                label="Actual and predicted performance"
                onPoint={(v) => {
                  if (Array.isArray(v)) open(v[2]);
                }}
                option={{
                  xAxis: { type: "value", min: 0, max: 100 },
                  yAxis: { type: "value", min: 0, max: 100 },
                  series: [
                    {
                      type: "scatter",
                      symbolSize: 4,
                      data: held.map((r) => [
                        r.actual_performance,
                        r.predicted_performance,
                        r.employee_id,
                      ]),
                      itemStyle: { opacity: 0.45 },
                      markLine: {
                        symbol: "none",
                        data: [[{ coord: [0, 0] }, { coord: [100, 100] }]],
                      },
                    },
                  ],
                }}
              />
            </Panel>
            <Panel
              name="Residual distribution"
              desc="Observed minus predicted score · positive values indicate underprediction"
            >
              <Chart label="Forecast residuals" option={hist(errors)} />
            </Panel>
          </div>
          <Panel
            name="Error by department"
            desc="Mean absolute error in performance-score points"
          >
            <Chart
              label="Department prediction error"
              option={(() => {
                const departments = [...new Set(held.map((r) => r.department))];
                return bars(
                  departments,
                  departments.map((d) =>
                    avg(
                      held
                        .filter((r) => r.department === d)
                        .map((r) =>
                          Math.abs(
                            r.actual_performance - r.predicted_performance,
                          ),
                        ),
                    ),
                  ),
                  true,
                );
              })()}
            />
          </Panel>
        </>
      )}
      <Panel
        name="Model benchmarks"
        desc="CV is the training-fold selection score. Other columns report evaluation on the shared holdout."
      >
        <Bench data={data} />
      </Panel>
    </>
  );
}
type Term = { feature: string; value: number };
type Explanation = {
  contributions: Record<ModelKind, { intercept: number; terms: Term[] }>;
  sensitivity: { label: string; risk: number; score: number }[];
};
export function Explain() {
  const { held } = useWorkspace(),
    [id, setId] = useState(held[0].employee_id),
    [kind, setKind] = useState<ModelKind>("classification"),
    q = useApi<Importance>("models/importance"),
    local = useApi<Explanation>("models/explanation/" + id);
  if (!q.data) return <State error={q.error} retry={q.refetch} />;
  const source = q.data[kind],
    imp = source.importance.slice(0, 8);
  return (
    <>
      <Header
        name="Explainability"
        desc="Inspect global model drivers and the terms behind a single prediction."
      />
      <div className="tabs">
        {(["classification", "regression"] as const).map((k) => (
          <button aria-pressed={kind === k} key={k} onClick={() => setKind(k)}>
            {title(k)}
          </button>
        ))}
      </div>
      <div className="grid2">
        <Panel
          name="Permutation importance"
          desc={
            "Mean held-out " +
            (kind === "classification" ? "ROC-AUC" : "R²") +
            " loss after shuffling a feature"
          }
        >
          <Chart
            label="Permutation importance ranking"
            option={{
              ...bars(
                imp.map((r) => title(r.feature)),
                imp.map((r) => r.value),
                true,
              ),
              grid: { left: 170, top: 8, bottom: 30, right: 20 },
            }}
          />
        </Panel>
        <Panel
          name="Fitted coefficients"
          desc="Largest absolute coefficients · numeric inputs are standardized"
        >
          <Bench
            data={source.coefficients.slice(0, 7).map((r) => ({
              Feature: title(r.feature),
              Coefficient: r.value,
            }))}
          />
        </Panel>
      </div>
      <div className="section-title">
        <h2>Employee-level interpretation</h2>
        <select
          aria-label="Explanation profile"
          value={id}
          onChange={(e) => setId(e.target.value)}
        >
          {held.map((r) => (
            <option key={r.employee_id}>{r.employee_id}</option>
          ))}
        </select>
      </div>
      {local.data ? (
        <div className="grid2">
          <Panel
            name="Local contributions"
            desc={
              "Transformed input × coefficient in " +
              (kind === "classification" ? "log-odds" : "score points") +
              " · intercept " +
              fmt(local.data.contributions[kind].intercept, 3)
            }
          >
            <Bench
              data={local.data.contributions[kind].terms
                .slice(0, 7)
                .map((r) => ({
                  Feature: title(r.feature),
                  Contribution: r.value,
                }))}
            />
          </Panel>
          <Panel
            name="Scenario sensitivity"
            desc="One field varied at a time using both saved models"
          >
            <Bench
              data={local.data.sensitivity.map((r) => ({
                Scenario: r.label,
                "Attrition probability": pct(r.risk),
                "Forecast score": r.score,
              }))}
            />
          </Panel>
        </div>
      ) : (
        <State error={local.error} retry={local.refetch} />
      )}
      <Panel name="Model limitations">
        <p className="body-copy">
          Permutation scores describe predictive dependence within this
          synthetic cohort. Coefficient signs describe the fitted relationship
          conditional on other inputs. Correlated inputs can share importance.
          Scenario changes cannot establish causal effects. Regression R² falls
          below the project target. Use scores as context for human-led
          conversations.
        </p>
      </Panel>
    </>
  );
}
