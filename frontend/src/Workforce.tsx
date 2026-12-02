import { useMemo, useState } from "react";
import { Filter, RotateCcw } from "lucide-react";
import { Header, Panel, Select } from "./ui";
import { Chart, grouped, bars, hist, incomeBands, type Option } from "./Chart";
import { fmt, avg, title, unique, useWorkspace, type Row } from "./data";
const filterKeys = ["department", "job_role", "overtime", "business_travel"];
const corrKeys = [
  "monthly_income",
  "years_at_company",
  "job_satisfaction",
  "training_hours_last_year",
  "engagement_survey_score",
  "performance_score_next_year",
];
export function Workforce() {
  const { rows } = useWorkspace(),
    [filters, setFilters] = useState<Record<string, string>>({});
  const change = (k: string, v: string) =>
    setFilters((f) => ({ ...f, [k]: v }));
  const chosen = useMemo(
    () =>
      rows.filter(
        (r) =>
          filterKeys.every((k) => !filters[k] || r[k] === filters[k]) &&
          ["monthly_income", "job_satisfaction"].every(
            (k) =>
              (!filters[k + "Min"] || Number(r[k]) >= +filters[k + "Min"]) &&
              (!filters[k + "Max"] || Number(r[k]) <= +filters[k + "Max"]),
          ),
      ),
    [filters, rows],
  );
  const charts = useMemo(() => analyse(chosen), [chosen]);
  return (
    <>
      <Header
        name="Workforce analytics"
        desc="Explore the working conditions and career patterns behind historical outcomes."
      />
      <section className="panel filters">
        <header>
          <h2>
            <Filter size={16} />
            Cohort filters
          </h2>
          <button onClick={() => setFilters({})}>
            <RotateCcw size={13} />
            Reset
          </button>
        </header>
        <div className="filter-grid">
          {filterKeys.map((k) => (
            <Select
              key={k}
              label={title(k)}
              all="All"
              options={unique(rows, k)}
              value={filters[k] || ""}
              onChange={(v) => change(k, v)}
            />
          ))}
          {["monthly_income", "job_satisfaction"].map((k) => (
            <label key={k}>
              {title(k)} range
              <div className="range-input">
                {["Min", "Max"].map((edge) => (
                  <input
                    key={edge}
                    type="number"
                    aria-label={title(k) + " " + edge}
                    placeholder={edge}
                    value={filters[k + edge] || ""}
                    onChange={(e) => change(k + edge, e.target.value)}
                  />
                ))}
              </div>
            </label>
          ))}
        </div>
      </section>
      <div className="section-title">
        <h2>Historical cohort</h2>
        <span className="mono muted">
          {fmt(chosen.length)} / {fmt(rows.length)} records
        </span>
      </div>
      {chosen.length ? (
        <div className="grid2">
          {charts.map(([name, desc, o]) => (
            <Panel key={name} name={name} desc={desc}>
              <Chart label={name} option={o} />
            </Panel>
          ))}
        </div>
      ) : (
        <div className="empty">
          No records meet the selected criteria.{" "}
          <button onClick={() => setFilters({})}>Reset filters</button>
        </div>
      )}
    </>
  );
}
function analyse(rows: Row[]): [string, string, Option][] {
  if (!rows.length) return [];
  const comparison = (key: string, fn: (r: Row) => number) => {
    const g = grouped(rows, (r) => String(r[key]), fn, true);
    return bars(
      g.map((x) => x[0]),
      g.map((x) => x[1]),
      true,
    );
  };
  const nums = corrKeys.map((k) => rows.map((r) => Number(r[k]))),
    means = nums.map(avg);
  const data = nums.flatMap((a, i) =>
    nums.map((b, j) => {
      let xy = 0,
        xx = 0,
        yy = 0;
      for (let n = 0; n < a.length; n++) {
        const x = a[n] - means[i],
          y = b[n] - means[j];
        xy += x * y;
        xx += x * x;
        yy += y * y;
      }
      return [i, j, xx * yy ? +(xy / Math.sqrt(xx * yy)).toFixed(2) : "-"];
    }),
  );
  const names = [
    "Income",
    "Tenure",
    "Satisfaction",
    "Training",
    "Engagement",
    "Score",
  ];
  const box = ["No", "Yes"].map((s) => {
    const a = rows
      .filter((r) => r.attrition === s)
      .map((r) => r.monthly_income)
      .sort((a, b) => a - b);
    return a.length
      ? [0, 0.25, 0.5, 0.75, 1].map((q) => a[Math.floor(q * (a.length - 1))])
      : [];
  });
  return [
    [
      "Attrition by department",
      "Historical attrition rate (%)",
      comparison("department", (r) => 100 * Number(r.attrition === "Yes")),
    ],
    [
      "Monthly income distribution",
      "Count by monthly income band (thousands)",
      incomeBands(rows.map((r) => r.monthly_income)),
    ],
    [
      "Compensation by attrition outcome",
      "Minimum, quartiles and maximum monthly income",
      {
        xAxis: { type: "category", data: ["Stayed", "Left"] },
        yAxis: {
          type: "value",
          axisLabel: { formatter: (v: number) => Math.round(v / 1000) + "k" },
        },
        series: [{ type: "boxplot", data: box }],
      },
    ],
    [
      "Tenure distribution",
      "Employee count by years at company",
      hist(rows.map((r) => r.years_at_company)),
    ],
    [
      "Engagement by overtime status",
      "Average engagement survey score / 100",
      comparison("overtime", (r) => r.engagement_survey_score),
    ],
    [
      "Satisfaction and attrition",
      "Attrition rate (%) by job satisfaction score",
      comparison(
        "job_satisfaction",
        (r) => 100 * Number(r.attrition === "Yes"),
      ),
    ],
    [
      "Promotion history",
      "Historical attrition rate (%) by number of promotions in five years",
      comparison(
        "promotion_last_5years",
        (r) => 100 * Number(r.attrition === "Yes"),
      ),
    ],
    [
      "Training participation",
      "Employee count by annual training hours",
      hist(rows.map((r) => r.training_hours_last_year)),
    ],
    [
      "Feature correlations",
      "Pearson correlation within the selected cohort",
      {
        grid: { left: 85, right: 25, top: 15, bottom: 48 },
        xAxis: {
          type: "category",
          data: names,
          axisLabel: { rotate: 25, fontSize: 9 },
        },
        yAxis: { type: "category", data: names },
        visualMap: {
          show: false,
          min: -1,
          max: 1,
          inRange: { color: ["#d09e79", "#edf1ed", "#317257"] },
        },
        series: [
          { type: "heatmap", data, label: { show: true, fontSize: 10 } },
        ],
      },
    ],
  ];
}
