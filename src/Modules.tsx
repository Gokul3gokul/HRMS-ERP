import {punch} from "./locationModel";
import { ExportLauncher } from "./LeaveExport";
import { monthEnd } from "./workforce";
import { Directory } from "./Employees";
import { WeeklyTime } from "./ProjectTime";
import { useState, useEffect } from "react";
import {
  Search,
  Plus,
  ChevronRight,
  ChevronLeft,
  Clock3,
  Download,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  DB,
  Row,
  schema,
  fmt,
  today,
  offset,
  id,
  checks,
  stages,
  money,
  label,
  isHR,
  policies,
  path,
} from "./catalog";
import {
  useApp,
  Panel,
  Tabs,
  Badge,
  Empty,
  Avatar,
  saveCSV,
  personRows,
} from "./ui";
import { attendanceStatus, balance, personName, makePayroll } from "./engine";
import { Details, canCreate, useEditor, useMove, display } from "./records";
export function Table({ k, rows }: { k: string; rows?: Row[] }) {
  const { db, role, me, modal } = useApp(),
    edit = useEditor(),
    [q, search] = useState(""),
    [filter, setFilter] = useState("All"),
    [page, setPage] = useState(1);
  const cols =
      k === "Payroll" && role === "Employee"
        ? ["month", "status"]
        : schema[k].cols,
    data = (rows || personRows(db, k, role, me)).filter(
      (r) =>
        k !== "Payroll" ||
        role !== "Employee" ||
        (r.status === "Approved" &&
          db.Slips.some((s) => s.run === r.id && s.person === me)),
    ),
    key = k === "Employees" ? "dept" : "status",
    found = data.filter(
      (r) =>
        (filter === "All" || r[key] === filter) &&
        cols.some((c) =>
          display(db, k, r, c).toLowerCase().includes(q.toLowerCase()),
        ),
    ),
    pages = Math.max(1, Math.ceil(found.length / 8)),
    p = Math.min(page, pages);
  const open = (r: Row) =>
    modal({
      title: schema[k].title[0].toUpperCase() + schema[k].title.slice(1),
      content: <Details k={k} rid={r.id} />,
    });
  return (
    <section className="panel table-panel">
      <div className="table-summary">
        <h2>{k === "Employees" ? "Employee directory" : k}</h2>
        <small aria-live="polite">
          {found.length} {found.length === 1 ? "record" : "records"}
        </small>
      </div>
      <div className="table-tools">
        <div className="search-field">
          <Search size={16} />
          <input
            aria-label={"Search " + k}
            placeholder={"Search " + k.toLowerCase() + "…"}
            value={q}
            onChange={(e) => {
              search(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <select
          aria-label={"Filter " + k}
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="All">
            All {key === "dept" ? "departments" : "statuses"}
          </option>
          {[...new Set(data.map((r) => r[key]).filter(Boolean))].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {k === "Leave" && (
          <ExportLauncher
            initial={{ status: filter === "All" ? "Approved" : filter }}
            candidates={data.filter((r) =>
              cols.some((c) =>
                display(db, k, r, c).toLowerCase().includes(q.toLowerCase()),
              ),
            )}
          />
        )}
        {k !== "Employees" &&
          canCreate(k, role) &&
          !(k === "Company" && data.length) && (
            <button className="primary" onClick={() => edit(k)}>
              <Plus size={16} />
              {k === "Payroll" ? "Process payroll" : "New " + schema[k].title}
            </button>
          )}
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c}>{label(k, c)}</th>
              ))}
              <th aria-label="Details" />
            </tr>
          </thead>
          <tbody>
            {found.slice((p - 1) * 8, p * 8).map((r) => (
              <tr key={r.id} onClick={() => open(r)}>
                {cols.map((c, i) => (
                  <td key={c}>
                    {c === "status" ? (
                      <Badge s={r.status} />
                    ) : i === 0 && ["person", "name"].includes(c) ? (
                      <span className="cell-name">
                        {(c === "person" || k === "Employees") && (
                          <Avatar name={display(db, k, r, c)} />
                        )}
                        <span>
                          <b>{display(db, k, r, c)}</b>
                          {k === "Employees" && <small>{r.email}</small>}
                        </span>
                      </span>
                    ) : c === "dept" || c === "type" ? (
                      <span className="category-pill">
                        {display(db, k, r, c)}
                      </span>
                    ) : (
                      display(db, k, r, c)
                    )}
                  </td>
                ))}
                <td>
                  <button
                    aria-label={"View " + schema[k].title}
                    className="manage"
                    onClick={(e) => {
                      e.stopPropagation();
                      open(r);
                    }}
                  >
                    Manage <ChevronRight size={13} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!found.length && <Empty />}
      </div>
      <footer className="pager">
        <small>
          {found.length} records · Page {p} of {pages}
        </small>
        <button
          aria-label="Previous page"
          disabled={p <= 1}
          onClick={() => setPage(p - 1)}
        >
          <ChevronLeft size={16} />
        </button>
        <button
          aria-label="Next page"
          disabled={p >= pages}
          onClick={() => setPage(p + 1)}
        >
          <ChevronRight size={16} />
        </button>
      </footer>
    </section>
  );
}
function Clock() {
  const { db, me, change } = useApp(),
    [now, tick] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const active = db.Attendance.find(
      (r) => r.person === me && r.status === "Clocked in",
    ),
    done = db.Attendance.some(
      (r) =>
        r.person === me &&
        r.date === today() &&
        ["Present", "Late", "Half-day"].includes(r.status),
    );
  const seconds = active
    ? Math.max(0, Math.floor((now - +active.stamp) / 1000))
    : 0;
  return (
    <div className="callout">
      <Clock3 />
      <div>
        <b>
          {active
            ? "Working time · " +
              new Date(seconds * 1000).toISOString().slice(11, 19)
            : done
              ? "Attendance recorded today"
              : "Your attendance"}
        </b>
        <small>
          {personName(db, me)} · {fmt(today())}
        </small>
      </div>
      <button
        className="primary"
        disabled={!active && done}
        onClick={() =>
          change(
            active ? "Checked out" : "Checked in",
            (d) => {
              const time = new Date().toTimeString().slice(0, 5);
              if (active) {
                const r = d.Attendance.find((x) => x.id === active.id);
                if (!r || r.status !== "Clocked in")
                  throw Error("This clock entry is already closed.");
                if(r.simulated){punch(d,me,"","",r.date,time,true);return;}
                r.end = time;
                r.hours = ((Date.now() - Number(r.stamp)) / 3600000).toFixed(2);
                r.status =
                  +r.hours < 5
                    ? "Half-day"
                    : r.start > "09:15"
                      ? "Late"
                      : "Present";
              } else {
                if (
                  d.Attendance.some(
                    (x) =>
                      x.person === me &&
                      (x.status === "Clocked in" ||
                        (x.date === today() &&
                          ["Present", "Late", "Half-day"].includes(x.status))),
                  )
                )
                  throw Error("Attendance already recorded.");
                d.Attendance.unshift({
                  id: id(),
                  person: me,
                  date: today(),
                  start: time,
                  stamp: String(Date.now()),
                  status: "Clocked in",
                });
              }
            },
            me,
          )
        }
      >
        {active ? "Check out" : done ? "Completed" : "Check in"}
      </button>
    </div>
  );
}
function Pipeline() {
  const { db, role, modal } = useApp(),
    move = useMove(),
    edit = useEditor();
  return (
    <>
      <div className="tool-row">
        {canCreate("Recruitment", role) && (
          <button className="primary" onClick={() => edit("Recruitment")}>
            <Plus size={16} />
            Add candidate
          </button>
        )}
      </div>
      <div className="kanban">
        {stages.map((s) => (
          <section
            key={s}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              const r = db.Recruitment.find(
                (x) => x.id === e.dataTransfer.getData("text/plain"),
              );
              if (r && r.status !== s && canCreate("Recruitment", role))
                move(r, s);
            }}
          >
            <h4>
              {s}{" "}
              <small>
                {db.Recruitment.filter((x) => x.status === s).length}
              </small>
            </h4>
            {db.Recruitment.filter((x) => x.status === s).map((r) => (
              <button
                key={r.id}
                draggable={canCreate("Recruitment", role) && s !== "Hired"}
                onDragStart={(e) => e.dataTransfer.setData("text/plain", r.id)}
                onClick={() =>
                  modal({
                    title: "Candidate profile",
                    content: <Details k="Recruitment" rid={r.id} />,
                  })
                }
              >
                <Avatar name={r.name} />
                <b>{r.name}</b>
                <small>{display(db, "Recruitment", r, "job")}</small>
              </button>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}
function Calendar({ k, week }: { k: string; week: boolean }) {
  const { db, role, me, modal } = useApp(),
    [anchor, set] = useState(today()),
    first = new Date(anchor + "T12:00");
  if (week) first.setDate(first.getDate() - ((first.getDay() + 6) % 7));
  else first.setDate(1);
  const len = week
    ? 7
    : new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return (
    <Panel
      title={week ? "Weekly calendar" : "Monthly calendar"}
      side={
        <input
          aria-label="Calendar date"
          type="date"
          value={anchor}
          onChange={(e) => e.target.value && set(e.target.value)}
        />
      }
    >
      {k === "Leave" && (
        <div className="tool-row">
          <ExportLauncher
            initial={{
              start: anchor.slice(0, 7) + "-01",
              end: monthEnd(anchor.slice(0, 7)),
            }}
          />
        </div>
      )}
      <div className="calendar">
        {Array.from({ length: len }, (_, i) => {
          const d = new Date(first);
          d.setDate(d.getDate() + i);
          const day = today(d),
            records = personRows(db, k, role, me).filter(
              (r) =>
                r.date <= day &&
                (k === "Leave" ? r.end : r.date) >= day &&
                !["Rejected", "Cancelled"].includes(r.status),
            );
          return (
            <div key={day}>
              <b>
                {d.toLocaleDateString("en-US", {
                  weekday: "short",
                  day: "numeric",
                })}
              </b>
              {records.map((r) => (
                <button
                  key={r.id}
                  onClick={() =>
                    modal({
                      title: schema[k].title,
                      content: <Details k={k} rid={r.id} />,
                    })
                  }
                >
                  {personName(db, r.person)} · {r.type || r.hours + "h"}
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
function Reports() {
  const { db } = useApp(),
    [kind, set] = useState("Employees"),
    [from, F] = useState(""),
    [to, T] = useState(today());
  const key =
    kind === "Attrition" ? "Exit" : kind === "Departments" ? "Employees" : kind;
  const records = db[key].filter(
      (r) =>
        (kind !== "Attrition" || r.status === "Completed") &&
        (!from || (r.month ? r.month + "-01" : r.date) >= from) &&
        (!to || (r.month ? r.month + "-01" : r.date) <= to),
    ),
    cols =
      kind === "Departments"
        ? ["Department", "Employees"]
        : schema[key].cols.map((c) => label(key, c)),
    rows =
      kind === "Departments"
        ? db.Departments.map((d) => [
            d.name,
            String(records.filter((e) => e.dept === d.name).length),
          ])
        : records.map((r) =>
            schema[key].cols.map((c) => display(db, key, r, c)),
          );
  return (
    <Panel title="Report builder">
      <div className="report-controls">
        <label>
          Report
          <select value={kind} onChange={(e) => set(e.target.value)}>
            {[
              "Employees",
              "Attendance",
              "Leave",
              "Payroll",
              "Departments",
              "Attrition",
              "Performance",
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          From
          <input
            type="date"
            max={to}
            value={from}
            onChange={(e) => F(e.target.value)}
          />
        </label>
        <label>
          Through
          <input
            type="date"
            min={from}
            value={to}
            onChange={(e) => T(e.target.value)}
          />
        </label>
        <ExportLauncher
          initial={{
            start: from || (to || today()).slice(0, 4) + "-01-01",
            end: to || (from || today()).slice(0, 4) + "-12-31",
          }}
        />
        <button
          className="primary"
          onClick={() => saveCSV(kind, [cols, ...rows])}
        >
          <Download size={16} />
          Export CSV
        </button>
      </div>
      <p>{rows.length} matching rows · Previewing the first 30</p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 30).map((r, i) => (
              <tr key={i}>
                {r.map((v, j) => (
                  <td key={j}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <Empty />}
      </div>
    </Panel>
  );
}
const tabs: Record<string, string[]> = {
  Employees: [
    "Directory",
    "Organization hierarchy",
    "Departments",
    "Designations",
  ],
  Attendance: ["Daily", "Monthly", "Corrections"],
  Leave: ["Requests", "Calendar"],
  Recruitment: ["Pipeline", "Jobs", "Candidates"],
  Timesheets: ["Entries", "Weekly calendar", "Weekly timesheet"],
  Shifts: ["Allocations", "Weekly calendar"],
  Training: ["Enrollments", "Courses"],
  Performance: ["Goals", "Performance report"],
  Administration: [
    "Company",
    "Branches",
    "Departments",
    "Designations",
    "Holidays",
    "Policies",
    "Permissions",
    "Workflows",
    "Audit",
  ],
};
const descriptions: Record<string, string> = {
  Employees: "Explore your directory and reporting structure.",
  Attendance: "Track working hours and review attendance corrections.",
  Leave: "Manage leave balances, requests and upcoming absences.",
  Payroll: "Process monthly salaries and review employee payslips.",
  Recruitment:
    "Manage openings and move candidates through the hiring pipeline.",
  Onboarding: "Prepare new hires for their first day.",
  Performance: "Track goals, assessments and appraisals.",
  Timesheets: "Record project time and approve submitted hours.",
  Shifts: "Coordinate shift coverage and overtime.",
  Expenses: "Review claims and track reimbursements.",
  Assets: "Manage equipment and employee allocations.",
  Training: "Explore courses and track learning progress.",
  "Help desk": "Manage employee support requests.",
  Exit: "Coordinate clearances, settlements and employee exits.",
  Reports: "Explore workforce data and export reports.",
  Administration: "Configure your organization and review workspace activity.",
};
export default function Module({ k }: { k: string }) {
  const edit = useEditor();
  const { db, role, me, modal } = useApp(),
    [tab, set] = useState(tabs[k]?.[0] || ""),
    [day, D] = useState(today()),
    [month, M] = useState(today().slice(0, 7)),
    [focus, P] = useState(me),
    loc = useLocation(),
    nav = useNavigate();
  useEffect(() => {
    const rid = new URLSearchParams(loc.search).get("record");
    if (k === "Employees" && rid) {
      nav("/employees/" + encodeURIComponent(rid), { replace: true });
      return;
    }
    if (rid && db[k]?.some((r) => r.id === rid)) {
      modal({ title: schema[k].title, content: <Details k={k} rid={rid} /> });
      nav(path(k), { replace: true });
    }
  }, [loc.search]);
  let body: React.ReactNode;
  if (k === "Reports")
    body = (
      <>
        <div className="tool-row">
          <button className="primary" onClick={() => nav("/reports/leave")}>
            Leave analytics
          </button>
        </div>
        <Reports />
      </>
    );
  else if (k === "Employees" && tab === "Directory") body = <Directory />;
  else if (k === "Timesheets" && tab === "Weekly timesheet")
    body = <WeeklyTime />;
  else if (tab === "Performance report") {
    const goals = personRows(db, k, role, me);
    body = (
      <Panel
        title="Performance report"
        side={
          <button
            className="secondary"
            onClick={() =>
              saveCSV("performance-report", [
                ["Employee", "Goal", "KPI", "Rating", "Increment %", "Status"],
                ...goals.map((r) => [
                  personName(db, r.person),
                  r.name,
                  r.kpi,
                  r.rating || "",
                  r.increment || "",
                  r.status,
                ]),
              ])
            }
          >
            <Download size={15} />
            Export CSV
          </button>
        }
      >
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Employee",
                  "Goal",
                  "KPI",
                  "Rating",
                  "Increment",
                  "Status",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {goals.map((r) => (
                <tr key={r.id}>
                  <td>{personName(db, r.person)}</td>
                  <td>{r.name}</td>
                  <td>{r.kpi}</td>
                  <td>{r.rating || "Pending"}</td>
                  <td>{r.increment ? r.increment + "%" : "—"}</td>
                  <td>
                    <Badge s={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    );
  } else if (k === "Recruitment" && tab === "Pipeline") body = <Pipeline />;
  else if (tab.includes("alendar"))
    body = <Calendar k={k} week={tab.includes("Weekly")} />;
  else if (tab === "Organization hierarchy") {
    const tree = (e: Row, seen: string[]): React.ReactNode => (
      <li key={e.id}>
        <Avatar name={e.name} />
        <span>
          <b>{e.name}</b>
          <small>{e.title}</small>
        </span>
        <ul>
          {db.Employees.filter(
            (x) => x.manager === e.id && !seen.includes(x.id),
          ).map((x) => tree(x, [...seen, e.id]))}
        </ul>
      </li>
    );
    body = (
      <Panel title="Reporting structure">
        <ul className="tree">
          {db.Employees.filter(
            (e) => !db.Employees.some((m) => m.id === e.manager),
          ).map((e) => tree(e, []))}
        </ul>
      </Panel>
    );
  } else if (tab === "Audit")
    body = (
      <Panel title="Audit history">
        {db.Audit.map((r) => (
          <div className="line" key={r.id}>
            <span>
              <b>{r.name}</b>
              <small>
                {r.role} · {new Date(r.time).toLocaleString()}
              </small>
            </span>
          </div>
        ))}
      </Panel>
    );
  else if (k === "Attendance" && tab !== "Corrections") {
    const staff =
      role === "Employee"
        ? db.Employees.filter((e) => e.id === me)
        : db.Employees.filter(
            (e) =>
              e.status === "Active" &&
              (role !== "Manager" || e.id === me || e.manager === me),
          );
    body = (
      <Panel
        title={tab + " attendance"}
        side={
          tab === "Daily" ? (
            <input
              aria-label="Attendance date"
              type="date"
              value={day}
              onChange={(e) => D(e.target.value)}
            />
          ) : (
            <input
              aria-label="Attendance month"
              type="month"
              value={month}
              onChange={(e) => M(e.target.value)}
            />
          )
        }
      >
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Work location</th>
                {(tab === "Daily"
                  ? ["Status", "Check-in", "Check-out", "Hours"]
                  : ["Present", "Late", "Half-day", "Absent", "On leave"]
                ).map((s) => (
                  <th key={s}>{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {staff.map((e) => {
                const r = db.Attendance.find(
                  (x) =>
                    x.person === e.id &&
                    x.date === day &&
                    !["Pending correction", "Rejected"].includes(x.status),
                );
                const states = Array.from(
                  { length: 31 },
                  (_, i) => month + "-" + String(i + 1).padStart(2, "0"),
                )
                  .filter(
                    (d) =>
                      d <= today() &&
                      d >= e.date &&
                      today(new Date(d + "T12:00")) === d,
                  )
                  .map((d) => attendanceStatus(db, e.id, d));
                return (
                  <tr key={e.id}>
                    <td>{e.name}</td>
                    <td>{e.location}</td>
                    {tab === "Daily" ? (
                      <>
                        <td>
                          <Badge s={attendanceStatus(db, e.id, day)} />
                        </td>
                        <td>{r?.start || "—"}</td>
                        <td>{r?.end || "—"}</td>
                        <td>{r?.hours || "—"}</td>
                      </>
                    ) : (
                      ["Present", "Late", "Half-day", "Absent", "On leave"].map(
                        (s) => (
                          <td key={s}>
                            {states.filter((x) => x === s).length}
                          </td>
                        ),
                      )
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    );
  } else {
    const key = schema[tab] ? tab : k;
    body = (
      <Table
        key={key + tab}
        k={key}
        rows={
          tab === "Corrections"
            ? personRows(db, k, role, me).filter((x) => x.note)
            : undefined
        }
      />
    );
  }
  return (
    <>
      <div className="page-title">
        <div>
          <h1>{k === "Exit" ? "Exit management" : k}</h1>
          <p>{descriptions[k]}</p>
        </div>
        {k === "Employees" && tab === "Directory" && canCreate(k, role) && (
          <button className="primary" onClick={() => edit(k)}>
            <Plus size={16} />
            Add employee
          </button>
        )}
      </div>
      {k === "Attendance" && <Clock />}
      {k === "Leave" && (
        <>
          <div className="tool-row">
            {role !== "Employee" && (
              <select
                aria-label="Employee leave balance"
                value={focus}
                onChange={(e) => P(e.target.value)}
              >
                {db.Employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="balance-grid">
            {policies.map((s) => (
              <div className="metric" key={s}>
                <span>{s} leave</span>
                <strong>{s === "Unpaid" ? "∞" : balance(db, focus, s)}</strong>
                <small>
                  {s === "Unpaid" ? "Unpaid days" : "Days available"}
                </small>
              </div>
            ))}
          </div>
        </>
      )}
      {tabs[k] && <Tabs items={tabs[k]} value={tab} onChange={set} />} {body}
    </>
  );
}
