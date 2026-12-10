import { DB, Row, id, today } from "./catalog";
import { validate } from "./engine";
export function prepareTime(db: DB, r: Row) {
  const project = db.Projects.find((x) => x.id === r.projectId),
    task = db.Tasks.find(
      (x) => x.id === r.taskId && x.projectId === r.projectId,
    );
  if (!project || !task)
    throw Error("Select a project and a task belonging to that project.");
  if (
    !r.date ||
    !r.person ||
    !Number.isFinite(+r.hours) ||
    +r.hours <= 0 ||
    !Number.isFinite(+r.billable) ||
    +r.billable < 0
  )
    throw Error("Enter valid hours, employee and work date.");
  Object.assign(r, {
    project: project.name,
    task: task.name,
    account: project.account || "",
  });
  validate(db, "Timesheets", r);
}
export const customers = [
  "Accounts",
  "Contacts",
  "Leads",
  "Opportunities",
  "Activities",
  "Cases",
  "Quotes",
  "Contracts",
  "Campaigns",
];
export const projectStatus = [
  "Planned",
  "Active",
  "On Hold",
  "Completed",
  "Cancelled",
];
export const taskStatus = [
  "Not Started",
  "In Progress",
  "On Hold",
  "Completed",
  "Cancelled",
];
export const activityTypes = [
  "Note",
  "Phone Call",
  "Email",
  "Task",
  "Meeting",
  "Appointment",
  "Follow-up",
  "Sample Attachment",
  "Status Change",
];
export type BusinessField = {
  key: string;
  label: string;
  type: string;
  options?: string[];
  source?: string;
  required?: boolean;
};
const f = (
  key: string,
  label: string,
  type = "text",
  required = false,
): BusinessField => ({ key, label, type, required });
const link = (
  key: string,
  label: string,
  source: string,
  required = false,
): BusinessField => ({ ...f(key, label, "lookup", required), source });
const choice = (
  key: string,
  label: string,
  options: string[],
): BusinessField => ({ ...f(key, label, "select"), options });
const name = (label: string) => f("name", label, "text", true),
  owner = (label: string) => link("owner", label, "Employees"),
  account = link("account", "Related Account", "Accounts"),
  contact = link("contact", "Related Contact", "Contacts");
const status = (...values: string[]) => ({
  ...choice(
    "status",
    "Status",
    values.length ? values : ["Active", "Inactive"],
  ),
  required: true,
});
const email = f("email", "Email", "email"),
  phone = f("phone", "Phone", "tel"),
  description = f("description", "Description", "textarea");
