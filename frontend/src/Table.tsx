import { useMemo, useState } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  flexRender,
  type ColumnDef,
} from "@tanstack/react-table";
import {
  Search,
  Download,
  Columns3,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
} from "lucide-react";
import {
  fmt,
  pct,
  title,
  download,
  useWorkspace,
  type Row,
  type Value,
} from "./data";
const labels: Record<string, string> = {
  employee_id: "Employee ID",
  job_role: "Role",
  years_at_company: "Tenure (years)",
  engagement_survey_score: "Engagement",
  attrition_probability: "Attrition probability",
  predicted_performance: "Forecast score",
};
export const label = (key: string) => labels[key] || title(key);
export const display = (key: string, value: Value) =>
  value === null
    ? "—"
    : key === "attrition_probability"
      ? pct(Number(value))
      : typeof value === "number"
        ? fmt(value, Number.isInteger(value) ? 0 : 1)
        : String(value);
const standard = [
  "employee_id",
  "department",
  "job_role",
  "years_at_company",
  "monthly_income",
  "engagement_survey_score",
  "attrition",
];
export function EmployeeTable({
  rows,
  name,
  initial = standard,
}: {
  rows: Row[];
  name: string;
  initial?: string[];
}) {
  const { open, rows: all } = useWorkspace();
  const keys = useMemo(() => Object.keys(all[0] || {}), [all]);
  const [search, setSearch] = useState(""),
    [columnsOpen, setColumnsOpen] = useState(false),
    [field, setField] = useState("department");
  const columns = useMemo<ColumnDef<Row>[]>(
    () =>
      keys.map((k) => ({
        id: k,
        accessorKey: k,
        header: label(k),
        size:
          k === "employee_id" ? 132 : Math.max(118, label(k).length * 8 + 35),
        filterFn: "includesString",
        cell: (c) =>
          k === "employee_id" ? (
            <button
              className="text-link mono"
              onClick={() => open(String(c.getValue()))}
            >
              {String(c.getValue())}
            </button>
          ) : (
            display(k, c.getValue() as Value)
          ),
      })),
    [keys, open],
  );
  const table = useReactTable({
    data: rows,
    columns,
    state: { globalFilter: search },
    onGlobalFilterChange: setSearch,
    initialState: {
      columnVisibility: Object.fromEntries(
        keys.map((k) => [k, initial.includes(k)]),
      ),
      pagination: { pageIndex: 0, pageSize: 15 },
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    columnResizeMode: "onChange",
    getColumnCanGlobalFilter: () => true,
  });
  const count = table.getFilteredRowModel().rows.length,
    c = table.getColumn(field);
  return (
    <section className="panel table-panel">
      <header>
        <div>
          <h2>{name}</h2>
          <p>{fmt(count)} matching records</p>
        </div>
        <button
          disabled={!count}
          onClick={() =>
            download(
              table.getSortedRowModel().rows.map((r) => r.original),
              "talentpulse-selection",
              table.getVisibleLeafColumns().map((c) => c.id),
            )
          }
        >
          <Download size={14} />
          CSV
        </button>
      </header>
      <div className="table-tools">
        <label className="searchbox">
          <Search size={15} />
          <input
            aria-label="Search records"
            placeholder="Search records…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter column"
          value={field}
          onChange={(e) => {
            c?.setFilterValue("");
            setField(e.target.value);
          }}
        >
          {keys.map((k) => (
            <option value={k} key={k}>
              {label(k)}
            </option>
          ))}
        </select>
        <input
          aria-label="Column filter"
          placeholder="Filter value…"
          value={String(c?.getFilterValue() || "")}
          onChange={(e) => c?.setFilterValue(e.target.value)}
        />
        <button
          aria-expanded={columnsOpen}
          onClick={() => setColumnsOpen(!columnsOpen)}
        >
          <Columns3 size={14} />
          Columns
        </button>
      </div>
      {columnsOpen && (
        <div className="column-list">
          {table.getAllLeafColumns().map((c) => (
            <label key={c.id}>
              <input
                type="checkbox"
                checked={c.getIsVisible()}
                disabled={
                  c.getIsVisible() && table.getVisibleLeafColumns().length === 1
                }
                onChange={c.getToggleVisibilityHandler()}
              />
              {label(c.id)}
            </label>
          ))}
        </div>
      )}
      <div className="table-scroll">
        <table style={{ minWidth: table.getTotalSize(), tableLayout: "fixed" }}>
          <thead>
            {table.getHeaderGroups().map((g) => (
              <tr key={g.id}>
                {g.headers.map((h) => (
                  <th
                    key={h.id}
                    style={{ width: h.getSize() }}
                    aria-sort={
                      h.column.getIsSorted() === "asc"
                        ? "ascending"
                        : h.column.getIsSorted() === "desc"
                          ? "descending"
                          : "none"
                    }
                  >
                    <button onClick={h.column.getToggleSortingHandler()}>
                      {h.column.columnDef.header as string}
                      <ArrowUpDown size={11} />
                    </button>
                    <div
                      className="resizer"
                      onMouseDown={h.getResizeHandler()}
                      onTouchStart={h.getResizeHandler()}
                    />
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((r) => (
              <tr key={r.id}>
                {r.getVisibleCells().map((c) => (
                  <td key={c.id}>
                    {flexRender(c.column.columnDef.cell, c.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!count && <p className="empty">No employees match these filters.</p>}
      </div>
      <footer>
        <span>
          Page {count ? table.getState().pagination.pageIndex + 1 : 0} of{" "}
          {table.getPageCount()}
        </span>
        <div>
          <button
            aria-label="Previous page"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            <ChevronLeft size={14} />
          </button>
          <button
            aria-label="Next page"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </footer>
    </section>
  );
}
