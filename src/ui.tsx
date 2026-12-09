import {AssignmentFields} from "./LocationFields";
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
} from "react";
import { X, ChevronRight, Inbox } from "lucide-react";
import { DB, Row, Field, today } from "./catalog";
export type Dialog = { title: string; content: React.ReactNode };
type Store = {
  db: DB;
  role: string;
  me: string;
  change: (msg: string, fn: (d: DB) => void, person?: string) => boolean;
  modal: (d: Dialog | null) => void;
  toast: (s: string) => void;
};
export const Context = createContext<Store>(null!);
export const useApp = () => useContext(Context);
export function Badge({ s }: { s: string }) {
  const type =
    /Approved|Present|Available|Active|Completed|Certified|Reimbursed|Hired|Resolved/.test(
      s,
    )
      ? "green"
      : /Pending|review|Submitted|Late|Offered|Assessment/.test(s)
        ? "gold"
        : s === "Inactive"
          ? "neutral"
          : /Rejected|Terminated|Absent|Urgent/.test(s)
            ? "red"
            : "info";
  return <span className={"badge " + type}>{s}</span>;
}
export function Empty({
  text = "No records match this view.",
}: {
  text?: string;
}) {
  return (
    <div className="empty">
      <Inbox size={26} />
      <p>{text}</p>
    </div>
  );
}
export function Avatar({ name, size = 34 }: { name: string; size?: number }) {
  return (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        background: ["#e4e8eb", "#e5ebe5", "#fae7d7", "#ece8e2"][
          name.charCodeAt(0) % 4
        ],
      }}
    >
      {name
        .split(" ")
        .map((s) => s[0])
        .slice(0, 2)
        .join("")}
    </span>
  );
}
export function Panel({
  title,
  side,
  children,
}: {
  title: string;
  side?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{title}</h2>
        {side}
      </div>
      {children}
    </section>
  );
}
export function Tabs({
  items,
  value,
  onChange,
}: {
  items: string[];
  value: string;
  onChange: (s: string) => void;
}) {
  return (
    <div className="tabs">
      {items.map((t) => (
        <button
          key={t}
          className={value === t ? "sel" : ""}
          onClick={() => onChange(t)}
        >
          {t}
        </button>
      ))}
    </div>
  );
}
export function DialogView({
  dialog,
  close,
}: {
  dialog: Dialog;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog-inner">
        <div className="panel-head">
          <h2>{dialog.title}</h2>
          <button className="icon" aria-label="Close dialog" onClick={close}>
            <X size={19} />
          </button>
        </div>
        {dialog.content}
      </div>
    </dialog>
  );
}
export function Form({
  fields,
  initial = {},
  submit = "Save",
  onSave,
}: {
  fields: Field[];
  initial?: Record<string, string>;
  submit?: string;
  onSave: (v: Record<string, string>) => void;
}) {
  const { db, me } = useApp();
  const source: Record<string, string> = {
    employee: "Employees",
    department: "Departments",
    designation: "Designations",
    job: "Jobs",
    course: "Courses",
    asset: "Assets",
  };
  const options = (f: Field) =>
    source[f.type || ""]
      ? db[source[f.type!]]
          .filter(
            (r) =>
              (!["Inactive", "Terminated", "Closed"].includes(r.status) ||
                r.name === initial[f.key]) &&
              (f.type !== "asset" || r.status === "Available"),
          )
          .map((r) => ({
            value: ["department", "designation"].includes(f.type!)
              ? r.name
              : r.id,
            name: r.name,
          }))
      : f.options?.map((s) => ({ value: s, name: s }));
  const [v, set] = useState<Record<string, string>>(() =>
    ({...(fields.some(f=>f.key==="location") ? {radius:db.LocationSettings?.[0]?.radius||"50",...initial} : {}),...Object.fromEntries(
      fields.map((f) => [
        f.key,
        initial[f.key] ??
          (f.type === "employee" && f.key === "person"
            ? me
            : f.type === "date"
              ? today()
              : f.type === "month"
                ? today().slice(0, 7)
                : options(f)?.[0]?.value || ""),
      ]),
    )}),
  );
  const [err, error] = useState("");
  const update = (k: string, x: string) => set((a) => ({ ...a, [k]: x }));
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        try {
          const cleaned = Object.fromEntries(
            Object.entries(v).map(([k, x]) => [k, x.trim()]),
          );
          if (
            fields.some(
              (f) =>
                f.type !== "file" &&
                !cleaned[f.key] &&
                !(f.key === "manager" && initial.id && !initial.manager),
            )
          )
            throw Error("Complete the required fields.");
          onSave(cleaned);
        } catch (x) {
          error(String((x as Error).message));
        }
      }}
    >
      {fields.map((f) => {
        const opt = options(f),
          rootManager =
            f.key === "manager" && Boolean(initial.id) && !initial.manager,
          attrs = {
            required: !rootManager,
            value: v[f.key] || "",
            onChange: (
              e: React.ChangeEvent<
                HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
              >,
            ) => update(f.key, e.target.value),
          };
        return (
          <label key={f.key}>
            {f.label}
            {opt ? (
              <select {...attrs}>
                {rootManager && <option value="">No reporting manager</option>}
                {opt.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.name}
                  </option>
                ))}
              </select>
            ) : f.type === "textarea" ? (
              <textarea {...attrs} />
            ) : f.type === "file" ? (
              <input
                type="file"
                accept="image/png,image/jpeg"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (
                    file.size > 250000 ||
                    !["image/png", "image/jpeg"].includes(file.type)
                  ) {
                    error("Choose a PNG or JPEG smaller than 250 KB.");
                    return;
                  }
                  const reader = new FileReader();
                  reader.onload = () => update(f.key, String(reader.result));
                  reader.readAsDataURL(file);
                }}
              />
            ) : (
              <input
                {...attrs}
                type={f.type === "nonnegative" ? "number" : f.type || "text"}
                min={
                  ["nonnegative", "number"].includes(f.type || "")
                    ? f.type === "number"
                      ? 0.01
                      : 0
                    : undefined
                }
                step="any"
              />
            )}
          </label>
        );
      })}
      {fields.some(f=>f.key==="location") && <AssignmentFields db={db} v={v} update={update}/>}
      {err && <p role="alert">{err}</p>}
      <button className="primary" type="submit">
        {submit}
        <ChevronRight size={15} />
      </button>
    </form>
  );
}
export function kv(pairs: [string, string][]) {
  return (
    <dl>
      {pairs.map(([k, v]) => (
        <React.Fragment key={k}>
          <dt>{k}</dt>
          <dd>{v || "—"}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}
export function personRows(db: DB, key: string, role: string, me: string) {
  return role === "Employee" &&
    !["Employees", "Courses", "Jobs", "Holidays", "Payroll"].includes(key)
    ? (db[key] || []).filter((r) => r.person === me)
    : db[key] || [];
}
export function saveCSV(name: string, data: string[][]) {
  const csv = data
    .map((row) =>
      row
        .map(
          (x) =>
            '"' +
            (/^[=+@-]/.test(x) ? "'" : "") +
            x.replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function printable(title: string, body: React.ReactNode) {
  return (
    <div className="print-area">
      <h3>{title}</h3>
      {body}
      <button className="secondary no-print" onClick={() => window.print()}>
        Print
      </button>
    </div>
  );
}
export function recordName(db: DB, k: string, r: Row) {
  return k === "Training"
    ? db.Courses.find((c) => c.id === r.name)?.name || r.name
    : r.name ||
        db.Employees.find((e) => e.id === r.person)?.name ||
        r.month ||
        r.type ||
        r.id;
}
