export type Row = { id: string; [key: string]: string };
export type DB = Record<string, Row[]>;
export const roles = [
  "Super Admin",
  "HR Admin",
  "Manager",
  "Employee",
  "Finance Admin",
  "Recruiter",
  "CEO / Management",
];
export const departments = [
  "Azure",
  "Data Processing",
  "Dynamics",
  "Jr Business Manager",
  "Network Engineering",
  "Power BI",
  "SSRS",
  "Technical",
];
export const locations = ["Office", "Work from home", "Field", "Hybrid"];
export const stages = [
  "Applied",
  "Screening",
  "Interview",
  "Selected",
  "Offered",
  "Hired",
];
export const checks = [
  "Joining documents",
  "Identity verified",
  "Equipment allocated",
  "Orientation completed",
];
export const shifts = ["General", "Morning", "Evening", "Night"];
export const policies = ["Casual", "Sick", "Earned", "Unpaid"];
export const workspacePages = ["Office & Work Locations","Location History","Kiosk Devices","Settings"];
const workspaceRoutes = ["office-location","location-history","kiosk-devices","settings"];
export const groups: Record<string, string[]> = {
  Overview: ["Dashboard"],
  Workforce: ["Employees", "Attendance", "Leave", "Timesheets", "Shifts"],
  "People operations": [
    "Recruitment",
    "Onboarding",
    "Performance",
    "Training",
    "Exit",
  ],
  "Finance & support": ["Payroll", "Expenses", "Assets", "Help desk"],
  Organization: ["Reports", "Administration"],
  Workspace: workspacePages,
  "Customer Management": [
    "Accounts",
    "Contacts",
    "Leads",
    "Opportunities",
    "Activities",
    "Cases",
    "Quotes",
    "Contracts",
    "Campaigns",
  ],
  "Project Operations": ["Project Management"],
};
export const path = (s: string) => workspacePages.includes(s) ? "/workspace/"+workspaceRoutes[workspacePages.indexOf(s)] : "/" + s.toLowerCase().replaceAll(" ", "-");
const access: Record<string, string[]> = {
  Manager: [
    ...groups["Customer Management"],
    "Project Management",
    ...workspacePages.slice(0, 2),
    "Dashboard",
    "Employees",
    "Attendance",
    "Leave",
    "Timesheets",
    "Shifts",
    "Performance",
    "Expenses",
    "Assets",
    "Training",
    "Help desk",
    "Exit",
    "Reports",
  ],
  Employee: [
    "Project Management",
    "Activities",
    ...workspacePages.slice(0, 2),
    "Dashboard",
    "Employees",
    "Attendance",
    "Leave",
    "Timesheets",
    "Shifts",
    "Payroll",
    "Expenses",
    "Assets",
    "Training",
    "Performance",
    "Help desk",
    "Exit",
  ],
  "Finance Admin": ["Dashboard", "Payroll", "Expenses", "Reports", "Help desk"],
  Recruiter: [
    "Dashboard",
    "Recruitment",
    "Onboarding",
    "Employees",
    "Help desk",
  ],
  "CEO / Management": [
    "Dashboard",
    "Employees",
    "Reports",
    "Performance",
    "Payroll",
  ],
};
export function menus(role: string) {
  return access[role] || Object.values(groups).flat();
}
export const isHR = (role: string) =>
  ["Super Admin", "HR Admin"].includes(role);
export const today = (d = new Date()) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
export function offset(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return today(d);
}
export const money = (s: number | string) =>
  "₹" + Number(s).toLocaleString("en-IN", { maximumFractionDigits: 0 });
