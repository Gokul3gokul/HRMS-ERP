import {AssignmentFields} from "./LocationFields";
import {assign,defaultAssignment,hasHome,hasOffice,officeFor} from "./locationModel";
import { useState, useEffect } from "react";
import {
  useNavigate,
  useParams,
  useSearchParams,
  useBlocker,
} from "react-router-dom";
import Papa from "papaparse";
import {
  DB,
  Row,
  locations,
  policies,
  shifts,
  today,
  id,
  isHR,
  money,
} from "./catalog";
import { useApp, Avatar, Badge, Tabs, Empty, Panel, kv, saveCSV } from "./ui";
import { balance, pay, personName, validate } from "./engine";
import { DepartmentSelect } from "./ReportFilters";
import { useEditor, Slip, Details } from "./records";

import { RecordGrid } from "./RecordGrid";
import { employeeColumns } from "./viewModel";
import { useFormLayout } from "./FormLayout";

const labels: Record<string, string> = {
  id: "Employee ID",
  name: "Full name",
  email: "Work email",
  dept: "Department",
  title: "Designation",
  location: "Work location",
  date: "Joining date",
  status: "Employment status",
  gender: "Gender",
  phone: "Phone number",
  personalEmail: "Personal email",
  birthday: "Date of birth",
  address: "Address",
  emergency: "Emergency contact",
  manager: "Reporting manager",
  employmentType: "Employment type",
  branch: "Branch",
  office: "Assigned office",
  shift: "Assigned shift",
  weeklyOff: "Weekly off",
  timings: "Work timings",
  salary: "Monthly basic salary",
};
const sections: Record<string, string[]> = {
  "Personal information": [
    "name",
    "birthday",
    "gender",
    "phone",
    "personalEmail",
    "address",
    "emergency",
  ],
  "Employment information": [
    "id",
    "email",
    "dept",
    "title",
    "manager",
    "date",
    "employmentType",
    "branch",
    "status",
    "salary",
  ],
  "Work location and shift": [
    "location",
    "office",
    "shift",
    "weeklyOff",
    "timings",
  ],
};
const pairs = (row: Row, keys: string[]): [string, string][] =>
  keys.map((k) => [labels[k] || k, row[k]]);
