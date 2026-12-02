import { useQuery } from "@tanstack/react-query";
import { createContext, useContext } from "react";
export type Value = string | number | boolean | null;
export type Row = Record<string, Value> & {
  employee_id: string;
  department: string;
  job_role: string;
  attrition: string;
  monthly_income: number;
  years_at_company: number;
  job_satisfaction: number;
  overtime: string;
  engagement_survey_score: number;
  training_hours_last_year: number;
  attrition_probability: number | null;
  predicted_performance: number | null;
  actual_performance: number | null;
};
export type Scored = Row & {
  attrition_probability: number;
  predicted_performance: number;
  actual_performance: number;
};
export type Health = { threshold: number; version: string; status: string };
export type Overview = {
  records: number;
  attrition: number;
  engagement: number;
  exposure: number;
  performance: number;
  held: number;
};
export type Profile = Record<string, string | number | null>;
export type Prediction = {
  probability: number;
  performance: number;
  priority: boolean;
};
export type ModelKind = "classification" | "regression";
export type Metric = Record<string, number | string>;
export type Metrics = Record<ModelKind, Metric[]> & {
  roc: number[][];
  pr: number[][];
};
export type Importance = Record<
  ModelKind,
  Record<"importance" | "coefficients", { feature: string; value: number }[]>
>;
export async function api<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(
    "/api/" + path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw Error(
      Array.isArray(e.detail)
        ? e.detail
            .map(
              (v: { loc: string[]; msg: string }) =>
                v.loc.slice(1).join(".") + " " + v.msg,
            )
            .join(" · ")
        : e.detail || "Service unavailable (" + r.status + ")",
    );
  }
  return r.json();
}
export function useApi<T>(path: string) {
  return useQuery({
    queryKey: [path],
    queryFn: () => api<T>(path),
    staleTime: Infinity,
  });
}
export const Workspace = createContext<{
  rows: Row[];
  held: Scored[];
  health: Health;
  open: (id: string) => void;
  dark: boolean;
}>({
  rows: [],
  held: [],
  health: { threshold: 0, version: "", status: "" },
  open: () => {},
  dark: false,
});
export const useWorkspace = () => useContext(Workspace);
export const fmt = (n: number, d = 0) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
export const pct = (n: number, d = 1) => fmt(n * 100, d) + "%";
export const title = (s: string) =>
  s.replaceAll("_", " ").replace(/^./, (v) => v.toUpperCase());
export const avg = (nums: number[]) =>
  nums.reduce((a, b) => a + b, 0) / (nums.length || 1);
export const unique = (rows: Row[], key: string) =>
  [...new Set(rows.map((r) => String(r[key])))].sort();
export const sections = [
  "Lower risk · lower performance",
  "Lower risk · high performance",
  "Elevated risk · lower performance",
  "Elevated risk · high performance",
];
export const colors = ["#8097a3", "#619d83", "#c19b58", "#bd6156"];
export const segment = (r: Scored, t: number, s: number) =>
  (r.attrition_probability >= t ? 2 : 0) +
  (r.predicted_performance >= s ? 1 : 0);
export function download(
  rows: Record<string, Value>[],
  name: string,
  keys = Object.keys(rows[0] || {}),
) {
  const cell = (v: Value) => '"' + String(v ?? "").replaceAll('"', '""') + '"';
  const body = [
    keys.map(cell).join(","),
    ...rows.map((r) => keys.map((k) => cell(r[k])).join(",")),
  ].join("\r\n");
  const url = URL.createObjectURL(
    new Blob([body], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