export const fmt = (s: string) =>
  s
    ? new Date(s.slice(0, 10) + "T12:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      })
    : "—";
export const id = () => crypto.randomUUID();
export type Field = {
  key: string;
  label: string;
  type?: string;
  options?: string[];
};
const f = (
  key: string,
  label: string,
  type = "text",
  options?: string[],
): Field => ({ key, label, type, options });
export const person = f("person", "Employee", "employee"),
  dept = f("dept", "Department", "department"),
  date = f("date", "Date", "date"),
  note = f("note", "Details", "textarea");
export const pick = (key: string, label: string, options: string[]) =>
  f(key, label, "select", options);
export const schema: Record<
  string,
  { title: string; fields: Field[]; cols: string[]; status: string }
> = {};
function define(
  k: string,
  title: string,
  fields: Field[],
  cols: string[],
  status = "Active",
) {
  schema[k] = { title, fields, cols, status };
}
define(
  "Employees",
  "employee",
  [
    f("name", "Full name"),
    f("email", "Work email", "email"),
    dept,
    f("title", "Designation", "designation"),
    f("manager", "Manager", "employee"),
    f("date", "Joining date", "date"),
    f("salary", "Monthly basic salary", "number"),
    f("birthday", "Birthday", "date"),
    pick("location", "Work location", locations),
  ],
  ["name", "dept", "title", "date", "status"],
);
define(
  "Leave",
  "leave request",
  [
    person,
    pick("type", "Leave type", policies),
    pick("duration", "Duration", ["Full day", "Half day"]),
    f("date", "Start date", "date"),
    f("end", "End date", "date"),
    note,
  ],
  ["person", "type", "date", "end", "status"],
  "Pending",
);
define(
  "Attendance",
  "correction",
  [
    person,
    date,
    f("start", "Check-in", "time"),
    f("end", "Check-out", "time"),
    note,
  ],
  ["person", "date", "start", "end", "status"],
  "Pending correction",
);
define(
  "Timesheets",
  "timesheet",
  [
    person,
    date,
    pick("project", "Project", [
      "Atlas platform",
      "Customer success",
      "Internal operations",
    ]),
    pick("task", "Task", ["Development", "Planning", "Review", "Delivery"]),
    f("hours", "Working hours", "number"),
    f("billable", "Billable hours", "nonnegative"),
  ],
  ["person", "project", "date", "hours", "billable", "status"],
  "Draft",
);
define(
  "Shifts",
  "shift allocation",
  [
    person,
    date,
    pick("type", "Shift", shifts),
    f("overtime", "Overtime hours", "nonnegative"),
  ],
  ["person", "date", "type", "overtime", "status"],
  "Assigned",
);
define(
  "Expenses",
  "expense claim",
  [
    person,
    pick("type", "Category", ["Travel", "Food", "Accommodation", "Other"]),
    date,
    f("amount", "Amount (INR)", "number"),
    note,
    f("receipt", "Receipt (optional)", "file"),
  ],
  ["person", "type", "amount", "date", "status"],
  "Manager review",
);
define(
  "Jobs",
  "job opening",
  [f("name", "Position"), dept, f("count", "Open positions", "number")],
  ["name", "dept", "count", "status"],
  "Open",
);
define(
  "Recruitment",
  "candidate",
  [
    f("name", "Candidate name"),
    f("email", "Email", "email"),
    f("job", "Job opening", "job"),
    f("note", "Resume summary", "textarea"),
  ],
  ["name", "job", "email", "status"],
  "Applied",
);
define(
  "Onboarding",
  "onboarding record",
  [
    f("name", "New hire"),
    f("email", "Email", "email"),
    dept,
    f("manager", "Reporting manager", "employee"),
    f("date", "Joining date", "date"),
  ],
  ["name", "dept", "date", "status"],
  "In progress",
);
define(
  "Performance",
  "performance goal",
  [person, f("name", "Goal"), f("kpi", "Success metric"), date],
  ["person", "name", "kpi", "rating", "status"],
  "Goal set",
);
define(
  "Assets",
  "asset",
  [
    f("name", "Asset tag"),
    pick("type", "Category", ["Laptop", "Mobile", "Monitor", "ID card"]),
    f("note", "Model / details"),
  ],
  ["name", "type", "person", "status"],
  "Available",
);
define(
  "Courses",
  "course",
  [
    f("name", "Course title"),
    f("note", "Course description"),
    f("hours", "Duration (hours)", "number"),
  ],
  ["name", "hours", "status"],
);
define(
  "Training",
  "enrollment",
  [person, f("name", "Course", "course")],
  ["person", "name", "progress", "status"],
  "Enrolled",
);
define(
  "Help desk",
  "ticket",
  [
    person,
    f("name", "Subject"),
    pick("type", "Category", ["IT", "Benefits", "Payroll", "Facilities"]),
    pick("priority", "Priority", ["Normal", "High", "Urgent"]),
    note,
  ],
  ["name", "person", "priority", "owner", "status"],
  "Open",
);
define(
  "Exit",
  "resignation",
  [person, f("date", "Last working day", "date"), note],
  ["person", "date", "notice", "status"],
  "Manager review",
);
define(
  "Payroll",
  "payroll run",
  [f("month", "Payroll month", "month")],
  ["month", "count", "gross", "net", "status"],
  "Review",
);
define("Holidays", "holiday", [f("name", "Holiday"), date], ["name", "date"]);
for (const k of ["Departments", "Designations", "Branches"])
  define(k, k.slice(0, -1).toLowerCase(), [f("name", "Name")], ["name"]);
define(
  "Policies",
  "leave policy",
  [
    pick("name", "Leave type", policies),
    f("days", "Annual allowance", "nonnegative"),
  ],
  ["name", "days"],
);
define(
  "Company",
  "company settings",
  [f("name", "Company name"), f("email", "Contact email", "email")],
  ["name", "email"],
);
define(
  "Permissions",
  "role permission",
  [
    pick("name", "Role", roles),
    pick(
      "module",
      "Module",
      Object.values(groups)
        .flat()
        .filter((s) => s !== "Dashboard"),
    ),
    pick("mode", "Access", ["Allowed", "Hidden"]),
  ],
  ["name", "module", "mode"],
);
define(
  "Workflows",
  "approval workflow",
  [
    pick("name", "Module", [
      "Leave",
      "Expenses",
      "Timesheets",
      "Attendance",
      "Exit",
      "Payroll",
    ]),
    pick("reviewer", "First reviewer", [
      "Manager",
      "HR Admin",
      "Finance Admin",
    ]),
  ],
  ["name", "reviewer"],
);
export function visibleMenus(db: DB, role: string) {
  return Object.values(groups)
    .flat()
    .filter(
      (m) =>
        m === "Dashboard" ||
        (db.Permissions.find((p) => p.name === role && p.module === m)?.mode ??
          (menus(role).includes(m) ? "Allowed" : "Hidden")) === "Allowed",
    );
}
schema.Company.fields.push(
  pick("weekends", "Weekend leave rule", [
    "Exclude weekends",
    "Count weekends",
  ]),
  pick("holidays", "Holiday leave rule", [
    "Exclude holidays",
    "Count holidays",
  ]),
);
schema.Departments.fields.push(
  pick("status", "Department status", ["Active", "Inactive"]),
);
schema.Departments.cols.push("status");
export function label(k: string, key: string) {
  return (
    schema[k]?.fields.find((f) => f.key === key)?.label ||
    {
      person: "Employee",
      dept: "Department",
      net: "Net pay",
      gross: "Gross pay",
      count: "Employees",
      owner: "Assigned to",
    }[key] ||
    key[0].toUpperCase() + key.slice(1)
  );
}
