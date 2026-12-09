import { useState } from "react";
import { DB, Row, locations, policies, today } from "./catalog";
import { useApp } from "./ui";
import { defaults, Filters, months, monthEnd, addDays } from "./workforce";
import { leaveStatuses } from "./leaveWorkbook";
function MultiSelect({
  label,
  options,
  value,
  set,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string[];
  set: (v: string[]) => void;
}) {
  const [search, S] = useState("");
  return (
    <details className="multi">
      <summary>
        {value.length ? value.length + " " + label : "All " + label}
      </summary>
      <div>
        <input
          aria-label={"Search " + label}
          placeholder={"Search " + label}
          value={search}
          onChange={(e) => S(e.target.value)}
        />
        <div className="buttons">
          <button onClick={() => set(options.map((o) => o.value))}>
            Select all
          </button>
          <button onClick={() => set([])}>Clear all</button>
        </div>
        {options
          .filter((o) =>
            (o.label + " " + o.value)
              .toLowerCase()
              .includes(search.toLowerCase()),
          )
          .map((o) => (
            <label key={o.value}>
              <input
                type="checkbox"
                checked={value.includes(o.value)}
                onChange={(e) =>
                  set(
                    e.target.checked
                      ? [...value, o.value]
                      : value.filter((v) => v !== o.value),
                  )
                }
              />
              {o.label}
            </label>
          ))}
      </div>
    </details>
  );
}
export function DepartmentSelect({
  db,
  value,
  set,
}: {
  db: DB;
  value: string[];
  set: (v: string[]) => void;
}) {
  return (
    <MultiSelect
      label="departments"
      options={db.Departments.map((r) => ({ value: r.name, label: r.name }))}
      value={value}
      set={set}
    />
  );
}
export function params(f: Filters) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) {
    if (Array.isArray(v)) v.forEach((x) => q.append(k, x));
    else if (v || k === "status") q.set(k, v);
  }
  return q;
}
export function readFilters(q: URLSearchParams): Filters {
  const f = {
    ...defaults(),
    status: "Approved",
    employees: q.getAll("employees"),
  };
  for (const k of [
    "start",
    "end",
    "employee",
    "location",
    "type",
    "status",
  ] as const)
    if (q.has(k)) f[k] = q.get(k)!;
  f.departments = q.getAll("departments");
  return f;
}
export function FiltersPanel({
  db,
  f,
  set,
  staff,
}: {
  db: DB;
  f: Filters;
  set: (f: Filters) => void;
  staff?: Row[];
}) {
  const { role, me } = useApp();
  const now = today(),
    year = f.start.slice(0, 4),
    [period, P] = useState(
      f.start.endsWith("-01-01") && f.end.endsWith("-12-31")
        ? "This year"
        : "Custom date range",
    );
  const patch = (v: Partial<Filters>) => set({ ...f, ...v });
  const range = (s: string) => {
    P(s);
    let start = now,
      end = now;
    const y = now.slice(0, 4),
      m = now.slice(0, 7);
    if (s === "Custom date range") return;
    if (s === "This week") {
      start = addDays(now, -((new Date(now + "T12:00Z").getUTCDay() + 6) % 7));
      end = addDays(start, 6);
    }
    if (s === "This month") {
      start = m + "-01";
      end = monthEnd(m);
    }
    if (s === "Last month") {
      end = addDays(m + "-01", -1);
      start = end.slice(0, 7) + "-01";
    }
    if (s === "This year") {
      start = y + "-01-01";
      end = y + "-12-31";
    }
    patch({ start, end });
  };
  return (
    <div className="filter-panel">
      <div className="range-pills">
        {[
          "Today",
          "This week",
          "This month",
          "Last month",
          "This year",
          "Custom date range",
        ].map((s) => (
          <button
            className={period === s ? "chosen" : ""}
            key={s}
            onClick={() => range(s)}
          >
            {s}
          </button>
        ))}
        <button
          onClick={() => {
            P("This year");
            set({ ...defaults(), status: "Approved" });
          }}
        >
          Reset filters
        </button>
      </div>
      <div className="filter-fields">
        <label>
          Year
          <select
            aria-label="Year"
            value={year}
            onChange={(e) => {
              P("Custom date range");
              patch({
                start: e.target.value + "-01-01",
                end: e.target.value + "-12-31",
              });
            }}
          >
            {Array.from(
              new Set([
                year,
                ...[0, 1, 2, 3].map((i) => String(+now.slice(0, 4) - i)),
                ...db.Leave.map((r) => r.date.slice(0, 4)),
              ]),
            )
              .sort()
              .reverse()
              .map((y) => (
                <option key={y}>{y}</option>
              ))}
          </select>
        </label>
        <label>
          Month
          <select
            aria-label="Month"
            value={
              f.start.slice(0, 7) === f.end.slice(0, 7)
                ? f.start.slice(5, 7)
                : ""
            }
            onChange={(e) => {
              P("Custom date range");
              const m = year + "-" + e.target.value;
              patch(
                e.target.value
                  ? { start: m + "-01", end: monthEnd(m) }
                  : { start: year + "-01-01", end: year + "-12-31" },
              );
            }}
          >
            <option value="">All months</option>
            {months.map((m, i) => (
              <option key={m} value={String(i + 1).padStart(2, "0")}>
                {m}
              </option>
            ))}
          </select>
        </label>
        {(["start", "end"] as const).map((k) => (
          <label key={k}>
            {k === "start" ? "Start date" : "End date"}
            <input
              type="date"
              value={f[k]}
              onChange={(e) => {
                if (!e.target.value) return;
                P("Custom date range");
                patch(
                  k === "start"
                    ? {
                        start: e.target.value,
                        end: e.target.value > f.end ? e.target.value : f.end,
                      }
                    : {
                        end: e.target.value,
                        start:
                          e.target.value < f.start ? e.target.value : f.start,
                      },
                );
              }}
            />
          </label>
        ))}
        <div>
          <b>Department</b>
          <DepartmentSelect
            db={db}
            value={f.departments}
            set={(departments) => patch({ departments })}
          />
        </div>
        <div>
          <b>Employee</b>
          <MultiSelect
            label="employees"
            options={(staff || db.Employees)
              .filter((e) => !e.deleted && (role !== "Employee" || e.id === me))
              .map((e) => ({ value: e.id, label: e.name }))}
            value={f.employee ? [f.employee] : f.employees || []}
            set={(employees) => patch({ employee: "", employees })}
          />
        </div>
        {(
          ["location", "type", "status"] as ("location" | "type" | "status")[]
        ).map((k) => (
          <label key={k}>
            {
              {
                location: "Work location",
                type: "Leave type",
                status: "Leave status",
              }[k]
            }
            <select
              aria-label={
                {
                  location: "Work location",
                  type: "Leave type",
                  status: "Leave status",
                }[k]
              }
              value={f[k]}
              onChange={(e) => patch({ [k]: e.target.value })}
            >
              <option value="">All</option>
              {(k === "location"
                ? locations
                : k === "type"
                  ? policies
                  : leaveStatuses
              ).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
    </div>
  );
}