export const models: Record<string, BusinessField[]> = {
  Accounts: [
    name("Account Name"),
    f("number", "Account Number"),
    f("industry", "Industry"),
    f("website", "Website", "url"),
    email,
    phone,
    owner("Account Owner"),
    f("address", "Address"),
    status(),
  ],
  Contacts: [
    name("Contact Name"),
    account,
    f("designation", "Designation"),
    email,
    phone,
    owner("Contact Owner"),
    status(),
  ],
  Leads: [
    name("Lead Name"),
    f("company", "Company Name"),
    account,
    email,
    phone,
    f("source", "Lead Source"),
    f("service", "Interested Service"),
    owner("Lead Owner"),
    f("followup", "Follow-up Date", "date"),
    status("Open", "Qualified", "Closed"),
  ],
  Opportunities: [
    name("Opportunity Name"),
    account,
    { ...contact, label: "Primary Contact" },
    f("revenue", "Estimated Revenue", "number"),
    choice("stage", "Sales Stage", ["Discover", "Qualify", "Propose", "Close"]),
    f("end", "Expected Close Date", "date"),
    owner("Opportunity Owner"),
    status("Open", "Won", "Lost"),
  ],
  Cases: [
    name("Case Title"),
    f("number", "Case Number"),
    account,
    contact,
    owner("Assigned Employee"),
    choice("priority", "Priority", ["Normal", "High", "Low"]),
    description,
    f("resolution", "Resolution Details", "textarea"),
    status("Open", "In Progress", "Resolved"),
  ],
  Activities: [
    choice("type", "Activity Type", activityTypes),
    name("Subject"),
    description,
    owner("Assigned Employee"),
    status("Open", "Completed"),
  ],
  Projects: [
    name("Project Name"),
    { ...account, label: "Client" },
    owner("Project Manager"),
    link("department", "Department", "Departments"),
    f("start", "Start Date", "date"),
    f("end", "End Date", "date"),
    f("estimated", "Estimated Hours", "number"),
    description,
    status(...projectStatus),
  ],
  Tasks: [
    name("Task Name"),
    link("projectId", "Related Project", "Projects", true),
    owner("Assigned Employee"),
    choice("category", "Task Category", [
      "Requirement Gathering",
      "Development",
      "Configuration",
      "Testing",
      "Bug Fixing",
      "Production Support",
      "Documentation",
      "Deployment",
      "Client Meeting",
      "Internal Meeting",
      "Training",
    ]),
    f("start", "Start Date", "date"),
    f("end", "Due Date", "date"),
    f("estimated", "Estimated Hours", "number"),
    choice("priority", "Priority", ["Normal", "High", "Low"]),
    f("progress", "Completion Percentage", "number"),
    description,
    status(...taskStatus),
  ],
  TeamMembers: [
    link("person", "Employee Name", "Employees", true),
    f("role", "Project Role", "text", true),
    f("date", "Assigned Date", "date"),
    f("allocated", "Allocated Hours", "number"),
    status(),
  ],
  Milestones: [
    name("Milestone Name"),
    f("end", "Target Date", "date"),
    f("completed", "Completion Date", "date"),
    owner("Assigned Owner"),
    f("progress", "Completion Percentage", "number"),
    status("Planned", "Active", "Completed"),
  ],
  ProjectDocuments: [name("Document Name"), description],
};
for (const [k, label] of [
  ["Quotes", "Quote"],
  ["Contracts", "Contract"],
  ["Campaigns", "Campaign"],
])
  models[k] = [
    name(label + " Name"),
    account,
    owner("Owner"),
    f("date", "Date", "date"),
    description,
    status(),
  ];

export function migrateBusiness(db: DB) {
  for (const k of Object.keys(models)) db[k] ??= [];
  if (db.BusinessVersion) return db;
  const projects = new Set(
    [
      "Atlas platform",
      "Customer success",
      "Internal operations",
      ...db.Timesheets.map((r) => r.project),
    ].filter(Boolean),
  );
  for (const project of projects) {
    let p = db.Projects.find((x) => x.name === project);
    if (!p) {
      p = { id: id(), name: project, status: "Active" };
      db.Projects.push(p);
    }
    const entries = db.Timesheets.filter((r) => r.project === project);
    for (const task of new Set(
      [
        "Development",
        "Planning",
        "Review",
        "Delivery",
        ...entries.map((r) => r.task),
      ].filter(Boolean),
    )) {
      let t = db.Tasks.find((x) => x.projectId === p!.id && x.name === task);
      if (!t) {
        t = {
          id: id(),
          name: task,
          projectId: p.id,
          status: "Not Started",
          progress: "0",
        };
        db.Tasks.push(t);
      }
      for (const r of entries.filter((r) => r.task === task)) {
        r.taskId ??= t.id;
        r.projectId ??= p.id;
      }
    }
  }
  db.BusinessVersion = [{ id: "1" }];
  return db;
}
export function projectProgress(tasks: Row[]) {
  const active = tasks.filter((t) => t.status !== "Cancelled");
  return active.length
    ? Math.round(
        active.reduce(
          (n, t) =>
            n + (t.status === "Completed" ? 100 : Number(t.progress) || 0),
          0,
        ) / active.length,
      )
    : 0;
}
export function actualHours(entries: Row[], key: string, id: string) {
  return entries
    .filter((r) => r[key] === id && r.status === "Approved")
    .reduce((sum, r) => sum + Number(r.hours), 0);
}
export function logActivity(
  db: DB,
  kind: string,
  ref: string,
  subject: string,
  me: string,
  type = "Status Change",
  description = "",
) {
  db.Activities.unshift({
    id: id(),
    relatedType: kind,
    relatedId: ref,
    type,
    name: subject,
    description,
    createdBy: me,
    created: new Date().toISOString(),
    owner: me,
    status: "Completed",
    date: today(),
  });
}
export function resolveField(db: DB, r: Row, f: BusinessField) {
  return f.source
    ? db[f.source]?.find((x) => x.id === r[f.key])?.name || r[f.key] || ""
    : r[f.key] || "";
}
