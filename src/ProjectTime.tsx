import { useState } from "react";
import { DB, Row, id, today } from "./catalog";
import { useApp, Panel } from "./ui";
import { actions, transition } from "./engine";
import { prepareTime } from "./business";

function References({
  v,
  set,
  db,
  disabled = false,
}: {
  v: Row;
  set: (r: Row) => void;
  db: DB;
  disabled?: boolean;
}) {
  const project = db.Projects.find((p) => p.id === v.projectId);
  return (
    <>
      <label>
        Client{" "}
        <select
          disabled={disabled}
          value={v.account || project?.account || ""}
          onChange={(e) =>
            set({ ...v, account: e.target.value, projectId: "", taskId: "" })
          }
        >
          <option value="">All clients</option>
          {db.Accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Project{" "}
        <select
          required
          disabled={disabled}
          value={v.projectId || ""}
          onChange={(e) => {
            const p = db.Projects.find((x) => x.id === e.target.value);
            set({
              ...v,
              projectId: p?.id || "",
              account: p?.account || "",
              taskId: "",
            });
          }}
        >
          <option value="">Select project</option>
          {db.Projects.filter((p) => !v.account || p.account === v.account).map(
            (p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ),
          )}
        </select>
      </label>
      <label>
        Task{" "}
        <select
          required
          disabled={disabled}
          value={v.taskId || ""}
          onChange={(e) => set({ ...v, taskId: e.target.value })}
        >
          <option value="">Select task</option>
          {db.Tasks.filter((t) => t.projectId === v.projectId).map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

export function ProjectTimeEntry({
  old,
  initial,
}: {
  old?: Row;
  initial?: Record<string, string>;
}) {
  const { db, me, role, change, modal } = useApp(),
    [v, V] = useState<Row>({
      id: id(),
      date: today(),
      person: me,
      status: "Draft",
      hours: "",
      billable: "0",
      ...initial,
      ...old,
    });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (
          change(
            old ? "Updated timesheet" : "Created timesheet",
            (d) => {
              const r = { ...v },
                current = d.Timesheets.find((x) => x.id === r.id);
              if (old && (!current || current.status !== "Draft"))
                throw Error("This draft has changed. Reopen the entry.");
              prepareTime(d, r);
              if (current) Object.assign(current, r);
              else d.Timesheets.unshift(r);
            },
            v.person,
          )
        )
          modal(null);
      }}
    >
      {role !== "Employee" && (
        <label>
          Employee
          <select
            value={v.person}
            onChange={(e) => V({ ...v, person: e.target.value })}
          >
            {db.Employees.filter((x) => !x.deleted).map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <References db={db} v={v} set={V} />
      <label>
        Work date
        <input
          required
          type="date"
          value={v.date}
          onChange={(e) => V({ ...v, date: e.target.value })}
        />
      </label>
      <label>
        Working hours
        <input
          required
          type="number"
          step="any"
          min=".01"
          max="24"
          value={v.hours}
          onChange={(e) =>
            V({
              ...v,
              hours: e.target.value,
              billable: v.billing === "Billable" ? e.target.value : v.billable,
            })
          }
        />
      </label>
      <label>
        Billing
        <select
          value={v.billing || (+v.billable ? "Billable" : "Non-Billable")}
          onChange={(e) =>
            V({
              ...v,
              billing: e.target.value,
              billable: e.target.value === "Billable" ? v.hours : "0",
            })
          }
        >
          <option>Non-Billable</option>
          <option>Billable</option>
        </select>
      </label>
      <label>
        Billable hours
        <input
          required
          type="number"
          min="0"
          step="any"
          max={v.hours}
          value={v.billable}
          onChange={(e) =>
            V({
              ...v,
              billable: e.target.value,
              billing: +e.target.value ? "Billable" : "Non-Billable",
            })
          }
        />
      </label>
      <label>
        Work description
        <textarea
          value={v.description || ""}
          onChange={(e) => V({ ...v, description: e.target.value })}
        />
      </label>
      <button className="primary">Save timesheet</button>
    </form>
  );
}
function dayOffset(date: string, n: number) {
  const d = new Date(date + "T12:00");
  d.setDate(d.getDate() + n);
  return today(d);
}
function monday(date: string) {
  return dayOffset(date, -((new Date(date + "T12:00").getDay() + 6) % 7));
}
type WeekRow = { ref: Row; hours: string[]; entries: (Row | undefined)[] };
const blank = (ref: Row): WeekRow => ({
  ref,
  hours: Array(7).fill(""),
  entries: Array(7).fill(undefined),
});
function Week({ start }: { start: string }) {
  const { db, me, role, change } = useApp(),
    dates = Array.from({ length: 7 }, (_, i) => dayOffset(start, i));
  function load() {
    const result: WeekRow[] = [];
    for (const entry of db.Timesheets.filter(
      (x) => x.person === me && dates.includes(x.date),
    )) {
      const i = dates.indexOf(entry.date);
      let row = result.find(
        (r) =>
          r.ref.projectId === entry.projectId &&
          r.ref.taskId === entry.taskId &&
          !r.entries[i] &&
          r.ref.status === entry.status &&
          r.ref.description === entry.description &&
          r.ref.billing === (+entry.billable ? "Billable" : "Non-Billable"),
      );
      if (!row) {
        row = blank({
          ...entry,
          billing: +entry.billable ? "Billable" : "Non-Billable",
        });
        result.push(row);
      }
      row.hours[i] = entry.hours;
      row.entries[i] = entry;
    }
    return result.length ? result : [blank({ id: id(), status: "Draft" })];
  }
  const [rows, set] = useState<WeekRow[]>(load),
    [dirty, mark] = useState(false);
  function update(i: number, r: WeekRow) {
    set(rows.map((v, j) => (i === j ? r : v)));
    mark(true);
  }
  function save(submit: boolean) {
    if (
      change(
        submit ? "Submitted weekly timesheet" : "Saved weekly drafts",
        (d) => {
          let count = 0;
          for (const row of rows) {
            if (row.ref.status !== "Draft") continue;
            row.hours.forEach((hours, i) => {
              const prior = row.entries[i];
              if (!hours && !prior) return;
              const current =
                prior && d.Timesheets.find((x) => x.id === prior.id);
              if (
                prior &&
                (!current || JSON.stringify(current) !== JSON.stringify(prior))
              )
                throw Error("An entry changed. Reopen this week.");
              if (!hours && current)
                throw Error(
                  "Enter working hours for existing entries. Use the entry commands to delete a draft.",
                );
              const r: Row = {
                ...prior,
                id: prior?.id || id(),
                person: me,
                date: dates[i],
                projectId: row.ref.projectId,
                taskId: row.ref.taskId,
                hours,
                billable:
                  row.ref.billing === "Billable"
                    ? prior && prior.hours === hours && +prior.billable
                      ? prior.billable
                      : hours
                    : "0",
                description: row.ref.description || "",
                status: "Draft",
              };
              prepareTime(d, r);
              if (submit) {
                if (!actions(d, "Timesheets", r, role, me).includes("Submit"))
                  throw Error("Submission unavailable.");
                transition(d, "Timesheets", r, "Submit");
              }
              if (current) Object.assign(current, r);
              else d.Timesheets.push(r);
              count++;
            });
          }
          if (!count && !dirty) throw Error("No draft entries to save.");
        },
        me,
      )
    ) {
      mark(false);
      return true;
    }
    return false;
  }
  return (
    <>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Client / Project / Task</th>
              {[
                "Monday",
                "Tuesday",
                "Wednesday",
                "Thursday",
                "Friday",
                "Saturday",
                "Sunday",
              ].map((s, i) => (
                <th key={s}>
                  {s}
                  <br />
                  {dates[i]}
                </th>
              ))}
              <th>Total Hours</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.ref.id}>
                <td>
                  <References
                    db={db}
                    v={r.ref}
                    set={(ref) => update(i, { ...r, ref })}
                    disabled={r.ref.status !== "Draft"}
                  />
                  <label>
                    Billing
                    <select
                      disabled={r.ref.status !== "Draft"}
                      value={r.ref.billing || "Non-Billable"}
                      onChange={(e) =>
                        update(i, {
                          ...r,
                          ref: { ...r.ref, billing: e.target.value },
                        })
                      }
                    >
                      <option>Non-Billable</option>
                      <option>Billable</option>
                    </select>
                  </label>
                  <label>
                    Description
                    <input
                      disabled={r.ref.status !== "Draft"}
                      value={r.ref.description || ""}
                      onChange={(e) =>
                        update(i, {
                          ...r,
                          ref: { ...r.ref, description: e.target.value },
                        })
                      }
                    />
                  </label>
                  <small>{r.ref.status}</small>
                </td>
                {dates.map((date, j) => (
                  <td key={date}>
                    <input
                      style={{ width: 62 }}
                      aria-label={date + " hours"}
                      disabled={r.ref.status !== "Draft"}
                      type="number"
                      min="0"
                      max="24"
                      step=".25"
                      value={r.hours[j]}
                      onChange={(e) =>
                        update(i, {
                          ...r,
                          hours: r.hours.map((h, k) =>
                            k === j ? e.target.value : h,
                          ),
                        })
                      }
                    />
                  </td>
                ))}
                <td>{r.hours.reduce((n, h) => n + Number(h), 0)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th>Total hours</th>
              {dates.map((d, i) => (
                <td key={d}>
                  {rows.reduce((n, r) => n + Number(r.hours[i]), 0)}
                </td>
              ))}
              <td>
                {rows.reduce(
                  (n, r) => n + r.hours.reduce((a, h) => a + Number(h), 0),
                  0,
                )}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="buttons">
        <button
          onClick={() => set([...rows, blank({ id: id(), status: "Draft" })])}
        >
          Add Row
        </button>
        <button onClick={() => save(false)}>Save Draft</button>
        <button className="primary" onClick={() => save(true)}>
          Submit Timesheet
        </button>
      </div>
    </>
  );
}
export function WeeklyTime() {
  const [date, D] = useState(monday(today())),
    { db, me } = useApp();
  return (
    <Panel title="Weekly timesheet">
      <div className="table-tools">
        <button onClick={() => D(dayOffset(date, -7))}>Previous Week</button>
        <label>
          Select Week{" "}
          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && D(monday(e.target.value))}
          />
        </label>
        <button onClick={() => D(dayOffset(date, 7))}>Next Week</button>
      </div>
      <Week
        key={
          date +
          JSON.stringify(
            db.Timesheets.filter(
              (r) =>
                r.person === me &&
                r.date >= date &&
                r.date <= dayOffset(date, 6),
            ),
          )
        }
        start={date}
      />
    </Panel>
  );
}
