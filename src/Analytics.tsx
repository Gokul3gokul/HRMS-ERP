import { ChartExplorer } from "./ChartExplorer";
import { LeaveExport } from "./LeaveExport";
import { readFilters, params, FiltersPanel } from "./ReportFilters";
import "./chart.css";
import { useState, useMemo } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import {
  BarChart,
  Bar,
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from "recharts";
import { DB, locations, policies, today, Row } from "./catalog";
import { useApp, Panel, Tabs, Empty, saveCSV } from "./ui";
import {
  defaults,
  cohort,
  facts,
  Filters,
  months,
  monthEnd,
  addDays,
  ledger,
  businessDay,
} from "./workforce";
const colors = [
  "#ee791e",
  "#698b83",
  "#869cad",
  "#b99071",
  "#9b9a77",
  "#c2aaaa",
  "#8291a4",
  "#9baeb2",
];
const reportTabs = [
  "Overview",
  "Department-wise",
  "Employee-wise",
  "Monthly Report",
  "Yearly Report",
  "Leave Balance",
  "Leave Type Report",
];
type Item = { name: string; value: number; key?: string };
function Graph({
  title,
  items,
  kind = "bar",
  click,
}: {
  title: string;
  items: Item[];
  kind?: string;
  click?: (r: Item) => void;
}) {
  const go = (r: Item) => click?.(r);
  return (
    <Panel title={title}>
      {!items.some((x) => x.value) ? (
        <Empty text="No activity for these filters." />
      ) : (
        <>
          <ResponsiveContainer width="100%" height={195}>
            {kind === "pie" ? (
              <PieChart>
                <Pie
                  data={items}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={42}
                  outerRadius={72}
                  onClick={(_, i) => go(items[i])}
                >
                  {items.map((r, i) => (
                    <Cell key={r.name} fill={colors[i % 8]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            ) : kind === "line" ? (
              <LineChart data={items}>
                <CartesianGrid strokeDasharray="3 4" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis width={32} />
                <Tooltip />
                <Line
                  dataKey="value"
                  name={title === "Employee growth" ? "Employees" : "Present"}
                  stroke={colors[0]}
                  dot={false}
                />
              </LineChart>
            ) : (
              <BarChart data={items}>
                <CartesianGrid vertical={false} strokeDasharray="3 4" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis width={32} />
                <Tooltip />
                <Bar
                  dataKey="value"
                  name="Leave days"
                  fill={colors[0]}
                  radius={[4, 4, 0, 0]}
                  onClick={(_, i) => go(items[i])}
                />
              </BarChart>
            )}
          </ResponsiveContainer>
          {kind === "pie" && (
            <div className="legend flex-wrap">
              {items.map((r, i) => (
                <button key={r.name} onClick={() => go(r)}>
                  <i style={{ background: colors[i % 8] }} /> {r.name} ·{" "}
                  {r.value}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </Panel>
  );
}
function sum<T extends { amount: number }>(rows: T[]) {
  return rows.reduce((a, b) => a + b.amount, 0);
}
type CellValue = number | string;
export function Analytics({ report = false }: { report?: boolean }) {
  const { db, role, me } = useApp(),
    [q, Q] = useSearchParams(),
    nav = useNavigate(),
    f = readFilters(q),
    tab = q.get("tab") || "Overview",
    [search, S] = useState(""),
    [sort, O] = useState({ key: 0, asc: true }),
    [page, P] = useState(1),
    [axis, A] = useState("Employee");
  if (role === "Employee") f.employee = me;
  const data = useMemo(() => facts(db, f), [db, q.toString(), role]),
    { staff, entries, requests } = data,
    active = staff.filter((e) => e.status === "Active"),
    ids = new Set(active.map((e) => e.id)),
    end = f.end > today() ? today() : f.end,
    asof = end < f.start ? f.start : end,
    lookup = new Map(staff.map((e) => [e.id, e])),
    year = f.start.slice(0, 4),
    annual = useMemo(
      () => ledger(db, year + "-01-01", year + "-12-31"),
      [db, year],
    );
  const dayMap = new Map<string, Set<string>>();
  for (const r of db.Attendance)
    if (
      ids.has(r.person) &&
      r.date >= f.start &&
      r.date <= end &&
      !["Rejected", "Pending correction", "Absent"].includes(r.status)
    ) {
      if (!dayMap.has(r.date)) dayMap.set(r.date, new Set());
      dayMap.get(r.date)!.add(r.person);
    }
  const charged = new Map<string, number>();
  const onleave = new Map<string, Set<string>>();
  const attendanceLeave = useMemo(
    () => ledger(db, f.start, end),
    [db, f.start, end],
  );
  for (const r of attendanceLeave) {
    const k = r.date + "|" + r.person;
    const value = (charged.get(k) || 0) + r.amount;
    charged.set(k, value);
    if (value >= 1) {
      if (!onleave.has(r.date)) onleave.set(r.date, new Set());
      onleave.get(r.date)!.add(r.person);
    }
  }
  const present = (day: string) =>
    [...(dayMap.get(day) || [])].filter((id) => !onleave.get(day)?.has(id));
  const daily = present(asof),
    away = new Set(
      attendanceLeave
        .filter((r) => r.date === asof && ids.has(r.person))
        .map((r) => r.person),
    ),
    activeAsOf = active.filter((e) => e.date <= asof),
    absent = activeAsOf.filter(
      (e) => !daily.includes(e.id) && !away.has(e.id),
    ).length,
    agg = (key: "type" | "person" | "dept", name: string) =>
      sum(
        entries.filter(
          (r) =>
            (key === "dept" ? lookup.get(r.person)?.dept : r[key]) === name,
        ),
      ),
    depNames = db.Departments.map((d) => d.name).filter(
      (d) => !f.departments.length || f.departments.includes(d),
    ),
    byDept = depNames.map((name) => ({ name, value: agg("dept", name) })),
    byType = policies.map((name) => ({ name, value: agg("type", name) })),
    byEmp = staff
      .map((e) => ({ key: e.id, name: e.name, value: agg("person", e.id) }))
      .sort((a, b) => b.value - a.value),
    monthly = months.map((m, i) => ({
      name: m.slice(0, 3),
      value: sum(entries.filter((r) => +r.date.slice(5, 7) === i + 1)),
    })),
    trend: Item[] = [];
  for (let d = f.start; d <= end; d = addDays(d, 1))
    trend.push({ name: d.slice(5), value: present(d).length });
  const set = (next: Filters, t = tab) => {
    const p = params(next);
    p.set("tab", t);
    Q(p, { replace: true });
    P(1);
    S("");
    O({ key: 0, asc: true });
  };
  const drill = (next: Partial<Filters>, t: string) => {
    if (next.employee) next = { ...next, employees: [] };
    const p = params({ ...f, ...next });
    p.set("tab", t);
    if (report) set({ ...f, ...next }, t);
    else nav("/reports/leave?" + p);
  };
  const allocated = db.Policies.filter((r) => r.name !== "Unpaid").reduce(
      (n, r) => n + Number(r.days),
      0,
    ),
    remaining = (id: string) =>
      allocated -
      sum(annual.filter((r) => r.person === id && r.type !== "Unpaid"));
  const tables: CellValue[][] = [];
  let headers: string[] = [],
    groups: string[] = [],
    detail: (i: number) => void = () => {};
  if (tab === "Department-wise") {
    headers = [
      "Department",
      "Employees",
      ...policies,
      "Approved days",
      "Pending requests",
      "Rejected requests",
    ];
    depNames.forEach((name) => {
      const rs = entries.filter((r) => lookup.get(r.person)?.dept === name),
        req = requests.filter((r) => lookup.get(r.person)?.dept === name);
      tables.push([
        name,
        staff.filter((e) => e.dept === name).length,
        ...policies.map((t) => sum(rs.filter((r) => r.type === t))),
        sum(rs),
        req.filter((r) => r.status === "Pending").length,
        req.filter((r) => r.status === "Rejected").length,
      ]);
      groups.push(name);
    });
    detail = (i) => drill({ departments: [groups[i]] }, "Employee-wise");
  } else if (tab === "Employee-wise" || tab === "Leave Balance") {
    headers =
      tab === "Employee-wise"
        ? [
            "Employee ID",
            "Employee",
            "Department",
            "Designation",
            "Work location",
            ...policies,
            "Total leave days",
            "Available balance",
          ]
        : [
            "Employee",
            "Department",
            "Annual allocation",
            "Paid days used in year",
            "Available balance",
          ];
    for (const e of staff) {
      const rs = entries.filter((r) => r.person === e.id);
      tables.push(
        tab === "Employee-wise"
          ? [
              e.id,
              e.name,
              e.dept,
              e.title,
              e.location,
              ...policies.map((t) => sum(rs.filter((r) => r.type === t))),
              sum(rs),
              remaining(e.id),
            ]
          : [
              e.name,
              e.dept,
              allocated,
              allocated - remaining(e.id),
              remaining(e.id),
            ],
      );
      groups.push(e.id);
    }
    detail = (i) => nav("/employees/" + groups[i] + "?section=Leave");
  } else if (tab === "Yearly Report") {
    headers = [axis, ...months, "Yearly total"];
    const keys = axis === "Employee" ? staff.map((e) => e.id) : depNames;
    for (let y = +year; y <= +f.end.slice(0, 4); y++)
      for (const k of keys) {
        const rs = entries.filter(
          (r) =>
            r.date.startsWith(String(y)) &&
            (axis === "Employee" ? r.person : lookup.get(r.person)?.dept) === k,
        );
        tables.push([
          (axis === "Employee" ? lookup.get(k)!.name : k) +
            (year === f.end.slice(0, 4) ? "" : " · " + y),
          ...months.map((_, i) =>
            sum(rs.filter((r) => +r.date.slice(5, 7) === i + 1)),
          ),
          sum(rs),
        ]);
        groups.push(y + "|" + k);
      }
    detail = (i) => {
      const [y, k] = groups[i].split("|");
      drill(
        {
          ...(axis === "Employee" ? { employee: k } : { departments: [k] }),
          start: f.start > y + "-01-01" ? f.start : y + "-01-01",
          end: f.end < y + "-12-31" ? f.end : y + "-12-31",
        },
        "Monthly Report",
      );
    };
  } else if (tab === "Monthly Report") {
    headers = [
      "Month",
      ...policies,
      "Approved days",
      "Pending requests",
      "Rejected requests",
    ];
    for (
      let m = f.start.slice(0, 7);
      m <= f.end.slice(0, 7);
      m = addDays(monthEnd(m), 1).slice(0, 7)
    ) {
      const rs = entries.filter((r) => r.date.startsWith(m)),
        req = requests.filter(
          (r) => r.date <= monthEnd(m) && r.end >= m + "-01",
        );
      tables.push([
        m,
        ...policies.map((t) => sum(rs.filter((r) => r.type === t))),
        sum(rs),
        ...["Pending", "Rejected"].map(
          (s) => req.filter((r) => r.status === s).length,
        ),
      ]);
      groups.push(m);
    }
    detail = (i) =>
      drill(
        { start: groups[i] + "-01", end: monthEnd(groups[i]) },
        "Employee-wise",
      );
  } else {
    headers = [
      "Leave type",
      "Approved days",
      "Approved requests",
      "Pending requests",
      "Rejected requests",
    ];
    for (const type of policies.filter((t) => !f.type || t === f.type)) {
      tables.push([
        type,
        agg("type", type),
        ...["Approved", "Pending", "Rejected"].map(
          (s) =>
            requests.filter((r) => r.type === type && r.status === s).length,
        ),
      ]);
      groups.push(type);
    }
    detail = (i) => drill({ type: groups[i] }, "Employee-wise");
  }
  const rows = tables
      .map((v, i) => ({ v, i }))
      .filter(({ v }) =>
        v.join(" ").toLowerCase().includes(search.toLowerCase()),
      )
      .sort(
        (a, b) =>
          String(a.v[sort.key] ?? "").localeCompare(
            String(b.v[sort.key] ?? ""),
            undefined,
            { numeric: true },
          ) * (sort.asc ? 1 : -1),
      ),
    total = headers.map((_, i) =>
      i === 0
        ? "Total"
        : rows.length && typeof rows[0].v[i] === "number"
          ? rows.reduce((n, r) => n + Number(r.v[i]), 0)
          : "",
    ),
    exportRows = [headers, ...rows.map((r) => r.v), total],
    pages = Math.max(1, Math.ceil(rows.length / 10)),
    p = Math.min(page, pages);
  const metrics: [string, number][] = [
    ["Total employees", activeAsOf.length],
    ["Present today", daily.length],
    ["Absent today", absent],
    ["On leave today", away.size],
    [
      "Leave days this month",
      sum(
        annual.filter(
          (r) =>
            lookup.has(r.person) &&
            r.date.startsWith(asof.slice(0, 7)) &&
            (!f.type || f.type === r.type) &&
            (!f.status || f.status === "Approved"),
        ),
      ),
    ],
    [
      "Leave days this year",
      sum(
        annual.filter(
          (r) =>
            lookup.has(r.person) &&
            (!f.type || f.type === r.type) &&
            (!f.status || f.status === "Approved"),
        ),
      ),
    ],
    [
      "Pending leave approvals",
      db.Leave.filter(
        (r) =>
          r.status === "Pending" &&
          ids.has(r.person) &&
          r.date <= f.end &&
          r.end >= f.start &&
          (!f.type || r.type === f.type),
      ).length,
    ],
    [
      "Work from home today",
      daily.filter((id) => lookup.get(id)?.location === "Work from home")
        .length,
    ],
  ];
  return (
    <section className={report ? "analytics report-print" : "analytics"}>
      {report && (
        <div className="page-title">
          <div>
            <h1>Leave analytics</h1>
            <p>Approved working days, balances and request history.</p>
          </div>
        </div>
      )}
      <FiltersPanel db={db} f={f} set={set} />
      <LeaveExport
        f={f}
        candidates={
          report && search.trim()
            ? requests.filter((r) =>
                rows.some(({ i }) => {
                  const group = groups[i],
                    employee = lookup.get(r.person);
                  if (tab === "Department-wise")
                    return employee?.dept === group;
                  if (tab === "Employee-wise" || tab === "Leave Balance")
                    return r.person === group;
                  if (tab === "Monthly Report")
                    return r.date <= monthEnd(group) && r.end >= group + "-01";
                  if (tab === "Yearly Report") {
                    const [y, k] = group.split("|");
                    return (
                      r.date <= y + "-12-31" &&
                      r.end >= y + "-01-01" &&
                      (axis === "Employee" ? r.person : employee?.dept) === k
                    );
                  }
                  return r.type === group;
                }),
              )
            : undefined
        }
      />
      {report && (
        <Tabs value={tab} items={reportTabs} onChange={(t) => set(f, t)} />
      )}
      <p className="period-caption">
        {f.start} – {f.end} · Attendance snapshot {asof}
      </p>
      {(!report || tab === "Overview") && (
        <>
          <div className="metric-grid">
            {metrics.map(([k, v]) => (
              <div className="metric" key={k}>
                <span>
                  {asof !== today() ? k.replace("today", "on " + asof) : k}
                </span>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          {!report ? (
            <ChartExplorer db={db} f={f} drill={drill} />
          ) : (
            <div className="dashboard-grid">
              <Graph
                title="Monthly leave trend"
                items={monthly}
                click={(r) => {
                  const m =
                    year +
                    "-" +
                    String(monthly.indexOf(r) + 1).padStart(2, "0");
                  drill(
                    { start: m + "-01", end: monthEnd(m) },
                    "Monthly Report",
                  );
                }}
              />
              <Graph
                title="Leave by department"
                items={byDept}
                click={(r) =>
                  drill({ departments: [r.name] }, "Department-wise")
                }
              />
              <Graph
                title="Employee leave utilization · top ten"
                items={byEmp.slice(0, 10)}
                click={(r) => drill({ employee: r.key }, "Employee-wise")}
              />
              <Graph
                title="Leave type distribution"
                kind="pie"
                items={byType}
                click={(r) => drill({ type: r.name }, "Leave Type Report")}
              />
              <Graph
                title="Work locations"
                kind="pie"
                items={locations.map((name) => ({
                  name,
                  value: staff.filter((e) => e.location === name).length,
                }))}
                click={(r) => drill({ location: r.name }, "Employee-wise")}
              />
              <Graph title="Daily attendance trend" kind="line" items={trend} />
              <Graph
                title="Employee growth"
                kind="line"
                items={months.flatMap((m, i) => {
                  const ym = year + "-" + String(i + 1).padStart(2, "0");
                  return ym >= f.start.slice(0, 7) && ym <= end.slice(0, 7)
                    ? [
                        {
                          name: m.slice(0, 3),
                          value: active.filter((e) => e.date <= monthEnd(ym))
                            .length,
                        },
                      ]
                    : [];
                })}
              />
            </div>
          )}
        </>
      )}
      {report && (
        <Panel title={tab === "Overview" ? "Request summary" : tab}>
          <div className="table-tools">
            <input
              aria-label="Search report"
              placeholder="Search report"
              value={search}
              onChange={(e) => {
                S(e.target.value);
                P(1);
              }}
            />
            {tab === "Yearly Report" && (
              <select
                aria-label="Matrix grouping"
                value={axis}
                onChange={(e) => A(e.target.value)}
              >
                <option>Employee</option>
                <option>Department</option>
              </select>
            )}
            <button
              className="secondary"
              onClick={() =>
                saveCSV(
                  "Leave " + tab,
                  exportRows.map((r) => r.map(String)),
                )
              }
            >
              CSV
            </button>

            <button className="secondary" onClick={() => window.print()}>
              Print / PDF
            </button>
          </div>

          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {headers.map((h, i) => (
                    <th key={h}>
                      <button
                        onClick={() =>
                          O({ key: i, asc: sort.key === i ? !sort.asc : true })
                        }
                      >
                        {h} {sort.key === i ? (sort.asc ? "↑" : "↓") : ""}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ v, i }, n) => (
                  <tr
                    key={i}
                    className={
                      n < (p - 1) * 10 || n >= p * 10 ? "print-only" : ""
                    }
                  >
                    {v.map((c, j) => (
                      <td key={j}>
                        {j === 0 ? (
                          <button className="link" onClick={() => detail(i)}>
                            {c}
                          </button>
                        ) : (
                          c
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  {total.map((c, i) => (
                    <td key={i}>{c}</td>
                  ))}
                </tr>
              </tfoot>
            </table>
            {(!rows.length || !staff.length) && <Empty />}
          </div>
          <div className="pager">
            <small>
              {rows.length} rows · Page {p} of {pages}
            </small>
            <button disabled={p === 1} onClick={() => P(p - 1)}>
              Previous
            </button>
            <button disabled={p === pages} onClick={() => P(p + 1)}>
              Next
            </button>
          </div>
        </Panel>
      )}
    </section>
  );
}
