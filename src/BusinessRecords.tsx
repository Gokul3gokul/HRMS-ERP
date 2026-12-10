import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Calendar,
  CheckSquare,
  Clipboard,
  FileText,
  Mail,
  MessageSquare,
  Paperclip,
  Phone,
  Users,
} from "lucide-react";
import { Row, id, today, isHR, path, visibleMenus } from "./catalog";
import {
  models,
  resolveField,
  customers,
  activityTypes,
  projectProgress,
  actualHours,
  logActivity,
  taskStatus,
} from "./business";
import { Panel, Tabs, Badge, Empty, useApp, personRows } from "./ui";
import { RecordGrid, GridTabs } from "./RecordGrid";
import { useFormLayout } from "./FormLayout";
import { useEditor } from "./records";

const projectPath = "/project-management";
const route = (k: string, r?: Row) =>
  k === "Tasks"
    ? projectPath + "/task/" + (r?.id || "new")
    : (k === "Projects" ? projectPath : path(k)) + (r ? "/" + r.id : "");
const projectTabs = [
  "Overview",
  "Tasks",
  "Team Members",
  "Timesheets",
  "Milestones",
  "Documents",
  "Timeline",
  "Related Records",
];
const entityFor = (tab: string) =>
  ({ "Team Members": "TeamMembers", Documents: "ProjectDocuments" })[tab] ||
  tab;
