import { useState, useRef, useEffect, useMemo } from "react";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from "recharts";
import { Maximize2, Minimize2 } from "lucide-react";
import { DB, policies, today } from "./catalog";
import {
  Filters,
  cohort,
  ledger,
  leaveUnits,
  addDays,
  months,
  monthEnd,
} from "./workforce";
import { Empty } from "./ui";
const reports = [
  "Monthly Leave Trend",
  "Yearly Leave Trend",
  "Department-wise Leaves",
  "Employee-wise Leaves",
  "Leave Type Distribution",
  "Work Location Distribution",
  "Daily Attendance Trend",
  "Monthly Attendance Trend",
  "Employee Leave Balance",
] as const;
const kinds = [
  "Bar Chart",
  "Horizontal Bar Chart",
  "Line Chart",
  "Area Chart",
  "Pie Chart",
  "Donut Chart",
  "Stacked Bar Chart",
  "Data Table",
] as const;
type Report = (typeof reports)[number];
type Kind = (typeof kinds)[number];
type Bucket = {
  name: string;
  value: number;
  parts: Record<string, number>;
  filter: Partial<Filters>;
  tab: string;
};
const palette = [
  "#e77729",
  "#698879",
  "#788ea7",
  "#bc9474",
  "#9b9168",
  "#aa8383",
  "#536b75",
  "#91a4a5",
];
export function chartModel(db: DB, f: Filters, report: Report) {
  const year = f.start.slice(0, 4),
    start = report === "Yearly Leave Trend" ? year + "-01-01" : f.start,
    end = report === "Yearly Leave Trend" ? year + "-12-31" : f.end,
    staff = cohort(db, f),
    people = new Map(staff.map((e) => [e.id, e])),
    buckets = new Map<string, Bucket>(),
    keys = new Set<string>();
  function bucket(
    id: string,
    name: string,
    filter: Partial<Filters>,
    tab = "Employee-wise",
  ) {
    if (!buckets.has(id))
      buckets.set(id, { name, value: 0, parts: {}, filter, tab });
    return buckets.get(id)!;
  }
  function add(b: Bucket, key: string, n: number) {
    keys.add(key);
    b.value += n;
    b.parts[key] = (b.parts[key] || 0) + n;
  }
  const monthBucket = (ym: string) =>
    bucket(
      ym,
      months[+ym.slice(5) - 1].slice(0, 3) +
        (start.slice(0, 4) !== end.slice(0, 4) ? " " + ym.slice(0, 4) : ""),
      {
        start: ym + "-01" > start ? ym + "-01" : start,
        end: monthEnd(ym) < end ? monthEnd(ym) : end,
      },
      "Monthly Report",
    );
  if (report === "Work Location Distribution") {
    for (const e of staff.filter((x) => x.status === "Active" && x.date <= end))
      add(bucket(e.location, e.location, { location: e.location }), e.dept, 1);
    return {
      items: [...buckets.values()],
      series: [...keys],
      unit: "Employees",
    };
  }
  if (report === "Employee Leave Balance") {
    const used = ledger(db, year + "-01-01", end);
    for (const e of staff) {
      const b = bucket(
        e.id,
        e.name,
        { employee: e.id, employees: [] },
        "Leave Balance",
      );
      for (const p of db.Policies.filter(
        (p) => p.name !== "Unpaid" && (!f.type || p.name === f.type),
      ))
        add(
          b,
          p.name,
          Number(p.days) -
            used
              .filter((r) => r.person === e.id && r.type === p.name)
              .reduce((n, u) => n + u.amount, 0),
        );
    }
    return {
      items: [...buckets.values()],
      series: [...keys],
      unit: "Available days",
    };
  }
  const attendance =
    report === "Daily Attendance Trend" ||
    report === "Monthly Attendance Trend";
  if (attendance) {
    const until = end > today() ? today() : end;
    const seen = new Set<string>(),
      full = new Map<string, number>();
    for (const u of ledger(db, start, until)) {
      const k = u.person + "|" + u.date;
      full.set(k, (full.get(k) || 0) + u.amount);
    }
    for (let d = start; d <= until; d = addDays(d, 1)) {
      if (report === "Monthly Attendance Trend") monthBucket(d.slice(0, 7));
      else bucket(d, d, { start: d, end: d });
    }
    for (const r of db.Attendance) {
      const k = r.person + "|" + r.date;
      if (
        !people.has(r.person) ||
        !["Present", "Clocked in", "Late", "Half-day"].includes(r.status) ||
        r.date < start ||
        r.date > until ||
        seen.has(k) ||
        (full.get(k) || 0) >= 1
      )
        continue;
      seen.add(k);
      add(
        buckets.get(
          report === "Monthly Attendance Trend" ? r.date.slice(0, 7) : r.date,
        )!,
        r.status === "Clocked in" ? "Present" : r.status,
        1,
      );
    }
    return {
      items: [...buckets.values()],
      series: [...keys],
      unit:
        report === "Monthly Attendance Trend"
          ? "Employee-days present"
          : "Employees present",
    };
  }
  if (report === "Monthly Leave Trend" || report === "Yearly Leave Trend")
    for (
      let ym = start.slice(0, 7);
      ym <= end.slice(0, 7);
      ym = addDays(monthEnd(ym), 1).slice(0, 7)
    )
      monthBucket(ym);
  if (report === "Department-wise Leaves")
    staff.forEach((e) =>
      bucket(e.dept, e.dept, { departments: [e.dept] }, "Department-wise"),
    );
  if (report === "Employee-wise Leaves")
    staff.forEach((e) =>
      bucket(e.id, e.name, { employee: e.id, employees: [] }),
    );
  if (report === "Leave Type Distribution")
    policies
      .filter((t) => !f.type || t === f.type)
      .forEach((t) => bucket(t, t, { type: t }, "Leave Type Report"));
  const applications = db.Leave.filter(
      (r) =>
        people.has(r.person) &&
        (!f.type || r.type === f.type) &&
        (!f.status || f.status === r.status) &&
        r.end >= start &&
        r.date <= end,
    ),
    accepted = new Set(applications.map((r) => r.id));
  const entries = ledger(db, start, end)
    .filter((u) => accepted.has(u.id))
    .map((u) => ({ ...u, status: "Approved" }));
  for (const r of applications.filter((r) => r.status !== "Approved"))
    for (const u of leaveUnits(db, r, start, end))
      entries.push({
        ...u,
        person: r.person,
        type: r.type,
        id: r.id,
        status: r.status,
      });
  for (const u of entries) {
    const e = people.get(u.person)!;
    const key =
      report === "Department-wise Leaves"
        ? e.dept
        : report === "Employee-wise Leaves"
          ? e.id
          : report === "Leave Type Distribution"
            ? u.type
            : u.date.slice(0, 7);
    const b = buckets.get(key);
    if (b)
      add(
        b,
        report === "Leave Type Distribution" ? u.status : u.type,
        u.amount,
      );
  }
  return {
    items: [...buckets.values()],
    series: [...keys],
    unit:
      f.status === "Approved" ? "Approved leave days" : "Requested leave days",
  };
}
export function ChartExplorer({
  db,
  f,
  drill,
}: {
  db: DB;
  f: Filters;
  drill: (v: Partial<Filters>, tab: string) => void;
}) {
  const [report, R] = useState<Report>("Monthly Leave Trend"),
    [kind, K] = useState<Kind>("Bar Chart"),
    [full, F] = useState(false),
    ref = useRef<HTMLElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const handler = () => F(document.fullscreenElement === ref.current);
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);
  useEffect(() => {
    if (!full) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        F(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [full]);
  async function toggle() {
    if (full) {
      if (document.fullscreenElement) await document.exitFullscreen();
      F(false);
      trigger.current?.focus();
    } else {
      try {
        await ref.current!.requestFullscreen();
      } catch {
        F(true);
      }
    }
  }
  const { items, series, unit } = useMemo(
      () => chartModel(db, f, report),
      [db, JSON.stringify(f), report],
    ),
    drillable = !report.includes("Attendance"),
    select = (r: Bucket) => {
      if (drillable) drill(r.filter, r.tab);
    },
    horiz = kind === "Horizontal Bar Chart",
    stacked = kind === "Stacked Bar Chart",
    donut = kind === "Donut Chart",
    round = donut || kind === "Pie Chart",
    data = items.map((r) => ({
      ...r,
      ...Object.fromEntries(series.map((s, i) => ["s" + i, r.parts[s] || 0])),
    }));
  const axes = (
    <>
      <CartesianGrid stroke="var(--line)" strokeDasharray="3 4" />
      <XAxis
        type={horiz ? "number" : "category"}
        dataKey={horiz ? undefined : "name"}
        tick={{ fontSize: 11 }}
        minTickGap={18}
      />
      <YAxis
        type={horiz ? "category" : "number"}
        dataKey={horiz ? "name" : undefined}
        width={horiz ? 106 : 40}
        tick={{ fontSize: 11 }}
      />
      <Tooltip />
    </>
  );
  return (
    <section
      className={"panel chart-explorer" + (full ? " chart-full" : "")}
      ref={ref}
    >
      <div className="panel-head">
        <h2>Workforce report</h2>
        <button className="secondary" ref={trigger} onClick={toggle}>
          {full ? <Minimize2 size={15} /> : <Maximize2 size={15} />}{" "}
          {full ? "Exit fullscreen" : "Fullscreen chart"}
        </button>
      </div>
      <div className="chart-selectors">
        <label>
          Report type
          <select
            aria-label="Report type"
            value={report}
            onChange={(e) => R(e.target.value as Report)}
          >
            {reports.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Chart type
          <select
            aria-label="Chart type"
            value={kind}
            onChange={(e) => K(e.target.value as Kind)}
          >
            {kinds.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      <h3>{report}</h3>
      <p>
        {unit} ·{" "}
        {report === "Yearly Leave Trend"
          ? f.start.slice(0, 4)
          : f.start + " – " + f.end}
      </p>
      {kind === "Data Table" ? (
        <div className="scroll chart-table">
          <table>
            <thead>
              <tr>
                <th>Category</th>
                {series.map((s) => (
                  <th key={s}>{s}</th>
                ))}
                <th>{unit}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r, i) => (
                <tr key={i}>
                  <td>
                    {drillable ? (
                      <button className="link" onClick={() => select(r)}>
                        {r.name}
                      </button>
                    ) : (
                      r.name
                    )}
                  </td>
                  {series.map((s) => (
                    <td key={s}>{r.parts[s] || 0}</td>
                  ))}
                  <td>{r.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!items.length && <Empty />}
        </div>
      ) : !items.length || (round && !items.some((r) => r.value > 0)) ? (
        <Empty text="No matching values for this chart." />
      ) : (
        <div className="chart-canvas">
          <ResponsiveContainer width="100%" height="100%">
            {round ? (
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={donut ? "44%" : 0}
                  outerRadius="76%"
                  onClick={(r) => select(r.payload)}
                >
                  {data.map((_, i) => (
                    <Cell key={i} fill={palette[i % palette.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend
                  verticalAlign="bottom"
                  wrapperStyle={{
                    fontSize: 12,
                    maxHeight: 60,
                    overflow: "auto",
                  }}
                />
              </PieChart>
            ) : kind === "Line Chart" ? (
              <LineChart
                data={data}
                onClick={(s) => {
                  if (s?.activeTooltipIndex != null)
                    select(items[s.activeTooltipIndex]);
                }}
              >
                {axes}
                <Line name={unit} dataKey="value" stroke={palette[0]} />
              </LineChart>
            ) : kind === "Area Chart" ? (
              <AreaChart
                data={data}
                onClick={(s) => {
                  if (s?.activeTooltipIndex != null)
                    select(items[s.activeTooltipIndex]);
                }}
              >
                {axes}
                <Area
                  name={unit}
                  dataKey="value"
                  stroke={palette[0]}
                  fill="#fce3d1"
                />
              </AreaChart>
            ) : (
              <BarChart data={data} layout={horiz ? "vertical" : "horizontal"}>
                {axes}
                {stacked && <Legend />}
                {(stacked ? series : [unit]).map((s, i) => (
                  <Bar
                    key={s}
                    name={s}
                    dataKey={stacked ? "s" + i : "value"}
                    stackId={stacked ? "total" : undefined}
                    fill={palette[i % palette.length]}
                    maxBarSize={42}
                    onClick={(_, i) => select(items[i])}
                  />
                ))}
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
