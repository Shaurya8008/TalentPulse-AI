import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Download, Upload } from "lucide-react";
import { download, fmt, pct, type Profile } from "./data";
import { Panel } from "./ui";

type Result = {
  record: number;
  employee_id: string;
  error: string;
  probability?: number;
  performance?: number;
  priority?: boolean;
};

export function BatchUpload({ template }: { template?: Profile }) {
  const [file, setFile] = useState<File | null>(null);
  const scoring = useMutation({
    mutationFn: async (csv: File): Promise<{ rows: Result[]; scored: number }> => {
      if (csv.size > 2_000_000) throw Error("CSV files must be at most 2 MB.");
      const response = await fetch("/api/predict/csv", {
        method: "POST",
        headers: { "Content-Type": "text/csv" },
        body: csv,
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw Error(data?.detail || "The scoring service could not process this file.");
      return data;
    },
  });
  const result = scoring.data;
  return (
    <Panel name="Score a dataset" desc="Upload a UTF-8 CSV with up to 5,000 employee records and a maximum size of 2 MB.">
      <div className="result-body">
        <p className="note">Use the template’s feature columns and category values. An employee ID is optional. Blank feature cells use the model’s fitted imputers. Uploaded rows are scored with the current models and do not replace the dashboard dataset.</p>
        <form className="table-tools" onSubmit={(event) => { event.preventDefault(); if (file) scoring.mutate(file); }}>
          <input aria-label="Employee CSV" type="file" accept=".csv,text/csv" disabled={scoring.isPending} onChange={(event) => { setFile(event.target.files?.[0] ?? null); scoring.reset(); }} />
          <button className="primary" disabled={!file || scoring.isPending}><Upload size={14} />{scoring.isPending ? "Scoring…" : "Score CSV"}</button>
          <button type="button" disabled={!template} onClick={() => { if (template) download([{ employee_id: "example", ...template }], "talentpulse-input-template"); }}><Download size={14} />Template</button>
        </form>
        {scoring.error && <p role="alert">{scoring.error.message}</p>}
        {result && <>
          <p role="status">{fmt(result.scored)} scored · {fmt(result.rows.length - result.scored)} rejected. Showing up to 25 records, with rejected records first.</p>
          <button onClick={() => download(result.rows.map(row => ({ record: row.record, employee_id: /^[\s]*[=+@-]/.test(row.employee_id) ? "'" + row.employee_id : row.employee_id, attrition_probability: row.probability ?? null, predicted_performance: row.performance ?? null, retention_priority: row.priority ?? null, error: row.error })), "talentpulse-batch-results")}><Download size={14} />Export all results</button>
          <div className="table-scroll"><table>
            <thead><tr><th>Record</th><th>Employee ID</th><th>Attrition risk</th><th>Forecast</th><th>Status</th></tr></thead>
            <tbody>{[...result.rows.filter(row => row.error), ...result.rows.filter(row => !row.error)].slice(0, 25).map(row => <tr key={row.record}><td>{row.record}</td><td>{row.employee_id || "—"}</td><td>{row.probability === undefined ? "—" : pct(row.probability)}</td><td>{row.performance === undefined ? "—" : fmt(row.performance, 1)}</td><td>{row.error || (row.priority ? "Retention priority" : "Scored")}</td></tr>)}</tbody>
          </table></div>
        </>}
      </div>
    </Panel>
  );
}
