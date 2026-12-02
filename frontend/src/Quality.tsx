import { useApi, fmt, title } from "./data";
import { Header, Panel, State } from "./ui";
import { Chart } from "./Chart";
import { Bench } from "./Models";
type Quality = {
  raw: number;
  clean: number;
  audit: Record<string, number>;
  missing: Record<string, number>;
  matrix: number[][];
  ages: number[][];
  formats: Record<string, number>;
};
export function Quality() {
  const q = useApi<Quality>("data-quality");
  if (!q.data) return <State error={q.error} retry={q.refetch} />;
  const d = q.data,
    fields = Object.keys(d.missing),
    bins = ["<18", "18–29", "30–39", "40–49", "50–65", ">65"];
  const age = (v: number) =>
    v < 18 ? 0 : v < 30 ? 1 : v < 40 ? 2 : v < 50 ? 3 : v <= 65 ? 4 : 5;
  return (
    <>
      <Header
        name="Data quality"
        desc="Trace each reconciliation step from the source extract to the analytical dataset."
      />
      <div className="grid2">
        <Panel
          name="Record reconciliation"
          desc={
            fmt(d.raw) +
            " original records · " +
            fmt(d.raw - d.clean) +
            " exact duplicates removed"
          }
        >
          <Chart
            label="Record reconciliation waterfall"
            option={{
              xAxis: {
                type: "category",
                data: ["Original", "Duplicates", "Cleaned"],
              },
              yAxis: { type: "value" },
              series: [
                {
                  type: "bar",
                  stack: "a",
                  silent: true,
                  itemStyle: { color: "transparent" },
                  data: [0, d.clean, 0],
                },
                {
                  type: "bar",
                  stack: "a",
                  barMaxWidth: 65,
                  label: { show: true, position: "top" },
                  data: [
                    d.raw,
                    { value: d.raw - d.clean, itemStyle: { color: "#b98532" } },
                    d.clean,
                  ],
                },
              ],
            }}
          />
        </Panel>
        <Panel
          name="Age distribution"
          desc="Before and after deduplication, imputation and range clipping"
        >
          <Chart
            label="Raw and cleaned age counts"
            option={{
              xAxis: { type: "category", data: bins },
              yAxis: { type: "value" },
              series: d.ages.map((vs, i) => ({
                name: i ? "Cleaned" : "Original",
                type: "bar",
                data: bins.map((_, j) => vs.filter((v) => age(v) === j).length),
              })),
            }}
          />
          <div className="legend">
            <span>
              <i style={{ background: "#39785f" }} />
              Original
            </span>
            <span>
              <i style={{ background: "#6688a3" }} />
              Cleaned
            </span>
          </div>
        </Panel>
      </div>
      <Panel
        name="Missingness matrix"
        desc="Share of missing values (%) by feature across 24 consecutive blocks of original rows"
      >
        <Chart
          label="Missing-value rate per source block"
          option={{
            grid: { left: 150, right: 30, top: 10, bottom: 40 },
            xAxis: {
              type: "category",
              data: Array.from({ length: 24 }, (_, i) => i + 1),
            },
            yAxis: { type: "category", data: fields.map(title) },
            visualMap: {
              min: 0,
              max: Math.max(...d.matrix.map((r) => r[2])),
              show: false,
              inRange: { color: ["#f2f6ef", "#327657"] },
            },
            series: [{ type: "heatmap", data: d.matrix }],
          }}
        />
      </Panel>
      <div className="grid2">
        <Panel
          name="Source audit log"
          desc="Counts recorded during the original data-quality audit"
        >
          <Bench
            data={Object.entries(d.audit).map(([k, v]) => ({
              Check: title(k),
              Records: String(v),
            }))}
          />
        </Panel>
        <Panel
          name="Missing values by feature"
          desc="Cell counts in the original extract"
        >
          <Bench
            data={Object.entries(d.missing).map(([k, v]) => ({
              Feature: title(k),
              "Missing cells": String(v),
            }))}
          />
          <h3 className="inset">Joining-date formats</h3>
          <Bench
            data={Object.entries(d.formats).map(([f, n]) => ({
              Format: f,
              Rows: String(n),
            }))}
          />
        </Panel>
      </div>
      <Panel name="Cleaning methodology">
        <p className="body-copy">
          Exact duplicates were removed before splitting. Currency markings were
          stripped, category spelling and casing normalized, and joining dates
          parsed with five explicit formats. The exploratory copy uses median
          and mode imputation and clips impossible ages and distances. Model
          inputs retain missing values for the training-fitted imputers. Tenure
          features use a fixed 1 January 2026 reference and the ratio of role
          years to company years plus one.
        </p>
      </Panel>
    </>
  );
}
