import { BatchUpload } from "./BatchUpload";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  Play,
  RotateCcw,
  GitCompareArrows,
  SlidersHorizontal,
} from "lucide-react";
import { Header, Panel, State } from "./ui";
import {
  api,
  useApi,
  useWorkspace,
  title,
  fmt,
  pct,
  sections,
  type Prediction,
  type Profile,
  type Row,
} from "./data";
type Schema = Record<
  string,
  { options?: string[]; min?: number; max?: number }
>;
const groups: Record<string, string[]> = {
  "Role and department": ["department", "job_role", "education_field"],
  Compensation: ["monthly_income", "salary_hike_percent"],
  Workload: [
    "overtime",
    "business_travel",
    "remote_work_ratio",
    "distance_from_home_km",
    "absenteeism_days",
  ],
  "Career progression": [
    "years_at_company",
    "years_in_current_role",
    "days_since_reference",
    "promotion_last_5years",
    "manager_changes_count",
    "num_companies_worked",
    "performance_rating_last_review",
  ],
  "Workplace satisfaction": [
    "job_satisfaction",
    "environment_satisfaction",
    "work_life_balance",
  ],
  Engagement: ["engagement_survey_score"],
  "Training and development": ["training_hours_last_year"],
};
export function Studio() {
  const { held } = useWorkspace();
  const [id, setId] = useState(held[0].employee_id);
  const sample = useApi<{ employee: Row; profile: Profile }>("employees/" + id),
    schema = useApi<Schema>("schema");
  return (
    <>
      <Header
        name="Prediction studio"
        desc="Evaluate an employee profile with the fitted attrition and performance pipelines."
      />
      <BatchUpload template={sample.data?.profile} />

      <label className="sample">
        Load sample profile{" "}
        <select value={id} onChange={(e) => setId(e.target.value)}>
          {held.map((r) => (
            <option key={r.employee_id}>{r.employee_id}</option>
          ))}
        </select>
      </label>
      {sample.data && schema.data ? (
        <Editor key={id} base={sample.data.profile} schema={schema.data} />
      ) : (
        <State
          error={sample.error || schema.error}
          retry={() => {
            sample.refetch();
            schema.refetch();
          }}
        />
      )}
    </>
  );
}
function Editor({ base, schema }: { base: Profile; schema: Schema }) {
  const { health } = useWorkspace();
  const [profile, setProfile] = useState<Profile>({ ...base }),
    [saved, setSaved] = useState<Profile | null>(null);
  const run = useMutation({
    mutationFn: async () =>
      saved
        ? api<{ baseline: Prediction; alternative: Prediction }>("scenario", {
            baseline: saved,
            alternative: profile,
          })
        : {
            alternative: await api<Prediction>("predict", profile),
            baseline: null,
          },
  });
  const update = (k: string, v: string | number | null) => {
    run.reset();
    setProfile((p) => ({ ...p, [k]: v }));
  };
  const result = run.data?.alternative;
  return (
    <div className="studio-grid">
      <form
        className="panel editor"
        onSubmit={(e) => {
          e.preventDefault();
          run.mutate();
        }}
      >
        <header>
          <h2>Profile editor</h2>
          <button
            type="button"
            onClick={() => {
              setProfile({ ...base });
              setSaved(null);
              run.reset();
            }}
          >
            <RotateCcw size={14} />
            Reset inputs
          </button>
        </header>
        <fieldset disabled={run.isPending}>
          {Object.entries(groups).map(([name, fields]) => (
            <section key={name}>
              <h3>{name}</h3>
              <div className="input-grid">
                {fields.map((k) => {
                  const spec = schema[k];
                  return (
                    <label key={k}>
                      {title(k)}
                      {spec.options ? (
                        <select
                          aria-label={title(k)}
                          value={profile[k] ?? ""}
                          onChange={(e) => update(k, e.target.value || null)}
                        >
                          <option value="">Pipeline default</option>
                          {spec.options.map((o) => (
                            <option key={o}>{o}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          aria-label={title(k)}
                          type="number"
                          step="any"
                          min={spec.min}
                          max={spec.max}
                          placeholder="Pipeline default"
                          value={profile[k] ?? ""}
                          onChange={(e) =>
                            update(
                              k,
                              e.target.value === "" ? null : +e.target.value,
                            )
                          }
                        />
                      )}
                    </label>
                  );
                })}
              </div>
            </section>
          ))}
        </fieldset>
        <div className="actionbar">
          <button className="primary" disabled={run.isPending}>
            <Play size={14} />
            {run.isPending ? "Scoring…" : "Run prediction"}
          </button>
          <button
            type="button"
            disabled={run.isPending}
            onClick={(e) => {
              if (e.currentTarget.form?.reportValidity()) {
                setSaved({ ...profile });
                run.reset();
              }
            }}
          >
            <GitCompareArrows size={14} />
            Save comparison baseline
          </button>
        </div>
      </form>
      <div className="studio-result">
        <Panel
          name="Model output"
          desc={
            saved
              ? "Baseline saved · edit the profile and run a comparison"
              : "Current scenario"
          }
        >
          <div className="result-body">
            {run.error && <p role="alert">{run.error.message}</p>}
            {result ? (
              <>
                <small>Attrition probability</small>
                <strong>{pct(result.probability)}</strong>
                <small>Predicted performance / 100</small>
                <strong>{fmt(result.performance, 1)}</strong>
                <h3>
                  {
                    sections[
                      (result.probability >= health.threshold ? 2 : 0) +
                        (result.performance >= 75 ? 1 : 0)
                    ]
                  }
                </h3>
                {run.data?.baseline && (
                  <div className="callout">
                    Baseline risk {pct(run.data.baseline.probability)} · score{" "}
                    {fmt(run.data.baseline.performance, 1)}
                    <p>
                      Change{" "}
                      {fmt(
                        (result.probability - run.data.baseline.probability) *
                          100,
                        2,
                      )}{" "}
                      percentage points and{" "}
                      {fmt(
                        result.performance - run.data.baseline.performance,
                        2,
                      )}{" "}
                      score points.
                    </p>
                  </div>
                )}
              </>
            ) : (
              <div className="empty">
                <SlidersHorizontal />
                <p>Run the current profile to see both model outputs.</p>
              </div>
            )}
            <p className="note">
              Risk threshold {pct(health.threshold, 0)} · performance cutoff
              75/100. Scenario differences measure model sensitivity and do not
              establish causation.
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
