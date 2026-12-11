import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  createHashRouter,
  RouterProvider,
  Routes,
  Route,
  NavLink,
  Navigate,
  useNavigate,
  useLocation,
} from "react-router-dom";
import {
  LayoutDashboard,
  UsersRound,
  CalendarCheck2,
  CalendarDays,
  Timer,
  CalendarClock,
  BriefcaseBusiness,
  ClipboardCheck,
  Target,
  GraduationCap,
  LogOut,
  Wallet,
  CreditCard,
  Laptop,
  Headphones,
  ChartNoAxesCombined,
  Settings2,
  PanelLeftClose,
  Menu,
  Search,
  Bell,
  Moon,
  Sun,
  ChevronDown,
  ChevronRight,
  Sparkles,
  X,
  Send,
  RotateCcw,
  UserRound,
  Check,
  Building2,
} from "lucide-react";
import {
  DB,
  Row,
  id,
  roles,
  groups,
  path,
  today,
  offset,
  visibleMenus,
  isHR,
  fmt,
  money,
} from "./catalog";
import { seed, rolePerson } from "./data";
import { attendanceStatus, balance, makePayroll } from "./engine";
import { useApp, Context, Dialog, DialogView, Avatar, Empty } from "./ui";
import { Workspace } from "./Workspace";
import {workspacePages} from "./catalog";
import {MapPinned,History,Tablet,Settings} from "lucide-react";
import {migrateLocations,auditLocations} from "./locationModel";
import Dashboard from "./Dashboard";
import Module from "./Modules";
import { customers, migrateBusiness, logActivity } from "./business";
import { BusinessPage, BusinessRecord } from "./BusinessRecords";
import { Profile } from "./Employees";
import { Analytics } from "./Analytics";

