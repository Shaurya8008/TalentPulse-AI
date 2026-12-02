import {
  StrictMode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig, motion } from "motion/react";
import {
  PanelsTopLeft,
  ChartNoAxesColumnIncreasing,
  ScanLine,
  TrendingUp,
  SlidersHorizontal,
  Network,
  Waypoints,
  ShieldCheck,
  Table2,
  Settings2,
  Search,
  Moon,
  Sun,
  Download,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
  Database,
  Layers3,
  Menu,
} from "lucide-react";
import { Header, Panel, Dialog, State } from "./ui";
import { Overview, Retention } from "./Retention";
import { Forecast } from "./Forecast";
import { Workforce } from "./Workforce";
import { Studio } from "./Studio";
import { Models, Explain } from "./Models";
import { Quality } from "./Quality";
import { EmployeeTable, display, label } from "./Table";
import {
  download,
  fmt,
  pct,
  useApi,
  Workspace,
  type Row,
  type Scored,
  type Health,
} from "./data";
import "@fontsource-variable/inter";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "./style.css";
const nav = [
  [
    "Workspace",
    [
      ["Overview", "/", PanelsTopLeft],
      ["Workforce Analytics", "/workforce", ChartNoAxesColumnIncreasing],
      ["Retention Intelligence", "/retention", ScanLine],
      ["Performance Forecast", "/forecast", TrendingUp],
    ],
  ],
  [
    "Machine learning",
    [
      ["Prediction Studio", "/studio", SlidersHorizontal],
      ["Model Observatory", "/models", Network],
      ["Explainability", "/explain", Waypoints],
    ],
  ],
  [
    "System",
    [
      ["Data Quality", "/quality", ShieldCheck],
      ["Dataset Explorer", "/explorer", Table2],
      ["Settings", "/settings", Settings2],
    ],
  ],
] as const;
const links = nav.flatMap(([group, items]) =>
  items.map(([name, path, Icon]) => ({ name, path, Icon, group })),
);
function App() {
  const location = useLocation(),
    navigate = useNavigate(),
    active = links.find((n) => n.path === location.pathname);
  const h = useApi<Health>("health"),
    data = useApi<Row[]>("workforce");
  const rows = data.data;
  const held = useMemo(
    () =>
      rows?.filter((r): r is Scored => r.attrition_probability !== null) || [],
    [rows],
  );
  const [dark, setDark] = useState(
      () => localStorage.getItem("tp-theme") === "dark",
    ),
    [collapsed, collapse] = useState(
      () => localStorage.getItem("tp-nav") === "small",
    ),
    [mobile, setMobile] = useState(false),
    [search, setSearch] = useState(false),
    [exp, setExp] = useState(false),
    [term, setTerm] = useState(""),
    [id, setId] = useState("");
  const content = useRef<HTMLElement>(null);
  const open = useCallback((i: string) => setId(i), []);
  const record = useMemo(
    () => rows?.find((r) => r.employee_id === id),
    [rows, id],
  );
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("tp-theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    localStorage.setItem("tp-nav", collapsed ? "small" : "full");
  }, [collapsed]);
  useEffect(() => {
    setMobile(false);
    window.scrollTo(0, 0);
    document.title = (active?.name || "Workspace") + " · TalentPulse";
  }, [location.pathname, active]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setId("");
        setExp(false);
        setSearch((s) => !s);
        setTerm("");
      }
      if (e.key === "Escape") setMobile(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const settings = (
    <>
      <Header
        name="Settings"
        desc="Manage display preferences for this browser."
      />
      <Panel name="Workspace appearance">
        <div className="setting">
          <div>
            <h3>Color theme</h3>
            <p>Choose the interface appearance.</p>
          </div>
          <select
            aria-label="Color theme"
            value={dark ? "Dark" : "Light"}
            onChange={(e) => setDark(e.target.value === "Dark")}
          >
            <option>Light</option>
            <option>Dark</option>
          </select>
        </div>
        <div className="setting">
          <div>
            <h3>Sidebar density</h3>
            <p>Show navigation labels or use the compact icon rail.</p>
          </div>
          <select
            aria-label="Sidebar density"
            value={collapsed ? "Compact" : "Expanded"}
            onChange={(e) => collapse(e.target.value === "Compact")}
          >
            <option>Expanded</option>
            <option>Compact</option>
          </select>
        </div>
      </Panel>
    </>
  );
  return (
    <div
      className={
        "app " + (collapsed ? "collapsed " : "") + (mobile ? "mobile-open" : "")
      }
    >
      <a className="skip" href="#main">
        Skip to content
      </a>
      {mobile && (
        <button
          className="scrim"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className="sidebar">
        <Link to="/" className="brand" aria-label="TalentPulse overview">
          <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
            <rect width="32" height="32" rx="8" fill="#175b45" />
            <path
              d="M4 18h5l4-10 4.3 17L21 13l2 5h5"
              fill="none"
              stroke="#ecf7ef"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
          </svg>
          <b>
            TalentPulse<span> AI</span>
          </b>
        </Link>
        <nav aria-label="Main navigation">
          {nav.map(([group, items]) => (
            <section key={group}>
              <h3>{group}</h3>
              {items.map(([name, path, Icon]) => (
                <NavLink
                  key={path}
                  end
                  to={path}
                  title={name}
                  aria-label={name}
                >
                  <Icon size={17} />
                  <span>{name}</span>
                </NavLink>
              ))}
            </section>
          ))}
        </nav>
        <div className="side-foot">
          <div className="source">
            <Database size={17} />
            <div>
              <strong>Capstone workspace</strong>
              <small>Synthetic workforce data</small>
            </div>
          </div>
          <button
            onClick={() => {
              collapse(!collapsed);
              setMobile(false);
            }}
            aria-label="Toggle sidebar"
          >
            {collapsed ? (
              <PanelLeftOpen size={16} />
            ) : (
              <PanelLeftClose size={16} />
            )}
            <span>Collapse sidebar</span>
          </button>
        </div>
      </aside>
      <div className="workspace">
        <div className="topbar">
          <button
            className="menu icon"
            aria-label="Open navigation"
            onClick={() => setMobile(!mobile)}
          >
            <Menu size={18} />
          </button>
          <div className="crumb">
            <Layers3 size={14} />
            <span>{active?.group || "Workspace"}</span>
            <ChevronRight size={12} />
            <b>{active?.name || "Page"}</b>
          </div>
          <div className="top-actions">
            <button
              className="command"
              aria-label="Search employees and pages"
              onClick={() => {
                setTerm("");
                setSearch(true);
              }}
            >
              <Search size={14} />
              <span>Search workspace</span>
              <kbd>⌘ K</kbd>
            </button>
            {h.data && (
              <span
                className="version"
                title={"Dataset SHA-256 prefix " + h.data.version}
              >
                <i />
                Dataset {h.data.version}
              </span>
            )}
            <button
              className="icon"
              aria-label="Toggle theme"
              onClick={() => setDark(!dark)}
            >
              {dark ? <Moon size={16} /> : <Sun size={16} />}
            </button>
            <button
              onClick={() => setExp(true)}
              disabled={!rows}
              aria-label="Export data"
            >
              <Download size={15} />
              <span>Export</span>
            </button>
          </div>
        </div>
        <main id="main" tabIndex={-1} ref={content}>
          {rows && h.data ? (
            <Workspace.Provider
              value={{ rows, held, health: h.data, open, dark }}
            >
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0.65, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16 }}
              >
                <Routes>
                  <Route path="/" element={<Overview />} />
                  <Route path="/retention" element={<Retention />} />
                  <Route path="/workforce" element={<Workforce />} />
                  <Route path="/studio" element={<Studio />} />
                  <Route path="/forecast" element={<Forecast />} />
                  <Route path="/models" element={<Models key="models" />} />
                  <Route path="/explain" element={<Explain />} />
                  <Route path="/quality" element={<Quality />} />
                  <Route
                    path="/explorer"
                    element={
                      <>
                        <Header
                          name="Dataset explorer"
                          desc="Search, filter and inspect the complete reconciled employee dataset."
                        />
                        <EmployeeTable name="Employee records" rows={rows} />
                      </>
                    }
                  />
                  <Route path="/settings" element={settings} />
                  <Route
                    path="*"
                    element={
                      <div className="empty">
                        Page unavailable. <Link to="/">Return to overview</Link>
                      </div>
                    }
                  />
                </Routes>
              </motion.div>
            </Workspace.Provider>
          ) : (
            <State
              error={data.error || h.error}
              retry={() => {
                data.refetch();
                h.refetch();
              }}
            />
          )}
        </main>
      </div>
      {search && (
        <Dialog title="Search workspace" close={() => setSearch(false)}>
          <div className="palette">
            <label className="searchbox">
              <Search size={16} />
              <input
                autoFocus
                aria-label="Search pages or employees"
                placeholder="Page, employee ID, role or department…"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
              />
            </label>
            <small>Pages</small>
            {links
              .filter((l) => l.name.toLowerCase().includes(term.toLowerCase()))
              .map((l) => (
                <button
                  key={l.path}
                  onClick={() => {
                    navigate(l.path);
                    setSearch(false);
                  }}
                >
                  <l.Icon size={16} />
                  {l.name}
                  <ChevronRight size={14} />
                </button>
              ))}
            <small>Employees</small>
            {(rows || [])
              .filter((r) =>
                (r.employee_id + " " + r.department + " " + r.job_role)
                  .toLowerCase()
                  .includes(term.toLowerCase()),
              )
              .slice(0, 12)
              .map((r) => (
                <button
                  key={r.employee_id}
                  onClick={() => {
                    setSearch(false);
                    open(r.employee_id);
                  }}
                >
                  <b className="mono">{r.employee_id}</b>
                  {r.department} · {r.job_role}
                </button>
              ))}
            {!(rows || []).some((r) =>
              (r.employee_id + " " + r.department + " " + r.job_role)
                .toLowerCase()
                .includes(term.toLowerCase()),
            ) && <p>No matching employees.</p>}
          </div>
        </Dialog>
      )}
      {exp && rows && (
        <Dialog title="Export workspace data" close={() => setExp(false)}>
          <div className="palette">
            {[
              ["Historical employee records", rows],
              ["Held-out predictions", held],
            ].map(([n, rs]) => (
              <button
                key={String(n)}
                onClick={() => {
                  download(rs as Row[], String(n));
                  setExp(false);
                }}
              >
                <Download size={16} />
                {String(n)}
                <small>{fmt((rs as Row[]).length)} rows</small>
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {record && (
        <Dialog drawer title="Employee profile" close={() => setId("")}>
          <div className="profile">
            <span className="overline">EMPLOYEE RECORD</span>
            <h1>{record.employee_id}</h1>
            <p>
              {record.department} · {record.job_role}
            </p>
            {record.attrition_probability !== null ? (
              <div className="profile-scores">
                <div>
                  <small>Attrition probability</small>
                  <strong>{pct(record.attrition_probability)}</strong>
                </div>
                <div>
                  <small>Forecast score</small>
                  <strong>
                    {fmt(Number(record.predicted_performance), 1)}
                  </strong>
                </div>
              </div>
            ) : (
              <p className="callout">
                Historical profile outside the scored holdout.
              </p>
            )}
            <h3>Recorded attributes</h3>
            <dl>
              {Object.entries(record).map(([k, v]) => (
                <div key={k}>
                  <dt>{label(k)}</dt>
                  <dd>{display(k, v)}</dd>
                </div>
              ))}
            </dl>
            <p className="note">
              Synthetic employee profile. Model outputs support human-led
              review.
            </p>
          </div>
        </Dialog>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: 1 } } })}
      >
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </QueryClientProvider>
    </MotionConfig>
  </StrictMode>,
);
