import { useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChartScatter,
  SlidersHorizontal,
  UsersRound,
  Layers3,
  Activity,
  ScanLine,
  TrendingUp,
  Network,
} from "lucide-react";
import type { ECharts } from "echarts/core";
import { Link } from "react-router-dom";
import { Chart, grouped, bars, incomeBands, type Option } from "./Chart";
import { Panel, Header, Select, State } from "./ui";
import {
  fmt,
  pct,
  colors,
  sections,
  useWorkspace,
  segment,
  unique,
  useApi,
  type Overview as Summary,
  type Scored,
  type Metrics,
} from "./data";
import { EmployeeTable } from "./Table";
export function Landscape({
  rows,
  risk,
  score,
  advanced = false,
  highlight = "",
  brush,
}: {
  rows: Scored[];
  risk: number;
  score: number;
  advanced?: boolean;
  highlight?: string;
  brush?: (ids: string[] | null) => void;
}) {
  const { open, dark } = useWorkspace();
  const control = useRef<ECharts | null>(null);
  const option = useMemo<Option>(() => {
    const base = dark ? "#b9c9be" : "#596860";
    return {
      grid: { left: 48, right: 20, top: 18, bottom: 50 },
      tooltip: {
        confine: true,
        renderMode: "richText",
        formatter: (p: { value: [number, number, string, string] }) =>
          p.value[2] +
          " · " +
          p.value[3] +
          "\nAttrition probability   " +
          fmt(p.value[0], 1) +
          "%\nPerformance forecast   " +
          fmt(p.value[1], 1),
      },
      xAxis: {
        type: "value",
        min: 0,
        max: 100,
        interval: 20,
        name: "Predicted attrition probability (%)",
        nameLocation: "middle",
        nameGap: 29,
      },
      yAxis: {
        type: "value",
        min: Math.min(
          40,
          Math.floor(
            Math.min(...rows.map((r) => r.predicted_performance), 40) / 10,
          ) * 10,
          score,
        ),
        max: 100,
        interval: 15,
      },
      ...(advanced
        ? {
            toolbox: { show: false },
            brush: {
              xAxisIndex: 0,
              yAxisIndex: 0,
              throttleType: "debounce",
              throttleDelay: 150,
            },
            dataZoom: [
              {
                type: "inside",
                xAxisIndex: 0,
                filterMode: "none",
                zoomOnMouseWheel: "ctrl",
                moveOnMouseMove: "shift",
              },
              {
                type: "inside",
                yAxisIndex: 0,
                filterMode: "none",
                zoomOnMouseWheel: "ctrl",
                moveOnMouseMove: "shift",
              },
            ],
          }
        : {}),
      series: sections.map((name, i) => ({
        name,
        type: "scatter",
        symbolSize: advanced ? 6 : 5.5,
        itemStyle: { color: colors[i], opacity: 0.7 },
        data: rows
          .filter((r) => segment(r, risk, score) === i)
          .map((r) => ({
            id: r.employee_id,
            value: [
              r.attrition_probability * 100,
              r.predicted_performance,
              r.employee_id,
              r.department,
            ],
            itemStyle: {
              opacity: !highlight || r.department === highlight ? 0.74 : 0.09,
            },
          })),
        ...(i === 0
          ? {
              markArea: {
                silent: true,
                itemStyle: { opacity: dark ? 0.07 : 0.095 },
                data: colors.map((color, k) => [
                  {
                    xAxis: k >= 2 ? risk * 100 : 0,
                    yAxis: k % 2 ? score : 0,
                    itemStyle: { color },
                  },
                  {
                    xAxis: k >= 2 ? 100 : risk * 100,
                    yAxis: k % 2 ? 100 : score,
                  },
                ]),
              },
              markLine: {
                symbol: "none",
                silent: true,
                lineStyle: { type: "dashed", color: base, width: 1 },
                label: { show: false },
                data: [{ xAxis: risk * 100 }, { yAxis: score }],
              },
            }
          : {}),
      })),
    };
  }, [rows, risk, score, advanced, highlight, dark]);
  return (
    <>
      {advanced && (
        <div className="plot-tools">
          <button
            onClick={() =>
              control.current?.dispatchAction({
                type: "takeGlobalCursor",
                key: "brush",
                brushOption: { brushType: "rect", brushMode: "single" },
              })
            }
          >
            Brush selection
          </button>
          <button
            onClick={() => {
              control.current?.dispatchAction({ type: "brush", areas: [] });
              control.current?.dispatchAction({
                type: "takeGlobalCursor",
                key: "brush",
                brushOption: { brushType: false },
              });
              control.current?.dispatchAction({
                type: "dataZoom",
                start: 0,
                end: 100,
              });
              brush?.(null);
            }}
          >
            Reset view
          </button>
          <small>Ctrl-scroll to zoom · Shift-drag to pan</small>
        </div>
      )}
      <div className="axis-note">Predicted performance / 100</div>
      <Chart
        label="Individual held-out employees by attrition probability and predicted performance"
        option={option}
        height={advanced ? 385 : 285}
        onPoint={(v) => {
          if (Array.isArray(v)) open(String(v[2]));
        }}
        control={control}
        onBrush={brush}
      />
      <div className="legend">
        {[
          "Lower risk",
          "High performance",
          "Elevated risk",
          "Retention priority",
        ].map((n, i) => (
          <span key={n}>
            <i style={{ background: colors[i] }} />
            {n}
          </span>
        ))}
      </div>
    </>
  );
}
function Exposure({
  detail = false,
  rows,
  risk,
  score,
}: {
  rows: Scored[];
  risk: number;
  score: number;
  detail?: boolean;
}) {
  const counts = [0, 0, 0, 0];
  rows.forEach((r) => counts[segment(r, risk, score)]++);
  const depts = unique(rows, "department")
    .map((d) => ({
      name: d,
      num: rows.filter(
        (r) => r.department === d && segment(r, risk, score) === 3,
      ).length,
      total: rows.filter((r) => r.department === d).length,
    }))
    .sort((a, b) => b.num - a.num);
  return (
    <aside className="exposure">
      <div className="eyebrow">
        <ScanLine size={15} /> RETENTION EXPOSURE
      </div>
      <div className="exposure-total">
        {fmt(counts[3])}
        <span>employees</span>
      </div>
      <p>Meet both the risk and performance thresholds.</p>
      <div className="stack">
        {[3, 2, 1, 0].map((i) => (
          <i
            key={i}
            style={{
              width: pct(counts[i] / (rows.length || 1)),
              background: colors[i],
            }}
          />
        ))}
      </div>
      <div className="segments">
        {[3, 2, 1, 0].map((i) => (
          <div key={i}>
            <i style={{ background: colors[i] }} />
            {
              [
                "Lower risk, lower score",
                "Lower risk, high score",
                "Elevated risk, lower score",
                "Retention priority",
              ][i]
            }
            <b>{fmt(counts[i])}</b>
          </div>
        ))}
      </div>
      {detail && (
        <div className="exposure-depts">
          <h3>Priority by department</h3>
          {depts.map((d) => (
            <div key={d.name}>
              <span>{d.name}</span>
              <i>
                <b style={{ width: pct(d.num / (depts[0].num || 1)) }} />
              </i>
              <span>{d.num}</span>
            </div>
          ))}
        </div>
      )}
      <div className="rules">
        <span>
          Risk ≥ <b>{pct(risk, 0)}</b>
        </span>
        <span>
          Score ≥ <b>{score}</b>
        </span>
      </div>
      {depts[0] && (
        <small>
          Largest priority count · {depts[0].name} ({depts[0].num})
        </small>
      )}
    </aside>
  );
}
export function Overview() {
  const { rows, held, health } = useWorkspace();
  const q = useApi<Summary>("overview"),
    m = useApi<Metrics>("models/metrics");
  const [dept, setDept] = useState("");
  const scored = useMemo(
    () => held.filter((r) => !dept || r.department === dept),
    [held, dept],
  );
  if (!q.data) return <State error={q.error} retry={q.refetch} />;
  const d = q.data,
    deptRates = grouped(
      rows,
      (r) => r.department,
      (r) => 100 * Number(r.attrition === "Yes"),
      true,
    ),
    ot = grouped(
      rows,
      (r) => (r.overtime === "Yes" ? "Overtime" : "No overtime"),
      (r) => 100 * Number(r.attrition === "Yes"),
    );
  return (
    <>
      <Header
        name="Workforce overview"
        desc="Understand workforce composition, retention exposure and predicted performance."
      />
      <div className="metric-strip">
        {(
          [
            [
              UsersRound,
              "Employee records",
              fmt(d.records),
              "Historical dataset",
            ],
            [
              Layers3,
              "Historical attrition",
              pct(d.attrition),
              "Historical dataset",
            ],
            [
              Activity,
              "Avg. engagement",
              fmt(d.engagement, 1),
              "Historical score / 100",
            ],
            [
              ScanLine,
              "Retention exposure",
              fmt(d.exposure),
              pct(d.exposure / d.held) + " of held-out cohort",
            ],
            [
              TrendingUp,
              "Avg. forecast",
              fmt(d.performance, 1),
              "Held-out score / 100",
            ],
          ] as const
        ).map(([Icon, n, v, s]) => (
          <div key={n}>
            <label>
              <Icon size={15} />
              {n}
            </label>
            <strong>{v}</strong>
            <small>{s}</small>
          </div>
        ))}
      </div>
      <div className="section-title">
        <div>
          <span className="overline">RETENTION INTELLIGENCE</span>
          <h2>Risk &amp; performance</h2>
        </div>
        <Link to="/retention">
          Explore intelligence <ArrowUpRight size={15} />
        </Link>
      </div>
      <div className="land-grid">
        <Panel
          name="Workforce retention landscape"
          desc={
            fmt(scored.length) + " held-out employees · one point per employee"
          }
          action={
            <Select
              label="Department"
              all="All departments"
              options={unique(rows, "department")}
              value={dept}
              onChange={setDept}
            />
          }
        >
          <Landscape rows={scored} risk={health.threshold} score={75} />
        </Panel>
        <Exposure rows={scored} risk={health.threshold} score={75} />
      </div>
      <div className="section-title">
        <div>
          <span className="overline">HISTORICAL DATASET</span>
          <h2>Workforce signals</h2>
        </div>
        <Link to="/workforce">
          View analytics <ArrowUpRight size={15} />
        </Link>
      </div>
      <div className="grid2">
        <Panel
          name="Attrition by department"
          desc="Share of historical employees who left (%)"
        >
          <Chart
            label="Department attrition rates"
            option={bars(
              deptRates.map((x) => x[0]),
              deptRates.map((x) => x[1]),
              true,
            )}
          />
        </Panel>
        <Panel
          name="Compensation distribution"
          desc="Employee count by monthly income band (thousands)"
        >
          <Chart
            label="Monthly income histogram"
            option={incomeBands(rows.map((r) => r.monthly_income))}
          />
        </Panel>
        <Panel
          name="Overtime and attrition"
          desc="Historical attrition rate (%)"
        >
          <Chart
            label="Overtime comparison"
            option={bars(
              ot.map((x) => x[0]),
              ot.map((x) => x[1]),
            )}
          />
        </Panel>
        <Panel
          name="Engagement and performance"
          desc="Mean observed next-year performance by engagement band"
        >
          <Chart
            label="Engagement and performance"
            option={(() => {
              const g = grouped(
                rows,
                (r) =>
                  String(
                    Math.floor(r.engagement_survey_score / 10) * 10,
                  ).padStart(2, "0") + "+",
                (r) => Number(r.performance_score_next_year),
              );
              return bars(
                g.map((a) => a[0]),
                g.map((a) => a[1]),
              );
            })()}
          />
        </Panel>
      </div>
      <div className="model-foot">
        <Network size={18} />
        <strong>Model health</strong>
        {m.data && (
          <span>
            ROC-AUC {fmt(Number(m.data.classification.at(-1)?.["ROC-AUC"]), 3)}{" "}
            · Regression R² {fmt(Number(m.data.regression.at(-1)?.R2), 3)} /
            0.680 target
          </span>
        )}
        <Link to="/models">
          Model observatory <ArrowUpRight size={13} />
        </Link>
      </div>
    </>
  );
}
export function Retention() {
  const { held, health } = useWorkspace(),
    [risk, setRisk] = useState(Math.round(health.threshold * 100)),
    [score, setScore] = useState(75),
    [seg, setSeg] = useState(""),
    [dept, setDept] = useState(""),
    [brush, setBrush] = useState<string[] | null>(null),
    [reset, setReset] = useState(0);
  const rows = useMemo(
    () =>
      held.filter(
        (r) => !seg || sections[segment(r, risk / 100, score)] === seg,
      ),
    [held, risk, score, seg],
  );
  const selected =
    brush !== null ? rows.filter((r) => brush.includes(r.employee_id)) : rows;
  return (
    <>
      <Header
        name="Retention intelligence"
        desc="Explore the intersection of attrition probability and next-year performance."
      />
      <div className="control-band">
        <SlidersHorizontal size={17} />
        <label>
          Risk threshold{" "}
          <input
            type="range"
            min="0"
            max="100"
            value={risk}
            onChange={(e) => {
              setBrush(null);
              setRisk(+e.target.value);
            }}
          />
          <b>{risk}%</b>
        </label>
        <label>
          Performance threshold{" "}
          <input
            type="range"
            min="0"
            max="100"
            value={score}
            onChange={(e) => {
              setBrush(null);
              setScore(+e.target.value);
            }}
          />
          <b>{score}</b>
        </label>
        <button
          onClick={() => {
            setReset((n) => n + 1);
            setRisk(Math.round(health.threshold * 100));
            setScore(75);
            setSeg("");
            setDept("");
            setBrush(null);
          }}
        >
          Reset
        </button>
      </div>
      <p className="note">
        The optimized risk threshold is {pct(health.threshold, 0)}. The
        performance cutoff is a configurable analytical assumption.
      </p>
      <div className="land-grid">
        <Panel
          name="Risk–performance landscape"
          desc="Click a point for its profile. Brush a region to filter the table."
          action={<ChartScatter size={20} />}
        >
          <div className="filter-inline">
            <Select
              label="Segment"
              all="All segments"
              value={seg}
              options={sections}
              onChange={(v) => {
                setBrush(null);
                setSeg(v);
              }}
            />
            <Select
              label="Highlight"
              all="All departments"
              value={dept}
              options={unique(held, "department")}
              onChange={setDept}
            />
          </div>
          <Landscape
            key={[reset, risk, score, seg].join("/")}
            rows={rows}
            risk={risk / 100}
            score={score}
            advanced
            highlight={dept}
            brush={setBrush}
          />
        </Panel>
        <Exposure detail rows={selected} risk={risk / 100} score={score} />
      </div>
      <Panel
        name="Department exposure"
        desc="Priority employees as a share of the selected cohort within each department"
      >
        <div className="dept-strip">
          {unique(selected, "department").map((d) => {
            const group = selected.filter((r) => r.department === d),
              n = group.filter(
                (r) => segment(r, risk / 100, score) === 3,
              ).length;
            return (
              <div key={d}>
                <small>{d}</small>
                <strong>{pct(n / group.length)}</strong>
                <small>
                  {n} of {group.length}
                </small>
              </div>
            );
          })}
        </div>
      </Panel>
      <EmployeeTable
        rows={selected}
        name="Scored employees"
        initial={[
          "employee_id",
          "department",
          "job_role",
          "attrition_probability",
          "predicted_performance",
        ]}
      />
    </>
  );
}