function canWrite(role: string, k: string, r: Row, me: string) {
  return (
    isHR(role) ||
    role === "Manager" ||
    (role === "Employee" &&
      (k === "Activities" || (k === "Tasks" && r.owner === me)))
  );
}
function labelFor(k: string) {
  return (
    {
      Activities: "Activity",
      Opportunities: "Opportunity",
      Cases: "Case",
      Milestones: "Milestone",
      TeamMembers: "Team Member",
      ProjectDocuments: "Document",
    }[k] || k.replace(/s$/, "")
  );
}
function enriched(db: ReturnType<typeof useApp>["db"], k: string, r: Row): Row {
  const out = { ...r };
  for (const f of models[k]) if (f.source) out[f.key] = resolveField(db, r, f);
  if (k === "Projects")
    out.progress = String(
      projectProgress(db.Tasks.filter((t) => t.projectId === r.id)),
    );
  if (k === "Projects" || k === "Tasks")
    out.actual = String(
      actualHours(
        db.Timesheets,
        k === "Projects" ? "projectId" : "taskId",
        r.id,
      ),
    );
  if (k === "Activities") {
    out.related =
      db[r.relatedType]?.find((x) => x.id === r.relatedId)?.name || r.relatedId;
    out.createdBy =
      db.Employees.find((x) => x.id === r.createdBy)?.name || r.createdBy;
  }
  if (k === "TeamMembers")
    out.department = db.Employees.find((x) => x.id === r.person)?.dept || "";
  return out;
}
function BusinessList({
  kind,
  rows,
  systems,
  tabs,
  open,
}: {
  kind: string;
  rows: Row[];
  tabs?: GridTabs;
  systems?: Record<string, (r: Row) => boolean>;
  open?: (r: Row) => void;
}) {
  const { db } = useApp(),
    nav = useNavigate();
  const fields = models[kind].map((f) => ({
    key: f.key,
    label: f.label,
    type: ["number", "date"].includes(f.type) ? f.type : "text",
  }));
  if (kind === "Projects")
    fields.push({
      key: "progress",
      label: "Project Progress (%)",
      type: "number",
    });
  if (["Projects", "Tasks"].includes(kind))
    fields.push({ key: "actual", label: "Actual Hours", type: "number" });
  if (kind === "Activities")
    fields.push(
      { key: "related", label: "Related Record", type: "text" },
      { key: "createdBy", label: "Created By", type: "text" },
      { key: "created", label: "Created", type: "text" },
    );
  if (kind === "TeamMembers")
    fields.push({ key: "department", label: "Department", type: "text" });
  const defaults =
    kind === "Projects"
      ? ["name", "account", "owner", "start", "end", "progress", "status"]
      : kind === "Activities"
        ? ["name", "type", "related", "owner", "status"]
        : fields
            .map((f) => f.key)
            .filter(
              (k) => !["description", "resolution", "address"].includes(k),
            )
            .slice(0, 8);
  return (
    <RecordGrid
      key={kind}
      name={kind}
      fields={fields}
      defaults={defaults}
      rows={rows.map((r) => enriched(db, kind, r))}
      systems={systems}
      tabs={tabs}
      open={(r) =>
        open ? open(rows.find((x) => x.id === r.id)!) : nav(route(kind, r))
      }
    />
  );
}
export function BusinessPage({
  kind,
  legacyTasks = false,
}: {
  kind: string;
  legacyTasks?: boolean;
}) {
  const { db, me, role } = useApp(),
    nav = useNavigate(),
    [q, Q] = useSearchParams();
  const project = kind === "Projects",
    tabs = [
      "All Projects",
      "My Projects",
      "Active Projects",
      "Completed Projects",
      "All Tasks",
      "My Tasks",
    ];
  const tab = q.get("view") || (legacyTasks ? "All Tasks" : "All Projects"),
    tasks = project && tab.endsWith("Tasks"),
    k = tasks ? "Tasks" : kind;
  const allowed = visibleMenus(db, role);
  const rows = db[k].filter(
    (r) =>
      k !== "Activities" ||
      !r.relatedType ||
      allowed.includes(
        ["Tasks", "Projects"].includes(r.relatedType)
          ? "Project Management"
          : r.relatedType,
      ),
  );
  const mine = new Set(
    db.Projects.filter(
      (p) =>
        p.owner === me ||
        db.TeamMembers.some((m) => m.projectId === p.id && m.person === me) ||
        db.Tasks.some((t) => t.projectId === p.id && t.owner === me),
    ).map((p) => p.id),
  );
  const systems: Record<string, (r: Row) => boolean> = tasks
    ? {
        "All Tasks": () => true,
        "My Tasks": (r) => db.Tasks.find((t) => t.id === r.id)?.owner === me,
      }
    : {
        "All Projects": () => true,
        "My Projects": (r) => mine.has(r.id),
        "Active Projects": (r) => r.status === "Active",
        "Completed Projects": (r) => r.status === "Completed",
      };
  const gridTabs: GridTabs = {
    initial: q.get("view") && Object.hasOwn(systems, tab) ? tab : undefined,
    render: (base, select) => (
      <Tabs
        items={tabs}
        value={base}
        onChange={(s) =>
          Object.hasOwn(systems, s) ? select(s) : Q({ view: s })
        }
      />
    ),
  };
  return (
    <>
      <div className="page-title">
        <h1>{project ? "Project Management" : kind}</h1>
        <div className="buttons">
          {canWrite(role, kind, { id: "" }, me) && (
            <button
              className="primary"
              onClick={() => nav(route(kind, { id: "new" }))}
            >
              New {labelFor(kind)}
            </button>
          )}
          {tasks && canWrite(role, k, { id: "" }, me) && (
            <button onClick={() => nav(route(k))}>New Task</button>
          )}
        </div>
      </div>
      <Panel title={k}>
        <BusinessList
          kind={k}
          rows={rows}
          systems={project ? systems : undefined}
          tabs={project ? gridTabs : undefined}
        />
      </Panel>
    </>
  );
}
function Timeline({ kind, record }: { kind: string; record: Row }) {
  const { db, role, me, change, modal } = useApp(),
    [search, S] = useState(""),
    [type, T] = useState(""),
    [date, D] = useState(""),
    [old, O] = useState(false);
  const icons = [
    FileText,
    Phone,
    Mail,
    CheckSquare,
    Users,
    Calendar,
    Clipboard,
    Paperclip,
    MessageSquare,
  ];
  const rows = db.Activities.filter(
    (a) =>
      a.relatedType === kind &&
      a.relatedId === record.id &&
      (!type || a.type === type) &&
      (!date || today(new Date(a.created)) === date) &&
      [a.name, a.description]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  ).sort(
    (a, b) => (a.created || "").localeCompare(b.created || "") * (old ? 1 : -1),
  );
  const edit = (activity?: Row, t = "Note") =>
    modal({
      title: activity ? "Edit Activity" : "Add " + t,
      content: (
        <BusinessForm
          kind="Activities"
          record={activity}
          initial={{ type: t, relatedType: kind, relatedId: record.id }}
          done={() => modal(null)}
        />
      ),
    });
  return (
    <section>
      <h3>Timeline</h3>
      <div className="buttons">
        {canWrite(role, "Activities", record, me) &&
          activityTypes
            .filter((t) => t !== "Status Change")
            .map((t) => (
              <button
                key={t}
                className="secondary"
                onClick={() => edit(undefined, t)}
              >
                {kind === "Tasks" && t === "Note"
                  ? "Add Task Comment"
                  : "Add " + t}
              </button>
            ))}
      </div>
      <div className="table-tools">
        <input
          placeholder="Search timeline"
          value={search}
          onChange={(e) => S(e.target.value)}
        />
        <select
          aria-label="Activity type"
          value={type}
          onChange={(e) => T(e.target.value)}
        >
          <option value="">All types</option>
          {activityTypes.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <input
          aria-label="Activity date"
          type="date"
          value={date}
          onChange={(e) => D(e.target.value)}
        />
        <button onClick={() => O(!old)}>
          {old ? "Oldest first" : "Newest first"}
        </button>
      </div>
      {rows.map((a) => {
        const Icon = icons[activityTypes.indexOf(a.type)] || FileText;
        const person = (key: string) =>
          db.Employees.find((x) => x.id === key)?.name || key;
        return (
          <details className="crm-entry" key={a.id}>
            <summary>
              <Icon size={15} /> {a.type} · {a.name} <Badge s={a.status} />
            </summary>
            <p>{a.description}</p>
            <SampleFile name={a.attachment} />
            <small>
              {person(a.createdBy)} · {new Date(a.created).toLocaleString()}{" "}
              {a.owner && " · Assigned to " + person(a.owner)}
            </small>
            {canWrite(role, "Activities", a, me) && (
              <div className="buttons">
                <button onClick={() => edit(a)}>Edit Activity</button>
                {a.status !== "Completed" && (
                  <button
                    onClick={() =>
                      change("Completed " + a.name, (d) => {
                        d.Activities.find((x) => x.id === a.id)!.status =
                          "Completed";
                      })
                    }
                  >
                    Mark Completed
                  </button>
                )}
              </div>
            )}
          </details>
        );
      })}
      {!rows.length && <Empty text="No timeline activities match." />}
    </section>
  );
}
const samples: Record<string, string> = {
  "Meeting notes.txt":
    "QubeSpace LLP fictional meeting notes\nReviewed demonstration requirements and assigned the next follow-up.",
  "Project brief.txt":
    "QubeSpace LLP fictional project brief\nScope: demonstrate project planning, assignment and time reporting.",
};
function SampleFile({ name }: { name?: string }) {
  return name && Object.hasOwn(samples, name) ? (
    <a
      download={name}
      href={
        "data:text/plain;charset=utf-8," + encodeURIComponent(samples[name])
      }
    >
      Download {name}
    </a>
  ) : null;
}
function formSections(kind: string) {
  const fields = models[kind];
  return {
    General: fields
      .filter((f) => !["description", "status", "resolution"].includes(f.key))
      .map((f) => f.key),
    Details: fields
      .filter((f) => ["description", "status", "resolution"].includes(f.key))
      .map((f) => f.key),
  };
}
function BusinessForm({
  kind,
  record,
  initial = {},
  done,
}: {
  kind: string;
  record?: Row;
  initial?: Record<string, string>;
  done: (r?: Row, close?: boolean) => void;
}) {
  const { db, role, me, change } = useApp(),
    fs = models[kind],
    base = Object.fromEntries(
      fs.map((f) => [f.key, f.options?.[0] || (f.key === "owner" ? me : "")]),
    );
  const [v, V] = useState<Row>(() => ({
      ...base,
      id: id(),
      ...initial,
      ...record,
    })),
    [tab, T] = useState("");
  const sections = formSections(kind);
  const layout = useFormLayout(kind, fs, sections),
    tabs = Object.keys(layout.sections),
    active = tabs.includes(tab) ? tab : tabs[0];
  if (!canWrite(role, kind, record || { id: "" }, me))
    return <Empty text="Read-only access." />;
  function save(close: boolean) {
    if (
      change((record ? "Updated " : "Created ") + labelFor(kind), (d) => {
        const existing = d[kind].find((x) => x.id === v.id);
        if (record && (!existing || !canWrite(role, kind, existing, me)))
          throw Error("Record unavailable.");
        const r = {
          ...existing,
          ...Object.fromEntries(
            Object.entries(v).filter(
              ([k, val]) => !record || record[k] !== val,
            ),
          ),
          id: v.id,
        } as Row;
        if (kind === "Activities" && r.type !== "Sample Attachment")
          delete r.attachment;
        if (
          r.type === "Sample Attachment" &&
          !Object.hasOwn(samples, r.attachment || "")
        )
          throw Error("Select a sample attachment.");
        if (r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email))
          throw Error("Enter a valid email address.");
        if (
          r.account &&
          r.contact &&
          d.Contacts.find((c) => c.id === r.contact)?.account !== r.account
        )
          throw Error("Choose a contact belonging to the related account.");
        for (const f of fs) {
          if (f.required && !r[f.key]?.trim())
            throw Error(f.label + " is required.");
          if (
            f.source &&
            r[f.key] &&
            !d[f.source].some((x) => x.id === r[f.key])
          )
            throw Error("Select a valid " + f.label);
          if (
            f.type === "number" &&
            r[f.key] &&
            (!Number.isFinite(+r[f.key]) ||
              +r[f.key] < 0 ||
              (f.key === "progress" && +r[f.key] > 100))
          )
            throw Error("Check " + f.label);
        }
        if (r.start && r.end && r.end < r.start)
          throw Error("End date must follow the start date.");
        if (["Accounts", "Cases"].includes(kind) && !r.number)
          r.number =
            (kind === "Cases" ? "CASE-" : "ACC-") +
            r.id.slice(0, 8).toUpperCase();
        if (kind === "Tasks" && r.status === "Completed") r.progress = "100";
        if (
          kind === "TeamMembers" &&
          d.TeamMembers.some(
            (m) =>
              m.id !== r.id &&
              m.projectId === r.projectId &&
              m.person === r.person,
          )
        )
          throw Error("Employee already assigned.");
        if (
          kind === "Activities" &&
          r.relatedType &&
          !d[r.relatedType]?.some((x) => x.id === r.relatedId)
        )
          throw Error("Select a valid related record.");
        if (kind === "Activities") {
          r.created ??= new Date().toISOString();
          r.createdBy ??= me;
        }
        if (kind === "TeamMembers" || kind === "Milestones" || kind === "Tasks")
          logActivity(
            d,
            "Projects",
            r.projectId,
            labelFor(kind) + " " + (existing ? "updated" : "added"),
            me,
            "Note",
            r.name || r.role,
          );
        if (existing && r.owner !== existing.owner && r.owner)
          logActivity(
            d,
            kind,
            r.id,
            "Assigned to " +
              (d.Employees.find((e) => e.id === r.owner)?.name || r.owner),
            me,
            "Note",
          );
        if (existing && existing.status !== r.status && kind !== "Activities")
          logActivity(d, kind, r.id, "Status changed to " + r.status, me);
        if (existing) Object.assign(existing, r);
        else d[kind].unshift(r);
      })
    )
      done(v, close);
  }
  return (
    <>
      <div className="buttons">{layout.controls}</div>
      <Tabs items={tabs} value={active} onChange={T} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(
            (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
              "close",
          );
        }}
      >
        <div className="crm-fields">
          {(layout.sections[active] || []).map((key) => {
            const f = fs.find((x) => x.key === key)!;
            const attrs = {
              value: v[key] || "",
              disabled:
                !!layout.setting(key)?.locked ||
                (role === "Employee" &&
                  kind === "Tasks" &&
                  ["owner", "projectId"].includes(key)),
              required: f.required,
              onChange: (
                e: React.ChangeEvent<
                  HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
                >,
              ) =>
                V({
                  ...v,
                  ...(key === "account" && v.contact ? { contact: "" } : {}),
                  [key]: e.target.value,
                }),
            };
            return (
              <label
                key={key}
                className={layout.setting(key)?.wide ? "crm-wide" : ""}
              >
                {f.label}
                {f.source || f.options ? (
                  <select {...attrs}>
                    <option value="">Select</option>
                    {f.source
                      ? db[f.source]
                          .filter(
                            (r) =>
                              !r.deleted &&
                              (key !== "contact" ||
                                !v.account ||
                                r.account === v.account),
                          )
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))
                      : f.options?.map((o) => <option key={o}>{o}</option>)}
                  </select>
                ) : f.type === "textarea" ? (
                  <textarea {...attrs} />
                ) : (
                  <input
                    {...attrs}
                    type={f.type}
                    min={f.type === "number" ? 0 : undefined}
                    max={key === "progress" ? 100 : undefined}
                    step="any"
                  />
                )}
              </label>
            );
          })}
        </div>
        {(v.type === "Sample Attachment" || kind === "ProjectDocuments") && (
          <label>
            Sample attachment
            <select
              value={v.attachment || ""}
              required={v.type === "Sample Attachment"}
              onChange={(e) => V({ ...v, attachment: e.target.value })}
            >
              <option value="">Select sample file</option>
              {Object.keys(samples).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            <SampleFile name={v.attachment} />
          </label>
        )}
        {kind === "Activities" && !initial.relatedId && (
          <div className="crm-section">
            <label>
              Related record type{" "}
              <select
                value={v.relatedType || ""}
                onChange={(e) =>
                  V({ ...v, relatedType: e.target.value, relatedId: "" })
                }
              >
                <option value="">None</option>
                {[
                  ...customers.filter((k) => k !== "Activities"),
                  "Projects",
                  "Tasks",
                ]
                  .filter((k) =>
                    visibleMenus(db, role).includes(
                      ["Projects", "Tasks"].includes(k)
                        ? "Project Management"
                        : k,
                    ),
                  )
                  .map((k) => (
                    <option key={k}>{k}</option>
                  ))}
              </select>
            </label>
            {v.relatedType && (
              <select
                required
                value={v.relatedId || ""}
                onChange={(e) => V({ ...v, relatedId: e.target.value })}
              >
                <option value="">Select record</option>
                {db[v.relatedType]?.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
        <div className="buttons">
          <button className="primary">Save</button>
          <button type="submit" value="close">
            Save and Close
          </button>
          <button type="button" onClick={() => done()}>
            Cancel
          </button>
        </div>
      </form>
    </>
  );
}
export function BusinessRecord({ kind }: { kind: string }) {
  const { db, role, me, modal, change } = useApp(),
    nav = useNavigate(),
    { rid } = useParams(),
    [q, Q] = useSearchParams(),
    [editing, E] = useState(false),
    [kanban, K] = useState(false),
    editor = useEditor();
  const layout = useFormLayout(kind, models[kind], formSections(kind));
  const r = db[kind].find((x) => x.id === rid),
    project = kind === "Projects",
    task = kind === "Tasks",
    list = task ? projectPath + "?view=All+Tasks" : route(kind);
  const tabs = project
      ? projectTabs.filter(
          (t) =>
            t !== "Timesheets" || visibleMenus(db, role).includes("Timesheets"),
        )
      : kind === "Activities"
        ? ["General"]
        : ["General", "Timeline", "Related Records"],
    tab = tabs.includes(q.get("tab") || "") ? q.get("tab")! : tabs[0];
  const go = (k: string, x: Row) => nav(route(k, x));
  if (
    kind === "Activities" &&
    r?.relatedType &&
    !visibleMenus(db, role).includes(
      ["Projects", "Tasks"].includes(r.relatedType)
        ? "Project Management"
        : r.relatedType,
    )
  )
    return <Empty text="Record unavailable." />;
  if (!r && rid !== "new") return <Empty text="Record unavailable." />;
  const write = canWrite(role, kind, r || { id: "" }, me),
    manageProject = isHR(role) || role === "Manager";
  if (editing || !r)
    return (
      <Panel title={(r ? "Edit " : "New ") + labelFor(kind)}>
        <BusinessForm
          kind={kind}
          record={r}
          initial={q.get("project") ? { projectId: q.get("project")! } : {}}
          done={(x, close) => {
            E(false);
            nav(close || (!x && !r) ? list : route(kind, x || r));
          }}
        />
      </Panel>
    );
  const data = enriched(db, kind, r),
    children = (k: string) =>
      (k === "Timesheets" ? personRows(db, k, role, me) : db[k]).filter(
        (x) => x.projectId === r.id,
      ),
    timeline = <Timeline kind={kind} record={r} />;
  const canOpen = (k: string) =>
    visibleMenus(db, role).includes(
      [
        "Tasks",
        "Projects",
        "TeamMembers",
        "Milestones",
        "ProjectDocuments",
      ].includes(k)
        ? "Project Management"
        : k,
    );
  const childForm = (k: string, x?: Row) =>
    modal({
      title: (x ? "Edit " : "Add ") + labelFor(k),
      content:
        x && !manageProject ? (
          <div className="crm-fields">
            <SampleFile name={x.attachment} />
            {models[k].map((f) => (
              <div key={f.key}>
                <small>{f.label}</small>
                <p>{resolveField(db, x, f) || "—"}</p>
              </div>
            ))}
          </div>
        ) : (
          <BusinessForm
            kind={k}
            record={x}
            initial={{ projectId: r.id }}
            done={() => modal(null)}
          />
        ),
    });
  const related = () => {
    const keys = project
      ? [
          "Accounts",
          "Tasks",
          "TeamMembers",
          "Timesheets",
          "Milestones",
          "ProjectDocuments",
        ]
      : kind === "Accounts"
        ? [
            "Contacts",
            "Leads",
            "Opportunities",
            "Cases",
            "Activities",
            "Projects",
            "Quotes",
            "Contracts",
          ]
        : ["Activities"];
    return keys.filter(canOpen).map((k) => {
      const rows = (
        k === "Timesheets" ? personRows(db, k, role, me) : db[k]
      ).filter((x) =>
        project
          ? k === "Accounts"
            ? x.id === r.account
            : x.projectId === r.id
          : k === "Activities"
            ? x.relatedType === kind && x.relatedId === r.id
            : x.account === r.id,
      );
      return (
        <section key={k}>
          <h3>{k}</h3>
          {rows.length ? (
            rows.map((x) => (
              <div key={x.id}>
                {[
                  "TeamMembers",
                  "Timesheets",
                  "Milestones",
                  "ProjectDocuments",
                ].includes(k) ? (
                  <button
                    onClick={() =>
                      Q({
                        tab:
                          {
                            TeamMembers: "Team Members",
                            ProjectDocuments: "Documents",
                          }[k] || k,
                      })
                    }
                  >
                    {x.name || x.date || x.role}
                  </button>
                ) : (
                  <button onClick={() => go(k, x)}>{x.name}</button>
                )}
              </div>
            ))
          ) : (
            <small>No related records</small>
          )}
        </section>
      );
    });
  };
  const assign = () =>
    modal({
      title: "Assign " + labelFor(kind),
      content: (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const owner = String(new FormData(e.currentTarget).get("owner"));
            if (
              change("Assigned " + r.name, (d) => {
                const row = d[kind].find((x) => x.id === r.id)!;
                row.owner = owner;
                logActivity(
                  d,
                  kind,
                  r.id,
                  "Assigned to " +
                    d.Employees.find((e) => e.id === owner)!.name,
                  me,
                  "Note",
                );
                if (task)
                  logActivity(
                    d,
                    "Projects",
                    row.projectId,
                    "Task assignment · " + row.name,
                    me,
                    "Note",
                  );
              })
            )
              modal(null);
          }}
        >
          <label>
            Assigned employee
            <select name="owner" defaultValue={r.owner} required>
              {db.Employees.filter(
                (e) => !e.deleted && e.status === "Active",
              ).map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          <button className="primary">Save assignment</button>
        </form>
      ),
    });
  const logTime = () =>
    editor("Timesheets", undefined, {
      projectId: task ? r.projectId : r.id,
      taskId: task ? r.id : "",
      person: me,
    });
  return (
    <>
      <button className="secondary" onClick={() => nav(list)}>
        Back to List
      </button>
      <div className="page-title">
        <div>
          <h1>{r.name}</h1>
          <small>
            {r.id} · {data.owner}{" "}
          </small>
          <Badge s={r.status} />
        </div>
        <div className="buttons">
          <button onClick={() => window.location.reload()}>Refresh</button>
          {write && (
            <>
              <button onClick={() => E(true)}>Edit</button>
              {manageProject && models[kind].some((f) => f.key === "owner") && (
                <button onClick={assign}>Assign</button>
              )}
              {manageProject && (
                <button onClick={() => nav(route(kind, { id: "new" }))}>
                  New
                </button>
              )}
              {models[kind]
                .find((f) => f.key === "status")
                ?.options?.includes("Inactive") && (
                <button
                  onClick={() =>
                    change("Changed " + r.name + " status", (d) => {
                      const row = d[kind].find((x) => x.id === r.id)!;
                      row.status =
                        row.status === "Active" ? "Inactive" : "Active";
                      logActivity(d, kind, r.id, row.status, me);
                    })
                  }
                >
                  {r.status === "Active" ? "Deactivate" : "Activate"}
                </button>
              )}
            </>
          )}
          {(task || project) &&
            visibleMenus(db, role).includes("Timesheets") && (
              <button onClick={logTime}>Log Timesheet</button>
            )}
        </div>
      </div>
      <Tabs items={tabs} value={tab} onChange={(s) => Q({ tab: s })} />
      <Panel title={tab}>
        {tab === "Timeline" ? (
          timeline
        ) : tab === "Related Records" ? (
          related()
        ) : tab === "Overview" || tab === "General" ? (
          <div className={kind === "Activities" ? "" : "crm-split"}>
            <div>
              {Object.entries(layout.sections).map(([section, keys]) => (
                <section key={section}>
                  <h3>{section}</h3>
                  <div className="crm-fields">
                    {keys.map((key) => (
                      <div
                        className={layout.setting(key)?.wide ? "crm-wide" : ""}
                        key={key}
                      >
                        <small>
                          {models[kind].find((f) => f.key === key)?.label}
                        </small>
                        <p>{data[key] || "—"}</p>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
              {(project || task) && <div>Actual Hours · {data.actual}</div>}
              {project && <div>Completion · {data.progress}%</div>}
              {kind === "Activities" && (
                <div>
                  {data.related} · {data.createdBy} · {data.created}{" "}
                  <SampleFile name={r.attachment} />
                </div>
              )}
            </div>
            {kind !== "Activities" && timeline}
          </div>
        ) : tab === "Timesheets" ? (
          <>
            <button onClick={logTime}>Log Timesheet</button>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {["Employee", "Task", "Date", "Hours", "Status"].map(
                      (s) => (
                        <th key={s}>{s}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {children("Timesheets").map((x) => (
                    <tr key={x.id}>
                      <td>
                        {db.Employees.find((e) => e.id === x.person)?.name}
                      </td>
                      <td>{x.task}</td>
                      <td>{x.date}</td>
                      <td>{x.hours}</td>
                      <td>{x.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            <div className="buttons">
              {manageProject && (
                <button
                  onClick={() =>
                    tab === "Tasks"
                      ? nav(projectPath + "/task/new?project=" + r.id)
                      : childForm(entityFor(tab))
                  }
                >
                  Add {labelFor(entityFor(tab))}
                </button>
              )}
              {tab === "Tasks" && (
                <button onClick={() => K(!kanban)}>
                  {kanban ? "Grid View" : "Kanban View"}
                </button>
              )}
            </div>
            {tab === "Tasks" && kanban ? (
              <div className="crm-kanban">
                {taskStatus.map((s) => (
                  <section key={s}>
                    <h3>{s}</h3>
                    {children("Tasks")
                      .filter((t) => t.status === s)
                      .map((t) => (
                        <button key={t.id} onClick={() => go("Tasks", t)}>
                          {t.name} · {t.progress || 0}%
                        </button>
                      ))}
                  </section>
                ))}
              </div>
            ) : (
              <BusinessList
                kind={entityFor(tab)}
                rows={children(entityFor(tab))}
                open={(x) =>
                  tab === "Tasks"
                    ? go("Tasks", x)
                    : childForm(entityFor(tab), x)
                }
              />
            )}
          </>
        )}
      </Panel>
    </>
  );
}