import { migrate } from "./workforce";
import "./style.css";
import "./workforce.css";
const icons = [
  LayoutDashboard,
  UsersRound,
  CalendarCheck2,
  CalendarDays,
  Timer,
  CalendarClock,
  BriefcaseBusiness,
  ClipboardCheck,
  Target,
  GraduationCap,
  LogOut,
  Wallet,
  CreditCard,
  Laptop,
  Headphones,
  ChartNoAxesCombined,
  Settings2,MapPinned,History,Tablet,Settings,
];
const key = "orbit-people-workspace-v1";
function fresh() {
  const db = seed();
  const m = new Date();
  m.setDate(1);
  m.setMonth(m.getMonth() - 1);
  const r: Row = {
    id: id(),
    month: today(m).slice(0, 7),
    date: today(m),
    status: "Approved",
  };
  makePayroll(db, r);
  db.Payroll.push(r);
  return migrateBusiness(migrateLocations(db));
}
function read() {
  const s = localStorage.getItem(key);
  if (s) {
    try {
      const data = JSON.parse(s);
      if (Array.isArray(data.Employees) && Array.isArray(data.Workflows))
        return migrateBusiness(migrateLocations(migrate(data as DB)));
    } catch {}
  }
  return fresh();
}
function Brand({ name }: { name: string }) {
  return (
    <div className="brand">
      <img src="./qs-logo.png" alt="QS" className="brand-logo" />
      <b>{name}</b>
    </div>
  );
}
function Assistant() {
  const { db, me } = useApp(),
    [open, O] = useState(false),
    [q, Q] = useState(""),
    [msgs, S] = useState<{ q: string; a: string }[]>([]),
    ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest" });
  }, [msgs]);
  const ask = (question: string) => {
    if (!question.trim()) return;
    const s = question.toLowerCase();
    let a =
      "Ask about your leave balance, attendance, latest payslip, holidays, leave application, or expenses.";
    if (s.includes("balance"))
      a = ["Casual", "Sick", "Earned"]
        .map((t) => t + " · " + balance(db, me, t) + " days")
        .join("\n");
    else if (s.includes("attendance"))
      a = "Your attendance today is " + attendanceStatus(db, me, today()) + ".";
    else if (s.includes("payslip")) {
      const slip = db.Slips.filter(
        (x) =>
          x.person === me &&
          db.Payroll.some((r) => r.id === x.run && r.status === "Approved"),
      ).sort((a, b) => b.month.localeCompare(a.month))[0];
      a = slip
        ? "Your latest approved payslip is for " +
          slip.month +
          ". Net pay is " +
          money(slip.net) +
          "."
        : "You have no approved payslips yet.";
    } else if (s.includes("holiday"))
      a =
        db.Holidays.filter((h) => h.date >= today())
          .sort((a, b) => a.date.localeCompare(b.date))
          .slice(0, 4)
          .map((h) => fmt(h.date) + " · " + h.name)
          .join("\n") || "No upcoming holidays configured.";
    else if (s.includes("leave"))
      a =
        "Open Leave, choose New leave request, select the leave type and dates, enter a reason, and save it for manager review.";
    else if (s.includes("expense")) {
      const r = db.Expenses.find((r) => r.person === me);
      a = r
        ? "Your latest " +
          r.type.toLowerCase() +
          " claim for " +
          money(r.amount) +
          " is " +
          r.status.toLowerCase() +
          "."
        : "You have no expense claims.";
    }
    S([...msgs, { q: question, a }]);
    Q("");
  };
  return (
    <div className="assistant">
      {open && (
        <div className="chat">
          <div className="panel-head">
            <h3>HR Assistant</h3>
            <button
              className="icon"
              onClick={() => O(false)}
              aria-label="Close assistant"
            >
              <X size={17} />
            </button>
          </div>
          <div className="messages">
            <p>What can I help you find?</p>
            {[
              "Leave balance",
              "My attendance",
              "Latest payslip",
              "Upcoming holidays",
              "Apply for leave",
              "Expense status",
            ].map((s) => (
              <button className="suggest" key={s} onClick={() => ask(s)}>
                {s}
              </button>
            ))}
            {msgs.map((m, i) => (
              <div key={i}>
                <b>{m.q}</b>
                <p>{m.a}</p>
              </div>
            ))}
            <div ref={ref} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(q);
            }}
          >
            <input
              aria-label="Question"
              value={q}
              onChange={(e) => Q(e.target.value)}
              placeholder="Ask a question…"
            />
            <button aria-label="Send" className="icon">
              <Send size={17} />
            </button>
          </form>
        </div>
      )}
      <button className="chat-toggle" onClick={() => O(!open)}>
        <Sparkles size={18} />
        HR Assistant
      </button>
    </div>
  );
}
function App() {
  const [db, setDB] = useState(read),
    [role, R] = useState(
      () => localStorage.getItem("orbit-role") || "Super Admin",
    ),
    [dark, D] = useState(() => localStorage.getItem("orbit-theme") === "dark"),
    [compact, C] = useState(false),
    [mobile, B] = useState(false),
    [panel, P] = useState(""),
    [query, Q] = useState(""),
    [dialog, modal] = useState<Dialog | null>(null),
    [msg, toast] = useState(""),
    [selected, S] = useState("Employee");
  const nav = useNavigate(),
    loc = useLocation(),
    searchRef = useRef<HTMLInputElement>(null),
    roleValid = roles.includes(role),
    me = rolePerson(role),
    employee = db.Employees.find((e) => e.id === me),
    allowed = visibleMenus(db, role).filter(k => !workspacePages.includes(k) || isHR(role) || (["Manager","Employee"].includes(role) && workspacePages.indexOf(k)<2)),
    current =
      Object.values(groups)
        .flat()
        .find(
          (k) =>
            path(k) === loc.pathname || loc.pathname.startsWith(path(k) + "/"),
        ) || "Dashboard";
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("orbit-theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      const saved = raw ? JSON.parse(raw) : undefined;
      if (
        !saved?.CompanyIdentity ||
        !saved?.WorkforceVersion ||
        !saved?.OfficeLocations ||
        !saved?.BusinessVersion
      )
        localStorage.setItem(key, JSON.stringify(db));
    } catch {
      toast(
        "Workspace changes could not be saved. Existing browser data was retained.",
      );
    }
  }, []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => toast(""), 3500);
    return () => clearTimeout(t);
  }, [msg]);
  useEffect(() => {
    P("");
    B(false);
    Q("");
  }, [loc.pathname]);
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === "Escape") {
        P("");
        B(false);
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === key) setDB(read());
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  function change(message: string, fn: (d: DB) => void, person = "all") {
    try {
      const d = read();
      const before = {Employees:d.Employees.map(e=>({...e})), OfficeLocations:d.OfficeLocations.map(o=>({...o}))};
      const times = new Map(d.Timesheets.map((r) => [r.id, JSON.stringify(r)]));
      fn(d);
      for (const row of d.Timesheets)
        if (row.projectId && times.get(row.id) !== JSON.stringify(row))
          logActivity(
            d,
            "Projects",
            row.projectId,
            "Timesheet · " + row.status,
            me,
            "Note",
            [row.date, row.task, row.hours + " hours"].join(" · "),
          );
      auditLocations(before,d,role,me);
      const time = new Date().toISOString();
      d.Audit.unshift({ id: id(), name: message, time, role, person });
      d.Alerts.unshift({ id: id(), name: message, person, time });
      localStorage.setItem(key, JSON.stringify(d));
      setDB(d);
      toast(message);
      return true;
    } catch (e) {
      toast((e as Error).message);
      return false;
    }
  }
  function switchRole(r: string) {
    R(r);
    localStorage.setItem("orbit-role", r);
    P("");
    modal(null);
    nav(r === "signed out" ? "/login" : "/dashboard");
  }
  const alerts = db.Alerts.filter(
    (x) =>
      x.person === "all" ||
      x.person === me ||
      isHR(role) ||
      (role === "Manager" && /Created|Submitted/.test(x.name)) ||
      (role === "Finance Admin" && /Approve|payroll/.test(x.name)),
  );
  function reset() {
    P("");
    modal({
      title: "Reset demo data?",
      content: (
        <>
          <p>
            Restore the original employees and sample workflows. This clears
            changes saved in this browser.
          </p>
          <div className="buttons">
            <button className="secondary" onClick={() => modal(null)}>
              Cancel
            </button>
            <button
              className="danger"
              onClick={() => {
                const next = fresh();
                localStorage.setItem(key, JSON.stringify(next));
                setDB(next);
                modal(null);
                nav("/dashboard");
                toast("Demo data restored");
              }}
            >
              Reset demo data
            </button>
          </div>
        </>
      ),
    });
  }
  if (!roleValid || loc.pathname === "/login")
    return (
      <main className="login">
        <section>
          <Brand name={db.Company[0]?.name || "QubeSpace LLP"} />
          <h1>Enter your workspace</h1>
          <p>Choose a demo role to explore your HR workspace.</p>
          <label>
            Demo role
            <select value={selected} onChange={(e) => S(e.target.value)}>
              {roles.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <button className="primary" onClick={() => switchRole(selected)}>
            Enter workspace
          </button>
          <small>
            Roles simulate frontend permissions. Data stays in this browser.
          </small>
        </section>
      </main>
    );
  const sidebarItems = allowed.filter((name) => !["Quotes", "Contracts", "Campaigns"].includes(name)),
    navNames = Object.values(groups).flat(),
    results = allowed.filter((k) =>
      k.toLowerCase().includes(query.toLowerCase()),
    ),
    people =
      allowed.includes("Employees") && query
        ? db.Employees.filter(
            (e) =>
              !e.deleted && e.name.toLowerCase().includes(query.toLowerCase()),
          ).slice(0, 5)
        : [];
  return (
    <Context.Provider value={{ db, role, me, change, modal, toast }}>
      <div
        className={
          "shell " + (compact ? "compact " : "") + (mobile ? "mobile-open" : "")
        }
      >
        {mobile && (
          <button
            className="shade"
            aria-label="Close navigation"
            onClick={() => B(false)}
          />
        )}
        <aside>
          <Brand name={db.Company[0]?.name || "QubeSpace LLP"} />
          <div className="workspace">
            <span>
              <Building2 size={17} />
            </span>
            <div>
              <b>{db.Company[0]?.name || "QubeSpace LLP"}</b>
              <small>Company workspace</small>
            </div>
          </div>
          <nav>
            {Object.entries(groups).map(
              ([title, items]) =>
                items.some((k) => sidebarItems.includes(k)) && (
                  <section key={title}>
                    <h5>{title}</h5>
                    {items
                      .filter((k) => sidebarItems.includes(k))
                      .map((k) => {
                        const I =
                          icons[navNames.indexOf(k)] ||
                          (k === "Project Management"
                            ? BriefcaseBusiness
                            : UsersRound);
                        return (
                          <NavLink key={k} title={k} to={path(k)}>
                            <I size={18} />
                            <span>{k}</span>
                          </NavLink>
                        );
                      })}
                  </section>
                ),
            )}
          </nav>
          <button
            className="collapse"
            onClick={() => {
              C(!compact);
              B(false);
            }}
          >
            <PanelLeftClose size={18} />
            <span>Collapse sidebar</span>
          </button>
        </aside>
        <div className="main">
          <header>
            <button
              className="icon mobile-menu"
              onClick={() => B(true)}
              aria-label="Open navigation"
            >
              <Menu />
            </button>
            <div className="global">
              <Search size={17} />
              <input
                ref={searchRef}
                placeholder="Search workspace…"
                aria-label="Global search"
                value={query}
                onFocus={() => P("search")}
                onChange={(e) => {
                  Q(e.target.value);
                  P("search");
                }}
              />
              <kbd>Ctrl K</kbd>
              {panel === "search" && (
                <div className="popover search-results">
                  {results.slice(0, 6).map((k) => (
                    <button
                      key={k}
                      onClick={() => {
                        nav(path(k));
                        P("");
                      }}
                    >
                      {k}
                      <ChevronRight size={14} />
                    </button>
                  ))}
                  {people.map((e) => (
                    <button
                      key={e.id}
                      onClick={() => {
                        nav("/employees/" + e.id);
                        P("");
                      }}
                    >
                      <Avatar name={e.name} />
                      {e.name}
                    </button>
                  ))}
                  {!results.length && !people.length && <Empty />}
                </div>
              )}
            </div>
            <div className="header-actions">
              <button
                className="icon"
                aria-label="Toggle theme"
                onClick={() => D(!dark)}
              >
                {dark ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <div className="anchor">
                <button
                  className="icon bell"
                  aria-label="Notifications"
                  onClick={() => P(panel === "alerts" ? "" : "alerts")}
                >
                  <Bell size={18} />
                  {alerts.some((x) => !x["read" + me]) && <i />}
                </button>
                {panel === "alerts" && (
                  <div className="popover">
                    <h3>Notifications</h3>
                    {alerts.slice(0, 12).map((x) => (
                      <div className="line" key={x.id}>
                        <span>
                          <b>{x.name}</b>
                          <small>{new Date(x.time).toLocaleString()}</small>
                        </span>
                      </div>
                    ))}
                    <button
                      onClick={() => {
                        const d = structuredClone(db);
                        d.Alerts.forEach((x) => (x["read" + me] = "yes"));
                        localStorage.setItem(key, JSON.stringify(d));
                        setDB(d);
                        P("");
                      }}
                    >
                      <Check size={15} />
                      Mark all read
                    </button>
                  </div>
                )}
              </div>
              <div className="anchor">
                <button
                  className="profile"
                  onClick={() => P(panel === "profile" ? "" : "profile")}
                >
                  <Avatar name={employee?.name || role} />
                  <span>
                    <b>{employee?.name}</b>
                    <small>{role}</small>
                  </span>
                  <ChevronDown size={14} />
                </button>
                {panel === "profile" && (
                  <div className="popover">
                    <h3>Demo role</h3>
                    {roles.map((r) => (
                      <button key={r} onClick={() => switchRole(r)}>
                        {r}
                        {r === role && <Check size={15} />}
                      </button>
                    ))}
                    <small>Frontend demo permissions</small>
                    {isHR(role) && (
                      <button onClick={reset}>
                        <RotateCcw size={15} />
                        Reset demo data
                      </button>
                    )}
                    <button onClick={() => switchRole("signed out")}>
                      <LogOut size={15} />
                      Demo login
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>
          {panel && (
            <button
              className="dismiss"
              aria-label="Dismiss menu"
              onClick={() => P("")}
            />
          )}
          <main className="content">
            <div className="breadcrumb">
              Workspace <ChevronRight size={12} />
              <b>{current}</b>
            </div>
            <Routes>
              {allowed.includes("Employees") && (
                <>
                  <Route
                    path="/employees/:employeeId/edit"
                    element={<Profile edit />}
                  />
                  <Route path="/employees/:employeeId" element={<Profile />} />
                </>
              )}
              <Route path="/reports/leave" element={<Analytics report />} />
              {allowed
                .filter((k) => customers.includes(k))
                .map((k) => (
                  <Route
                    key={k}
                    path={path(k) + "/:rid"}
                    element={<BusinessRecord key={loc.pathname} kind={k} />}
                  />
                ))}
              {allowed.includes("Project Management") && (
                <>
                  <Route
                    path="/project-management/:rid"
                    element={
                      <BusinessRecord key={loc.pathname} kind="Projects" />
                    }
                  />
                  <Route
                    path="/project-management/task/:rid"
                    element={<BusinessRecord key={loc.pathname} kind="Tasks" />}
                  />
                  <Route
                    path="/projects"
                    element={<Navigate to="/project-management" replace />}
                  />
                  <Route
                    path="/tasks"
                    element={
                      <Navigate
                        to="/project-management?view=All+Tasks"
                        replace
                      />
                    }
                  />
                </>
              )}
              {allowed.map((k) => (
                <Route
                  key={k}
                  path={path(k)}
                  element={
                    customers.includes(k) || k === "Project Management" ? (
                      <BusinessPage
                        key={k + role}
                        kind={k === "Project Management" ? "Projects" : k}
                      />
                    ) : workspacePages.includes(k) ? (
                      <Workspace key={k + role} page={k} />
                    ) : k === "Dashboard" ? (
                      <Dashboard />
                    ) : (
                      <Module key={k + role} k={k} />
                    )
                  }
                />
              ))}
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </main>
        </div>
      </div>
      <Assistant key={role} />
      {dialog && (
        <DialogView
          key={dialog.title}
          dialog={dialog}
          close={() => modal(null)}
        />
      )}{" "}
      {msg && (
        <div
          role="status"
          className="toast"
          ref={(e) => {
            if (e) e.setAttribute("popover", "manual");
            if (e && "showPopover" in e && !e.matches(":popover-open"))
              e.showPopover();
          }}
        >
          {msg}
        </div>
      )}
    </Context.Provider>
  );
}
createRoot(document.getElementById("root")!).render(
  <RouterProvider
    router={createHashRouter([{ path: "*", element: <App /> }])}
  />,
);
