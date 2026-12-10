import {assign} from "./locationModel";
import { useState } from "react";
import {
  DB,
  Row,
  Field,
  schema,
  isHR,
  stages,
  person,
  dept,
  date,
  checks,
  id,
  today,
  money,
  fmt,
  label,
  pick,
  shifts,
} from "./catalog";
import {
  useApp,
  Form,
  kv,
  printable,
  Badge,
  Avatar,
  Tabs,
  recordName,
  Empty,
} from "./ui";
import {
  validate,
  actions,
  transition,
  moveCandidate,
  personName,
  pay,
  makePayroll,
  days,
} from "./engine";
export function display(db: DB, k: string, r: Row, key: string) {
  const x = r[key];
  if (key === "person" || key === "manager" || key === "owner")
    return personName(db, x);
  if (key === "job") return db.Jobs.find((j) => j.id === x)?.name || "—";
  if (k === "Training" && key === "name") return recordName(db, k, r);
  if (["amount", "net", "gross", "salary"].includes(key)) return money(x || 0);
  if (key === "notice") return Math.max(0, days(today(), r.date) - 1) + " days";
  if (key === "progress") return (x || 0) + "%";
  return x || "—";
}
export function canCreate(k: string, role: string) {
  if (
    [
      "Departments",
      "Designations",
      "Company",
      "Branches",
      "Policies",
      "Workflows",
      "Permissions",
      "Holidays",
      "Courses",
      "Employees",
      "Assets",
    ].includes(k)
  )
    return isHR(role);
  if (["Jobs", "Recruitment", "Onboarding"].includes(k))
    return isHR(role) || role === "Recruiter";
  if (k === "Payroll") return isHR(role) || role === "Finance Admin";
  if (["Performance", "Shifts"].includes(k))
    return isHR(role) || role === "Manager";
  return role !== "CEO / Management";
}
import { ProjectTimeEntry } from "./ProjectTime";
export function useEditor() {
  const { db, role, me, modal, change } = useApp();
  return (k: string, old?: Row, initial?: Record<string, string>) => {
    if (k === "Timesheets") {
      modal({
        title: old ? "Edit timesheet" : "New timesheet",
        content: <ProjectTimeEntry old={old} initial={initial} />,
      });
      return;
    }
    const employeeOnly = role === "Employee",
      fields = schema[k].fields.filter(
        (f) => !(employeeOnly && f.key === "person"),
      );
    modal({
      title: (old ? "Edit " : "New ") + schema[k].title,
      content: (
        <Form
          fields={fields}
          initial={old || initial}
          submit={
            old
              ? "Save changes"
              : k === "Payroll"
                ? "Calculate payroll"
                : "Save " + schema[k].title
          }
          onSave={(v) => {
            if (
              change(
                (old ? "Updated " : "Created ") + schema[k].title,
                (d) => {
                  const r: Row = {
                    id: id(),
                    status: schema[k].status,
                    date: today(),
                    ...(employeeOnly ? { person: me } : {}),
                    ...old,
                    ...v,
                  };
                  if (k === "Leave" && !old) r.appliedDate = today();
                  if(k==="Employees") assign(d,r);
                  validate(d, k, r);
                  if (k === "Employees" && !old)
                    d.History.unshift({
                      id: id(),
                      ref: r.id,
                      date: today(),
                      name: "Employee created · " + r.dept + " · " + r.location,
                    });
                  if (k === "Payroll") makePayroll(d, r);
                  if (
                    k === "Onboarding" &&
                    d.Onboarding.some(
                      (x) => x.id !== r.id && x.email === r.email,
                    )
                  )
                    throw Error(
                      "This new hire already has an onboarding record.",
                    );
                  if (k === "Employees" && r.id === r.manager)
                    throw Error("Choose another manager.");
                  if (
                    [
                      "Departments",
                      "Designations",
                      "Branches",
                      "Policies",
                      "Workflows",
                      "Permissions",
                    ].includes(k) &&
                    d[k].some(
                      (x) =>
                        x.id !== r.id &&
                        x.name === r.name &&
                        (k !== "Permissions" || x.module === r.module),
                    )
                  )
                    throw Error("A matching configuration already exists.");
                  if (old) {
                    if (k === "Departments" || k === "Designations") {
                      const field = k === "Departments" ? "dept" : "title";
                      for (const rows of Object.values(d))
                        for (const x of rows)
                          if (x[field] === old.name) x[field] = r.name;
                    }
                    d[k] = d[k].map((x) => (x.id === old.id ? r : x));
                  } else d[k].unshift(r);
                },
                v.person || old?.person || me,
              )
            )
              modal(null);
          }}
        />
      ),
    });
  };
}
const textField = (key: string, label: string, type = "text"): Field => ({
  key,
  label,
  type,
});
export function useAction() {
  const { modal, change, db, role, me } = useApp();
  return (k: string, r: Row, a: string) => {
    const fields: Record<string, Field[]> = {
      "Request change": [
        pick(
          "proposed",
          "Requested shift",
          shifts.filter((x) => x !== r.type),
        ),
      ],
      Allocate: [person],
      "Self assessment": [textField("self", "Self assessment", "textarea")],
      "Manager assessment": [
        pick("rating", "Rating", ["1", "2", "3", "4", "5"]),
        textField("assessment", "Manager assessment", "textarea"),
      ],
      "Apply increment": [
        textField("increment", "Salary increment (%)", "number"),
      ],
      Assign: [{ ...person, key: "owner", label: "Ticket assignee" }],
      Comment: [textField("comment", "Comment", "textarea")],
      "Equipment allocated": [
        textField("asset", "Available equipment", "asset"),
      ],
      "Activate employee": [
        textField("salary", "Monthly basic salary", "number"),
      ],
      "Take assessment": [
        pick("answer", "Which approach supports team development?", [
          "Choose an answer",
          "Clarify goals and provide feedback",
          "Avoid feedback",
        ]),
      ],
    };
    const apply = (v: Record<string, string>) => {
      if (
        change(
          a + " · " + schema[k].title,
          (d) => {
            const live = d[k].find((x) => x.id === r.id);
            if (!live || !actions(d, k, live, role, me).includes(a))
              throw Error("This action is no longer available.");
            transition(d, k, live, a, v);
            if (k === "Leave" && (a === "Approve" || a === "Reject")) {
              live.managerRemarks = v.managerRemarks || "";
              if (a === "Approve") {
                live.approvedBy = personName(d, me);
                live.approvedDate = today();
              }
            }
          },
          r.person,
        )
      )
        modal(null);
    };
    modal({
      title: a,
      content:
        k === "Leave" && (a === "Approve" || a === "Reject") ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              apply({
                managerRemarks: String(
                  new FormData(e.currentTarget).get("remarks") || "",
                ).trim(),
              });
            }}
          >
            <p>
              {a} leave request for {personName(db, r.person)}?
            </p>
            <label>
              Manager remarks (optional)
              <textarea name="remarks" />
            </label>
            <div className="buttons">
              <button
                className="secondary"
                type="button"
                onClick={() => modal(null)}
              >
                Cancel
              </button>
              <button className="primary" type="submit">
                Confirm
              </button>
            </div>
          </form>
        ) : fields[a] ? (
          <Form fields={fields[a]} submit={a} onSave={apply} />
        ) : (
          <>
            <p className="dialog-copy">
              {a} {schema[k].title} for {recordName(db, k, r)}?
            </p>
            <div className="buttons">
              <button className="secondary" onClick={() => modal(null)}>
                Cancel
              </button>
              <button className="primary" onClick={() => apply({})}>
                Confirm
              </button>
            </div>
          </>
        ),
    });
  };
}
export function useMove() {
  const { db, change, modal } = useApp();
  return (r: Row, s: string) => {
    const fields: Field[] =
      s === "Interview"
        ? [
            textField("interview", "Interview date and time", "datetime-local"),
            textField("interviewer", "Interviewer", "employee"),
          ]
        : s === "Offered"
          ? [textField("offer", "Monthly basic salary offered", "number")]
          : s === "Hired"
            ? [date, { ...person, key: "manager", label: "Joining manager" }]
            : [];
    const run = (v: Record<string, string>) => {
      if (
        change("Candidate moved to " + s, (d) =>
          moveCandidate(
            d,
            d.Recruitment.find((x) => x.id === r.id)!,
            s,
            v,
          ),
        )
      ) {
        modal(
          s === "Offered"
            ? {
                title: "Offer preview",
                content: printable(
                  "Employment offer",
                  <>
                    <p>Dear {r.name},</p>
                    <p>
                      We are pleased to offer you the position of{" "}
                      {db.Jobs.find((j) => j.id === r.job)?.name} with a monthly
                      basic salary of {money(v.offer)}.
                    </p>
                  </>,
                ),
              }
            : null,
        );
      }
    };
    modal({
      title: "Move to " + s,
      content: fields.length ? (
        <Form
          fields={fields}
          submit={"Confirm " + s.toLowerCase()}
          onSave={run}
        />
      ) : (
        <>
          <p>
            Move {r.name} to {s}?
          </p>
          <button className="primary" onClick={() => run({})}>
            Confirm
          </button>
        </>
      ),
    });
  };
}
export function Slip({ r }: { r: Row }) {
  const { db } = useApp();
  return printable(
    "Payslip · " + r.month,
    <>
      <p>{personName(db, r.person)}</p>
      {kv(
        ["basic", "hra", "allow", "gross", "pf", "esi", "tax", "net"].map(
          (k) => [
            (
              {
                hra: "HRA",
                allow: "Allowances",
                pf: "PF",
                esi: "ESI",
                net: "Net pay",
              } as Record<string, string>
            )[k] || label("Payroll", k),
            money(r[k]),
          ],
        ),
      )}
    </>,
  );
}
export function Details({ k, rid }: { k: string; rid: string }) {
  const { db, role, me, modal, change } = useApp(),
    r = db[k].find((x) => x.id === rid),
    action = useAction(),
    edit = useEditor(),
    move = useMove();
  if (!r) return <Empty />;
  const editable =
    canCreate(k, role) &&
    !["Payroll", "Recruitment"].includes(k) &&
    ([
      "Draft",
      "Open",
      "Pending",
      "Manager review",
      "Goal set",
      "Available",
      "Active",
      "Applied",
      "Assigned",
      "Enrolled",
      "Pending correction",
    ].includes(r.status) ||
      (k === "Onboarding" && r.status !== "Completed") ||
      k === "Departments") &&
    (role !== "Employee" || r.person === me);
  const deleteable =
    editable &&
    [
      "Leave",
      "Expenses",
      "Timesheets",
      "Jobs",
      "Help desk",
      "Training",
      "Holidays",
      "Branches",
      "Permissions",
    ].includes(k);
  return (
    <>
      <div className="person-head">
        <div>
          <h3>{recordName(db, k, r)}</h3>
          <small>{schema[k].title}</small>
        </div>
        <Badge s={r.status} />
      </div>
      {kv(
        schema[k].fields
          .filter(
            (f) =>
              f.type !== "file" && !(role === "Employee" && k === "Payroll"),
          )
          .map((f) => [f.label, display(db, k, r, f.key)]),
      )}
      {r.receipt && (
        <img className="receipt" alt="Expense receipt" src={r.receipt} />
      )}
      {[
        "interview",
        "offer",
        "rating",
        "assessment",
        "self",
        "increment",
        "progress",
        "assetClear",
        "deptClear",
        "amount",
        "proposed",
      ]
        .filter((key) => r[key] && !schema[k].fields.some((f) => f.key === key))
        .map((key) => (
          <p key={key}>
            <b>{label(k, key)}</b> · {r[key]}
          </p>
        ))}
      {k === "Recruitment" && (
        <>
          <h4>Resume preview</h4>
          <p>
            {r.name} · {r.email}
          </p>
          <p>{r.note}</p>
          {r.status !== "Hired" && canCreate(k, role) && (
            <label>
              Candidate stage
              <select
                value={r.status}
                onChange={(e) => move(r, e.target.value)}
              >
                {stages.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          )}
          {r.offer && (
            <button
              className="secondary"
              onClick={() =>
                modal({
                  title: "Offer preview",
                  content: printable(
                    "Employment offer",
                    <p>
                      {r.name} · {display(db, k, r, "job")} · {money(r.offer)}{" "}
                      monthly basic salary.
                    </p>,
                  ),
                })
              }
            >
              View offer
            </button>
          )}
        </>
      )}
      {k === "Onboarding" && (
        <>
          <progress
            max={4}
            value={checks.filter((_, i) => r["check" + i]).length}
          />
          {checks.map((c, i) => (
            <p key={c}>
              {r["check" + i] ? "✓" : "○"} {c}
            </p>
          ))}
        </>
      )}
      {k === "Payroll" && (
        <>
          <h4>{role === "Employee" ? "My payslip" : "Employee payslips"}</h4>
          {db.Slips.filter(
            (x) =>
              x.run === r.id &&
              (role !== "Employee" ||
                (x.person === me && r.status === "Approved")),
          ).map((x) => (
            <button
              className="line"
              key={x.id}
              onClick={() =>
                modal({ title: "Payslip preview", content: <Slip r={x} /> })
              }
            >
              {personName(db, x.person)} <b>{money(x.net)}</b>
            </button>
          ))}
        </>
      )}
      {k === "Training" && (
        <>
          <progress max={100} value={+(r.progress || 0)} />
          <p>
            Learning note · Effective leaders clarify goals and provide
            feedback.
          </p>
          {r.status === "Certified" && (
            <button
              className="secondary"
              onClick={() =>
                modal({
                  title: "Certificate",
                  content: printable(
                    "Certificate of completion",
                    <p>
                      {personName(db, r.person)} successfully completed{" "}
                      {recordName(db, k, r)}.
                    </p>,
                  ),
                })
              }
            >
              View certificate
            </button>
          )}
        </>
      )}
      <div className="buttons">
        {actions(db, k, r, role, me).map((a) => (
          <button className="secondary" key={a} onClick={() => action(k, r, a)}>
            {a}
          </button>
        ))}
        {editable && (
          <button className="secondary" onClick={() => edit(k, r)}>
            Edit
          </button>
        )}
        {deleteable && (
          <button
            className="danger"
            onClick={() =>
              modal({
                title: "Delete " + schema[k].title + "?",
                content: (
                  <>
                    <p>This removes {recordName(db, k, r)} from the demo.</p>
                    <button
                      className="danger"
                      onClick={() => {
                        if (
                          change("Deleted " + schema[k].title, (d) => {
                            if (
                              k === "Jobs" &&
                              d.Recruitment.some((x) => x.job === r.id)
                            )
                              throw Error(
                                "Candidates are linked to this opening.",
                              );
                            d[k] = d[k].filter((x) => x.id !== r.id);
                          })
                        )
                          modal(null);
                      }}
                    >
                      Confirm deletion
                    </button>
                  </>
                ),
              })
            }
          >
            Delete
          </button>
        )}
      </div>
      {db.History.filter((x) => x.ref === r.id).map((x) => (
        <div className="line" key={x.id}>
          {x.name}
          <small>{fmt(x.date)}</small>
        </div>
      ))}
    </>
  );
}