const allStatuses = ["Active", "Inactive", "Terminated"];
export function LocationBadge({ s }: { s: string }) {
  return (
    <span className={"location-badge loc-" + locations.indexOf(s)}>
      {s || "Unspecified"}
    </span>
  );
}
function options(db: DB, k: string, e: Row): string[] | undefined {
  const names = (key: string) =>
    db[key]
      .filter((x) => x.status === "Active" || x.name === e[k])
      .map((x) => x.name);
  return (
    {
      dept: names("Departments"),
      title: names("Designations"),
      branch: names("Branches"),
      location: locations,
      shift: shifts,
      employmentType: ["Full time", "Part time", "Contract", "Intern"],
      status: allStatuses,
      gender: ["Prefer not to say", "Woman", "Man", "Nonbinary"],
      weeklyOff: ["Saturday and Sunday", "Sunday", "Friday and Saturday"],
    } as Record<string, string[]>
  )[k];
}
function checkEmployee(d: DB, r: Row) {
  for (const k of [
    "name",
    "id",
    "email",
    "dept",
    "title",
    "location",
    "date",
    "salary",
    "status",
  ])
    if (!r[k]?.trim()) throw Error(labels[k] + " is required.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email))
    throw Error("Invalid work email.");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(r.date) ||
    !Number.isFinite(Date.parse(r.date)) ||
    new Date(r.date).toISOString().slice(0, 10) !== r.date
  )
    throw Error("Invalid joining date.");
  for (const k of ["dept", "title", "location", "status"])
    if (!options(d, k, r)?.includes(r[k])) throw Error("Unknown " + labels[k]);
  if (!Number.isFinite(+r.salary) || +r.salary <= 0)
    throw Error("Salary must be positive.");
  validate(d, "Employees", r);
}
const importFields = [
  "id",
  "name",
  "email",
  "dept",
  "title",
  "location",
  "date",
  "salary",
];
function verifyImport(d: DB, rows: Row[]) {
  const errors: string[] = [],
    seen = new Set(d.Employees.map((e) => e.id)),
    emails = new Set(d.Employees.map((e) => e.email.toLowerCase()));
  rows.forEach((r, i) => {
    try {
      if (!/^[a-zA-Z0-9_-]+$/.test(r.id))
        throw Error("Use letters, numbers, hyphens or underscores for the ID.");
      if (seen.has(r.id) || emails.has(r.email.toLowerCase()))
        throw Error("Duplicate ID or email.");
      if (
        !d.Departments.some((x) => x.name === r.dept && x.status === "Active")
      )
        throw Error("Choose an active department.");
      checkEmployee(d, r);
    } catch (e) {
      errors.push("Row " + (i + 2) + ": " + (e as Error).message);
    }
    seen.add(r.id);
    emails.add(r.email.toLowerCase());
  });
  return errors;
}
function Import() {
  const { db, change, modal } = useApp(),
    [rows, R] = useState<Row[]>([]),
    [errors, E] = useState<string[]>([]);
  return (
    <>
      <p>
        Upload a CSV with the template headers. Preview rows before adding them
        to the directory.
      </p>
      <button
        className="secondary"
        onClick={() =>
          saveCSV("employee-template", [
            importFields,
            [
              "EMP101",
              "Morgan Sage",
              "morgan.sage@example.com",
              db.Departments.find((d) => d.status === "Active")?.name || "",
              db.Designations[0]?.name || "",
              "Office",
              today(),
              "45000",
            ],
          ])
        }
      >
        Download template
      </button>
      <label>
        Employee CSV
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              const result = Papa.parse<Record<string, string>>(
                (await file.text()).replace(/^\uFEFF/, ""),
                {
                  header: true,
                  skipEmptyLines: "greedy",
                  transformHeader: (h) => h.trim(),
                  transform: (v) => v.trim(),
                },
              );
              const missing = importFields.filter(
                (f) => !result.meta.fields?.includes(f),
              );
              if (missing.length || result.errors.length)
                throw Error(
                  missing.length
                    ? "Missing columns: " + missing.join(", ")
                    : result.errors[0].message,
                );
              const records = result.data.map(
                (v) =>
                  ({
                    ...Object.fromEntries(
                      importFields.map((k) => [k, v[k] || ""]),
                    ),
                    id: v.id,
                    status: "Active",
                  }) as Row,
              );
              if (!records.length) throw Error("The CSV has no employee rows.");
              R(records);
              E(verifyImport(db, records));
            } catch (x) {
              R([]);
              E([(x as Error).message]);
            }
          }}
        />
      </label>
      {errors.map((s, i) => (
        <p role="alert" key={i}>
          {s}
        </p>
      ))}
      {rows.length > 0 && (
        <>
          <h4>{rows.length} employees · Preview</h4>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {importFields.map((k) => (
                    <th key={k}>{labels[k]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    {importFields.map((k) => (
                      <td key={k}>{r[k]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            disabled={!!errors.length}
            className="primary"
            onClick={() => {
              if (
                change("Imported " + rows.length + " employees", (d) => {
                  const err = verifyImport(d, rows);
                  if (err.length) throw Error(err[0]);
                  rows.forEach((r,i)=>{defaultAssignment(d,r,d.Employees.length+i);assign(d,r);});
                  d.Employees.push(...rows);
                  rows.forEach((r) =>
                    d.History.push({
                      id: id(),
                      ref: r.id,
                      date: today(),
                      name: "Created by CSV import",
                    }),
                  );
                })
              )
                modal(null);
            }}
          >
            Import employees
          </button>
        </>
      )}
    </>
  );
}
export function Directory() {
 const { db, role, me, modal, change } = useApp(),
   nav = useNavigate();
 const [deleted, toggle] = useState(false);
 const systems: Record<string, (r: Row) => boolean> = {
   "All Employees": () => true,
   "Active Employees": (r) => r.status === "Active",
   "Inactive Employees": (r) => r.status === "Inactive",
   "My Team": (r) => db.Employees.find((x) => x.id === r.id)?.manager === me,
 };
 for (const loc of locations)
   systems[(loc === "Work from home" ? "Work From Home" : loc) + " Employees"] =
     (r) => r.location === loc;
 const rows = db.Employees.filter((e) => !!e.deleted === deleted);
 return (
   <Panel
     title={deleted ? "Deleted employees" : "Employee directory"}
     side={
       isHR(role) && (
         <div className="buttons">
           <button className="secondary" onClick={() => toggle(!deleted)}>
             {deleted ? "View directory" : "Deleted employees"}
           </button>
           <button
             className="secondary"
             onClick={() =>
               modal({ title: "Bulk add employees", content: <Import /> })
             }
           >
             Bulk add employees
           </button>
         </div>
       )
     }
   >
     <RecordGrid
       name="Employees"
       fields={employeeColumns}
       defaults={employeeColumns.slice(0, 5).map((f) => f.key)}
       systems={systems}
       rows={rows.map((e) => ({
         ...e,
         manager: e.manager ? personName(db, e.manager) : "",
       }))}
       quickTools={(v, set) => (
         <>
           <div className="range-pills">
             {["", ...locations].map((s) => (
               <button
                 key={s}
                 className={s === (v.location?.[0] || "") ? "chosen" : ""}
                 onClick={() => set("location", s ? [s] : [])}
               >
                 {s || "All locations"}
               </button>
             ))}
           </div>
           <div className="table-tools">
             <DepartmentSelect
               db={db}
               value={v.dept || []}
               set={(values) => set("dept", values)}
             />
             <select
               aria-label="Employment status"
               value={v.status?.[0] || ""}
               onChange={(e) =>
                 set("status", e.target.value ? [e.target.value] : [])
               }
             >
               <option value="">All statuses</option>
               {allStatuses.map((s) => (
                 <option key={s}>{s}</option>
               ))}
             </select>
           </div>
         </>
       )}
       open={(r) => nav("/employees/" + r.id)}
       action={
         deleted
           ? (r) => (
               <button
                 className="manage"
                 onClick={() =>
                   change(
                     "Restored " + r.name,
                     (d) => {
                       const e = d.Employees.find((x) => x.id === r.id)!;
                       delete e.deleted;
                       e.status = e.previousStatus || "Active";
                     },
                     r.id,
                   )
                 }
               >
                 Restore
               </button>
             )
           : undefined
       }
     />
   </Panel>
 );
}
function usePhoto(onFile: (url: string, name: string) => void) {
  const { toast } = useApp();
  return async (file?: File) => {
    if (!file) return;
    if (
      !["image/jpeg", "image/png"].includes(file.type) ||
      file.size > 200000
    ) {
      toast("Choose a fictional PNG or JPEG under 200 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => onFile(String(reader.result), file.name);
    reader.readAsDataURL(file);
  };
}
function useEmployeeLayout() {
  return useFormLayout(
    "Employee",
    Object.entries(labels).map(([key, label]) => ({
      key,
      label,
      required: [
        "name",
        "id",
        "email",
        "dept",
        "title",
        "location",
        "date",
        "salary",
        "status",
      ].includes(key),
    })),
    sections,
  );
}
function Edit({ employee: e }: { employee: Row }) {
  const layout = useEmployeeLayout();
  const { db, change } = useApp(),
    nav = useNavigate(),
    [v, V] = useState({ ...e }),
    [saved, done] = useState(false),
    [closeToList, setClose] = useState(false),
    dirty = !saved && JSON.stringify(v) !== JSON.stringify(e),
    block = useBlocker(dirty),
    update = (k: string, s: string) =>
      V((x) => ({
        ...(k === "location" && !x.radius
          ? { radius: db.LocationSettings[0].radius }
          : {}),
        ...x,
        [k]: s,
      })),
    photo = usePhoto((url) => update("photo", url));
  useEffect(() => {
    if (!dirty) return;
    const h = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);
  useEffect(() => {
    if (block.state === "blocked") {
      if (window.confirm("Discard unsaved employee changes?")) block.proceed();
      else block.reset();
    }
  }, [block]);
  useEffect(() => {
    if (saved)
      nav(closeToList ? "/employees" : "/employees/" + e.id, { replace: true });
  }, [saved]);
  return (
    <>
      <div className="page-title">
        <h1>Edit employee</h1>
        {layout.controls}
        <button className="secondary" onClick={() => nav("/employees/" + e.id)}>
          Cancel
        </button>
      </div>
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          if (
            change(
              "Updated profile · " + e.name,
              (d) => {
                const current = d.Employees.find((x) => x.id === e.id)!;
                const changes = Object.fromEntries(
                  Object.entries(v).filter(([k, s]) => s !== e[k]),
                );
                const next = { ...current, ...changes };
                assign(d, next);
                checkEmployee(d, next);
                for (const k of ["dept", "location", "status"])
                  if (next[k] !== current[k])
                    d.History.unshift({
                      id: id(),
                      ref: e.id,
                      date: today(),
                      name: labels[k] + ": " + current[k] + " → " + next[k],
                    });
                Object.assign(current, next);
              },
              e.id,
            )
          )
            done(true);
        }}
      >
        {Object.entries(layout.sections).map(([title, keys]) => (
          <Panel key={title} title={title}>
            <div className="edit-grid">
              {keys.map((k) => {
                const opts = options(db, k, v);
                return (
                  <label
                    key={k}
                    className={layout.setting(k)?.wide ? "crm-wide" : ""}
                  >
                    {labels[k]}
                    {k === "manager" ? (
                      <select
                        aria-label={labels[k]}
                        disabled={layout.setting(k)?.locked}
                        value={v[k] || ""}
                        onChange={(ev) => update(k, ev.target.value)}
                      >
                        <option value="">No reporting manager</option>
                        {db.Employees.filter(
                          (x) => x.id !== e.id && !x.deleted,
                        ).map((x) => (
                          <option value={x.id} key={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>
                    ) : opts ? (
                      <select
                        aria-label={labels[k]}
                        disabled={layout.setting(k)?.locked}
                        value={v[k] || ""}
                        onChange={(ev) => update(k, ev.target.value)}
                      >
                        <option value="">Select</option>
                        {opts.map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        aria-label={labels[k]}
                        readOnly={k === "id" || layout.setting(k)?.locked}
                        type={
                          ["email", "personalEmail"].includes(k)
                            ? "email"
                            : ["date", "birthday"].includes(k)
                              ? "date"
                              : k === "salary"
                                ? "number"
                                : "text"
                        }
                        required={["name", "date", "salary", "email"].includes(
                          k,
                        )}
                        value={v[k] || ""}
                        onChange={(ev) => update(k, ev.target.value)}
                      />
                    )}
                  </label>
                );
              })}
            </div>
            {title === "Work location and shift" && (
              <AssignmentFields db={db} v={v} update={update} />
            )}
            {title === "Personal information" && (
              <label>
                Profile photo
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={(ev) => photo(ev.target.files?.[0])}
                />
                {v.photo && (
                  <img
                    className="portrait"
                    src={v.photo}
                    alt="Profile preview"
                  />
                )}
              </label>
            )}
          </Panel>
        ))}
        <button
          className="primary"
          type="submit"
          onClick={() => setClose(false)}
        >
          Save changes
        </button>
        <button
          type="submit"
          className="secondary"
          onClick={() => setClose(true)}
        >
          Save and Close
        </button>
      </form>
    </>
  );
}
function MiniTable({
  head,
  rows,
}: {
  head: string[];
  rows: (string | number)[][];
}) {
  return rows.length ? (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c || "—"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty text="No matching records." />
  );
}
const profileTabs = [
  "Personal information",
  "Employment information",
  "Work location and shift",
  "Credentials and security",
  "Attendance",
  "Leave",
  "Payroll",
  "Documents",
  "Assets",
  "Performance",
  "General",
  "Timesheets",
  "Related Records",
  "Audit history",
];
export function Profile({ edit = false }: { edit?: boolean }) {
  const layout = useEmployeeLayout();
  const { db, role, me, modal, change } = useApp(),
    nav = useNavigate(),
    { employeeId } = useParams(),
    [q, Q] = useSearchParams(),
    [period, T] = useState(today().slice(0, 7)),
    [year, Y] = useState(today().slice(0, 4)),
    [leaveView, LV] = useState("Monthly"),
    [day, D] = useState(""),
    [docName, DN] = useState("Offer letter"),
    e = db.Employees.find((x) => x.id === employeeId),
    admin = isHR(role),
    privateAccess = admin || me === employeeId,
    editor = useEditor();
  const upload = usePhoto((url, file) =>
    change(
      "Uploaded fictional document",
      (d) =>
        d.Documents.push({
          id: id(),
          name: docName,
          person: employeeId!,
          note: file,
          image: url,
          date: today(),
        }),
      employeeId,
    ),
  );
  if (!e || (e.deleted && !admin))
    return <Empty text="Employee unavailable." />;
  if (e.deleted)
    return (
      <>
        <button className="secondary" onClick={() => nav("/employees")}>
          Back to Employees
        </button>
        <Empty text="This employee is in Deleted employees. Restore the record to manage the profile." />
      </>
    );
  if (edit && admin) return <Edit key={e.id} employee={e} />;
  const tabs = [
      "General",
      ...Object.keys(layout.sections),
      ...profileTabs.filter((t) => !sections[t] && t !== "General"),
    ].filter(
      (t) =>
        privateAccess ||
        t === "General" ||
        t === "Employment information" ||
        t === "Work location and shift" ||
        (role === "Finance Admin" && t === "Payroll"),
    ),
    tab = tabs.includes(q.get("section") || "") ? q.get("section")! : tabs[0],
    rows = (k: string) => db[k].filter((x) => x.person === e.id),
    hist = db.History.filter((x) => x.ref === e.id),
    save = (name: string, fields: Record<string, string>) =>
      change(
        name,
        (d) =>
          Object.assign(
            d.Employees.find((x) => x.id === e.id)!,
            fields,
          ),
        e.id,
      ),
    table = (head: string[], data: Row[], keys: string[]) => (
      <MiniTable head={head} rows={data.map((x) => keys.map((k) => x[k]))} />
    ),
    pic = e.photo ? (
      <img className="portrait" src={e.photo} alt={e.name} />
    ) : (
      <Avatar name={e.name} size={60} />
    );
  const keys = (layout.sections[tab] || []).filter(
    (key) =>
      key !== "salary" &&
      (privateAccess ||
        !sections["Personal information"].includes(key) ||
        key === "name"),
  );
  let body;
  if (tab === "General")
    body = kv(
      pairs({ ...e, manager: personName(db, e.manager) }, [
        "name",
        "id",
        "dept",
        "title",
        "email",
        "manager",
        "status",
      ]),
    );
  else if (tab === "Personal information")
    body = (
      <>
        {pic}
        {kv(pairs({ ...e, manager: personName(db, e.manager) }, keys))}
      </>
    );
  else if (tab === "Employment information")
    body = kv(pairs({ ...e, manager: personName(db, e.manager) }, keys));
  else if (tab === "Work location and shift")
    body = (
      <>
        {kv(
          pairs(
            {
              ...e,
              manager: personName(db, e.manager),
              shift:
                rows("Shifts")
                  .filter((x) => x.date <= today() && x.status === "Assigned")
                  .sort((a, b) => b.date.localeCompare(a.date))[0]?.type ||
                e.shift ||
                "General",
            },
            keys,
          ),
        )}
        {(privateAccess || (role === "Manager" && e.manager === me)) && (
          <>
            {hasOffice(e) && (
              <p>
                Assigned office: {officeFor(db, e)?.name || "Unassigned"} (
                {officeFor(db, e)?.radius || "-"} m)
              </p>
            )}
            {hasHome(e) && (
              <p>
                {e.homeName || "Home"}: {e.lat}, {e.lon} ({e.radius || "-"} m)
              </p>
            )}
            {e.location === "Field" && <p>Anywhere check-in enabled</p>}
            <p>Assignment status: {e.assignmentStatus || "Active"}</p>
          </>
        )}
        <h4>Location history</h4>
        {table(
          ["Date", "Activity"],
          hist.filter((x) => /location|joined/i.test(x.name)),
          ["date", "name"],
        )}
      </>
    );
  else if (tab === "Credentials and security")
    body = (
      <>
        <p>
          Demo credentials and device records are simulated in this browser.
        </p>
        {kv([
          ["PIN", e.pin || "Not generated"],
          ["Reset code", e.resetCode || "Not generated"],
          ["Face verification", e.face || "Not enrolled"],
          ["Registered phone", e.phone || "Unregistered"],
          ["Registered browser", e.device || "Demo desktop browser"],
          ["New device request", e.deviceRequest || "Pending"],
        ])}
        {pic}
        {admin && (
          <div className="buttons">
            {[
              [
                "Regenerate PIN",
                { pin: String(100000 + Math.floor(Math.random() * 900000)) },
              ],
              ["Generate reset code", { resetCode: id().slice(0, 8) }],
              ["Simulate face enrollment", { face: "Verified (demo)" }],
              [
                "Reset device",
                { device: "Unregistered", deviceRequest: "Pending" },
              ],
              ...((e.deviceRequest || "Pending") === "Pending"
                ? [
                    [
                      "Approve new device",
                      {
                        device: "Demo browser approved",
                        deviceRequest: "Approved",
                      },
                    ],
                    ["Reject new device", { deviceRequest: "Rejected" }],
                  ]
                : []),
              [
                e.status === "Active" ? "Deactivate" : "Activate",
                { status: e.status === "Active" ? "Inactive" : "Active" },
              ],
            ].map((item) => (
              <button
                className="secondary"
                key={String(item[0])}
                onClick={() =>
                  save(String(item[0]), item[1] as Record<string, string>)
                }
              >
                {String(item[0])}
              </button>
            ))}
          </div>
        )}
      </>
    );
  else if (tab === "Attendance") {
    const records = rows("Attendance")
      .filter((r) => r.date.startsWith(period) && (!day || r.date === day))
      .sort((a, b) => b.date.localeCompare(a.date));
    body = (
      <>
        <div className="table-tools">
          <label>
            Month
            <input
              type="month"
              value={period}
              onChange={(ev) => {
                T(ev.target.value);
                D("");
              }}
            />
          </label>
          <label>
            Daily view
            <input
              type="date"
              value={day}
              onChange={(ev) => {
                D(ev.target.value);
                if (ev.target.value) T(ev.target.value.slice(0, 7));
              }}
            />
          </label>
          <button
            className="secondary"
            onClick={() => editor("Attendance", undefined, { person: e.id })}
          >
            Request correction
          </button>
        </div>
        <p>
          {records.reduce((n, r) => n + Number(r.hours || 0), 0).toFixed(2)}{" "}
          working hours · {records.filter((x) => x.status === "Late").length}{" "}
          late arrivals ·{" "}
          {rows("Shifts")
            .filter(
              (x) => x.date.startsWith(period) && (!day || x.date === day),
            )
            .reduce((n, r) => n + Number(r.overtime || 0), 0)}{" "}
          overtime hours
        </p>
        {table(["Date", "Check-in", "Check-out", "Hours", "Status"], records, [
          "date",
          "start",
          "end",
          "hours",
          "status",
        ])}
      </>
    );
  } else if (tab === "Leave") {
    const y = leaveView === "Monthly" ? period.slice(0, 4) : year;
    body = (
      <>
        <div className="table-tools">
          <select
            aria-label="Leave history period"
            value={leaveView}
            onChange={(ev) => LV(ev.target.value)}
          >
            <option>Monthly</option>
            <option>Yearly</option>
          </select>
          {leaveView === "Monthly" ? (
            <input
              aria-label="Leave month"
              type="month"
              value={period}
              onChange={(ev) => T(ev.target.value)}
            />
          ) : (
            <input
              aria-label="Leave year"
              type="number"
              value={year}
              onChange={(ev) => Y(ev.target.value)}
            />
          )}
        </div>
        <MiniTable
          head={["Leave type", "Annual allocation", "Used", "Remaining"]}
          rows={policies.map((t) => {
            const n = Number(db.Policies.find((r) => r.name === t)?.days || 0),
              b = balance(db, e.id, t, y);
            return [
              t,
              t === "Unpaid" ? "Unlimited" : n,
              n - b,
              t === "Unpaid" ? "Unlimited" : b,
            ];
          })}
        />
        <h4>Leave requests</h4>
        {table(
          ["Type", "From", "To", "Status"],
          rows("Leave").filter((r) =>
            r.date.startsWith(leaveView === "Monthly" ? period : year),
          ),
          ["type", "date", "end", "status"],
        )}
      </>
    );
  } else if (tab === "Payroll")
    body = (
      <>
        {kv(
          Object.entries(pay(+e.salary)).map(([k, v]) => [
            (
              {
                basic: "Monthly basic salary",
                hra: "HRA",
                allow: "Allowances",
                gross: "Gross salary",
                pf: "PF deduction",
                esi: "ESI deduction",
                tax: "Tax deduction",
                net: "Net salary",
              } as Record<string, string>
            )[k],
            money(v),
          ]),
        )}
        <h4>Payslip history</h4>
        {rows("Slips")
          .filter((s) =>
            db.Payroll.some((r) => r.id === s.run && r.status === "Approved"),
          )
          .map((s) => (
            <button
              className="line"
              key={s.id}
              onClick={() =>
                modal({ title: "Payslip", content: <Slip r={s} /> })
              }
            >
              {s.month} · {money(s.net)}
            </button>
          ))}
      </>
    );
  else if (tab === "Documents")
    body = (
      <>
        <label>
          Document category
          <select value={docName} onChange={(ev) => DN(ev.target.value)}>
            {[
              "Identity document",
              "Offer letter",
              "Appointment letter",
              "Educational certificate",
              "Experience certificate",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Fictional document image
          <input
            type="file"
            accept="image/png,image/jpeg"
            onChange={(ev) => upload(ev.target.files?.[0])}
          />
        </label>
        {rows("Documents").map((r) => (
          <button
            key={r.id}
            className="line"
            onClick={() =>
              modal({
                title: r.name,
                content: r.image ? (
                  <img src={r.image} alt={r.name} />
                ) : (
                  <p>{r.note}</p>
                ),
              })
            }
          >
            {r.name} <small>{r.note}</small>
          </button>
        ))}
      </>
    );
  else if (tab === "Assets")
    body = (
      <>
        {table(
          ["Asset", "Category", "Model", "Return status"],
          rows("Assets"),
          ["name", "type", "note", "status"],
        )}
        <h4>Allocation history</h4>
        {table(
          ["Date", "Activity"],
          db.History.filter(
            (h) =>
              h.person === e.id || rows("Assets").some((a) => a.id === h.ref),
          ),
          ["date", "name"],
        )}
      </>
    );
  else if (tab === "Timesheets")
    body = table(
      ["Date", "Project", "Task", "Hours", "Status"],
      rows("Timesheets"),
      ["date", "project", "task", "hours", "status"],
    );
  else if (tab === "Related Records")
    body = (
      <>
        {[
          "Attendance",
          "Leave",
          "Timesheets",
          "Expenses",
          "Assets",
          "Documents",
        ].map((k) => (
          <section key={k}>
            <h3>{k}</h3>
            {rows(k).map((r) => (
              <button
                className="line"
                key={r.id}
                onClick={() =>
                  k === "Documents"
                    ? Q({ section: k })
                    : modal({ title: k, content: <Details k={k} rid={r.id} /> })
                }
              >
                {r.name || r.project || r.type || r.id} · {r.date} · {r.status}
              </button>
            ))}
          </section>
        ))}
        <h3>Projects</h3>
        {db.Projects.filter(
          (p) =>
            p.owner === e.id ||
            db.TeamMembers.some(
              (m) => m.projectId === p.id && m.person === e.id,
            ) ||
            db.Tasks.some((t) => t.projectId === p.id && t.owner === e.id),
        ).map((p) => (
          <button key={p.id} onClick={() => nav("/project-management/" + p.id)}>
            {p.name}
          </button>
        ))}
      </>
    );
  else if (tab === "Performance")
    body = table(
      ["Goal", "KPI", "Rating", "Increment %", "Appraisal status"],
      rows("Performance"),
      ["name", "kpi", "rating", "increment", "status"],
    );
  else
    body = table(
      ["Date", "Event"],
      [
        ...hist,
        ...db.Audit.filter((a) => a.person === e.id).map((a) => ({
          ...a,
          date: a.time.slice(0, 10),
        })),
      ].sort((a, b) => b.date.localeCompare(a.date)),
      ["date", "name"],
    );
  return (
    <>
      <button className="secondary" onClick={() => nav("/employees")}>
        Back to Employees
      </button>
      <section className="employee-cover">
        {pic}
        <div>
          <h1>{e.name}</h1>
          <small>Reporting manager · {personName(db, e.manager)}</small>
          <p>
            {e.id} · {e.email}
          </p>
          <p>
            {e.dept} · {e.title}
          </p>
          <LocationBadge s={e.location} /> <Badge s={e.status} />
        </div>
        {admin && (
          <button
            className="primary"
            onClick={() => nav("/employees/" + e.id + "/edit")}
          >
            Edit details
          </button>
        )}
      </section>
      <div className="buttons">
        <button className="secondary" onClick={() => window.location.reload()}>
          Refresh
        </button>
        {admin && (
          <>
            <button className="secondary" onClick={() => editor("Employees")}>
              New
            </button>
            <button
              className="secondary"
              onClick={() =>
                save(
                  e.status === "Active"
                    ? "Deactivated employee"
                    : "Activated employee",
                  { status: e.status === "Active" ? "Inactive" : "Active" },
                )
              }
            >
              {e.status === "Active" ? "Deactivate" : "Activate"}
            </button>
          </>
        )}
      </div>
      <div className="sticky-tabs">
        <Tabs items={tabs} value={tab} onChange={(s) => Q({ section: s })} />
      </div>
      <Panel title={tab}>{body}</Panel>
      {admin && !e.deleted && (
        <div className="buttons">
          <button
            className="danger"
            onClick={() => {
              if (
                window.confirm(
                  "Move this employee to Deleted employees? Their history will be retained.",
                ) &&
                change(
                  "Deleted employee " + e.name,
                  (d) => {
                    const r = d.Employees.find((x) => x.id === e.id)!;
                    r.previousStatus = r.status;
                    r.deleted = "yes";
                    r.status = "Inactive";
                  },
                  e.id,
                )
              )
                nav("/employees");
            }}
          >
            Delete employee
          </button>
        </div>
      )}
    </>
  );
}
