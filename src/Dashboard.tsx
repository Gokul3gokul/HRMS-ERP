import { Analytics } from "./Analytics";
import { useNavigate } from "react-router-dom";
import {
  UsersRound,
  UserCheck,
  UserMinus,
  CalendarDays,
  Clock3,
  ChevronRight,
  Plus,
  Sun,
  CalendarCheck2,
  BriefcaseBusiness,
  PartyPopper,
} from "lucide-react";
import { fmt, today, offset, path, visibleMenus, money } from "./catalog";
import { useEditor } from "./records";
import { useApp, Panel, Avatar, Empty } from "./ui";
import { attendanceStatus, actions, personName, balance } from "./engine";
export default function Dashboard() {
  const { db, role, me } = useApp(),
    nav = useNavigate(),
    employee = db.Employees.find((e) => e.id === me)!,
    allowed = visibleMenus(db, role),
    staff = db.Employees.filter((e) => e.status === "Active"),
    day = today();
  const pending = [
    "Leave",
    "Expenses",
    "Timesheets",
    "Attendance",
    "Exit",
    "Payroll",
  ].flatMap((k) =>
    db[k]
      .filter(
        (r) =>
          allowed.includes(k) &&
          actions(db, k, r, role, me).includes("Approve"),
      )
      .map((r) => ({ k, r })),
  );
  const edit = useEditor();
  const quick = (
    role === "Recruiter"
      ? [
          ["Recruitment", "Add candidate"],
          ["Jobs", "Create job opening"],
        ]
      : role === "Finance Admin"
        ? [
            ["Payroll", "Process payroll"],
            ["Expenses", "Review claims"],
          ]
        : role === "Employee"
          ? [
              ["Leave", "Apply for leave"],
              ["Expenses", "Submit expense"],
              ["Timesheets", "Log project time"],
            ]
          : role === "Manager"
            ? [
                ["Shifts", "Allocate shift"],
                ["Performance", "Set employee goal"],
                ["Timesheets", "Review timesheets"],
              ]
            : role === "CEO / Management"
              ? [
                  ["Reports", "View reports"],
                  ["Payroll", "View payroll"],
                ]
              : [
                  ["Employees", "Add employee"],
                  ["Leave", "Request leave"],
                  ["Payroll", "Process payroll"],
                ]
  ).filter(([k]) => allowed.includes(k === "Jobs" ? "Recruitment" : k));
  return (
    <>
      <div className="page-title">
        <div>
          <h1>{role === "Employee" ? "My dashboard" : "Workspace overview"}</h1>
          <p>Your people operations at a glance.</p>
        </div>
        <span className="date-chip">
          <CalendarDays size={15} />
          {new Date().toLocaleDateString("en-US", {
            weekday: "short",
            month: "short",
            day: "numeric",
            year: "numeric",
          })}
        </span>
      </div>
      <section className="hero">
        <div className="hero-copy">
          <h2>Welcome back, {employee.name.split(" ")[0]}.</h2>
          <p>
            {pending.length
              ? "You have " + pending.length + " approvals waiting for review."
              : "Here’s what’s happening across your workspace today."}
          </p>
          <button
            className="primary"
            onClick={() =>
              nav(path(pending[0]?.k || quick[0]?.[0] || "Employees"))
            }
          >
            {pending.length
              ? "Review approvals"
              : "Open " + (quick[0]?.[0] || "employees").toLowerCase()}
            <ChevronRight size={15} />
          </button>
        </div>
      </section>
      <Analytics />
      <div className="dashboard-grid">
        <Panel
          title="Pending approvals"
          side={<span className="counter">{pending.length}</span>}
        >
          {pending.slice(0, 4).map(({ k, r }) => (
            <button
              className="line"
              key={k + r.id}
              onClick={() => nav(path(k) + "?record=" + r.id)}
            >
              <Avatar name={personName(db, r.person)} />
              <span>
                <b>{personName(db, r.person) || r.month}</b>
                <small>
                  {k} · {r.type || r.status}
                </small>
              </span>
              <ChevronRight size={15} />
            </button>
          ))}
          {!pending.length && <Empty text="Your approval queue is clear." />}
        </Panel>
        <Panel title="Quick actions">
          <div className="quick-grid">
            {quick.map(([k, title], i) => {
              const I = [UsersRound, CalendarCheck2, BriefcaseBusiness][i];
              return (
                <button
                  key={k}
                  onClick={() =>
                    /^(Review|View)/.test(title) ? nav(path(k)) : edit(k)
                  }
                >
                  <I size={18} />
                  {title}
                  <ChevronRight size={14} />
                </button>
              );
            })}
          </div>
        </Panel>
        <Panel title="Upcoming holidays">
          {db.Holidays.filter((x) => x.date >= day)
            .sort((a, b) => a.date.localeCompare(b.date))
            .slice(0, 3)
            .map((r) => (
              <div className="line" key={r.id}>
                <CalendarDays size={18} />
                <b>{r.name}</b>
                <small>{fmt(r.date)}</small>
              </div>
            ))}
        </Panel>
        <Panel title="Announcements">
          {db.Announcements.map((r) => (
            <div className="line" key={r.id}>
              <Clock3 size={18} />
              <span>
                <b>{r.name}</b>
                <small>{r.note}</small>
              </span>
            </div>
          ))}
        </Panel>
        <Panel title="Celebrations">
          {staff
            .flatMap((e) =>
              [
                ["Birthday", e.birthday],
                ["Work anniversary", e.date],
              ]
                .filter(
                  ([, date]) =>
                    date &&
                    Array.from({ length: 8 }, (_, i) =>
                      offset(i).slice(5),
                    ).includes(date.slice(5)),
                )
                .map(([event, date]) => (
                  <div key={e.id + event} className="line">
                    <PartyPopper size={16} />
                    <span>
                      <b>{e.name}</b>
                      <small>
                        {event} · {fmt(date)}
                      </small>
                    </span>
                  </div>
                )),
            )
            .slice(0, 4)}
        </Panel>
      </div>
    </>
  );
}
