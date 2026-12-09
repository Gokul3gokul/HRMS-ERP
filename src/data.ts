import { migrate, addDays } from "./workforce";
import {
  DB,
  Row,
  departments,
  roles,
  stages,
  shifts,
  policies,
  offset,
  today,
  schema,
} from "./catalog";
export const sampleNames =
  "Avery Morgan|Priya Shah|Daniel Park|Maya Patel|Noah Brooks|Sofia Reyes|Jordan Lee|Alex Chen|Amara Okafor|Lucas Martin|Isla Bennett|Arjun Rao|Zoe Williams|Ethan Kim|Nina Costa|Leo Grant|Sara Ali|Owen Clarke|Mila Santos|Theo Walsh|Anika Bose|Ryan Scott|Eva Rossi|Ben Lewis|Iris Tan|Kai Nakamura|Lena Fischer|Sam Reed|Asha Mehta|Eli Turner|Chloe Davis|Omar Malik|Tessa Brown|Felix Wong|Ruby Ellis|Max Rivera".split(
    "|",
  );
export const rolePerson = (role: string) =>
  "E" + String(roles.indexOf(role) + 1).padStart(3, "0");
export function seed(): DB {
  const db: DB = Object.fromEntries(
    [
      ...Object.keys(schema),
      "Audit",
      "Alerts",
      "Slips",
      "Documents",
      "History",
      "Announcements",
    ].map((k) => [k, []]),
  );
  const add = (k: string, data: Record<string, string>) => {
    const r: Row = {
      id: k + "-" + (db[k].length + 1),
      status: schema[k]?.status || "Active",
      date: today(),
      ...data,
    };
    db[k].push(r);
    return r;
  };
  const titles = [
    "Software Engineer",
    "Product Manager",
    "Product Designer",
    "HR Specialist",
    "Financial Analyst",
    "Marketing Lead",
    "Operations Lead",
    "Account Executive",
  ];
  departments.forEach((name) => add("Departments", { name }));
  titles.forEach((name) => add("Designations", { name }));
  ["Bengaluru", "Mumbai", "Remote"].forEach((name) =>
    add("Branches", { name }),
  );
  add("Company", { name: "QubeSpace LLP", email: "info@qubespace.in" });
  policies.forEach((name, i) =>
    add("Policies", { name, days: String([12, 10, 18, 0][i]) }),
  );
  for (const name of [
    "Leave",
    "Expenses",
    "Timesheets",
    "Attendance",
    "Exit",
    "Payroll",
  ])
    add("Workflows", {
      name,
      reviewer: name === "Payroll" ? "Finance Admin" : "Manager",
    });
  sampleNames.forEach((name, i) => {
    const emp = add("Employees", {
      id: "E" + String(i + 1).padStart(3, "0"),
      name,
      email: name.toLowerCase().replace(" ", ".") + "@orbit.example",
      dept: departments[i % 8],
      title: titles[i % 8],
      date: offset(-40 - i * 31),
      birthday: offset(i - 1).replace(/^\d{4}/, "1993"),
      salary: String(42000 + i * 1200),
      manager: i === 0 ? "" : "E001",
    });
    for (let d = 0; d < 35; d++) {
      const day = offset(-d);
      if (day < emp.date || (i === 3 && d === 0)) continue;
      const v = (i * 7 + d * 3) % 36;
      if (v < 2 + ((d * 7) % 6)) continue;
      add("Attendance", {
        person: emp.id,
        date: day,
        start: v < 7 ? "09:32" : "09:00",
        end: v === 7 ? "13:00" : "17:30",
        hours: v === 7 ? "4.00" : v < 7 ? "7.97" : "8.50",
        status: v === 7 ? "Half-day" : v < 7 ? "Late" : "Present",
      });
    }
    add("Documents", {
      person: emp.id,
      name: "Joining confirmation",
      note: "Appointment confirmed for " + emp.title + " in " + emp.dept + ".",
    });
  });
  for (let i = 0; i < 5; i++)
    add("Leave", {
      person: db.Employees[i + 7].id,
      type: policies[i % 3],
      date: offset(i < 2 ? 0 : i + 1),
      end: offset(i < 2 ? 0 : i + 2),
      note: ["Family visit", "Medical appointment", "Personal time"][i % 3],
      status: i < 2 ? "Approved" : "Pending",
    });
  for (let i = 0; i < 3; i++) {
    add("Expenses", {
      person: db.Employees[i + 3].id,
      type: ["Travel", "Food", "Accommodation"][i],
      amount: String([1800, 620, 4200][i]),
      note: "Client workshop",
      status: i === 0 ? "Finance review" : "Manager review",
    });
    add("Jobs", { name: titles[i], dept: departments[i], count: "2" });
    add("Courses", {
      name: [
        "People-first leadership",
        "Inclusive collaboration",
        "Data literacy",
      ][i],
      note: [
        "Practice coaching and feedback.",
        "Build inclusive team habits.",
        "Interpret workforce metrics.",
      ][i],
      hours: String(2 + i),
    });
  }
  for (let i = 0; i < 7; i++)
    add("Recruitment", {
      name: [
        "Ariana Cole",
        "Dev Singh",
        "Hannah Yu",
        "Ellis Ray",
        "Ari Dean",
        "Freya Cole",
        "Vik Sen",
      ][i],
      email: "candidate" + i + "@example.com",
      job: db.Jobs[i % 3].id,
      status: stages[i % 5],
      note: "Experienced specialist with a background in cross-functional product delivery.",
    });
  add("Onboarding", {
    name: "Rhea Quinn",
    email: "rhea@example.com",
    dept: departments[2],
    manager: "E003",
    date: offset(3),
    check0: "yes",
  });
  for (let i = 0; i < 8; i++) {
    const person = db.Employees[i].id;
    add("Shifts", {
      person,
      type: shifts[i % 4],
      date: offset(i % 5),
      overtime: String(i % 3),
    });
    add("Assets", {
      name: "ORB-" + (1001 + i),
      type: ["Laptop", "Mobile", "Monitor", "ID card"][i % 4],
      note: ["ThinkPad T14", "Pixel 8", "Dell 27-inch", "Access badge"][i % 4],
      person: i % 2 === 0 ? person : "",
      status: i % 2 === 0 ? "Assigned" : "Available",
    });
  }
  add("Training", { person: "E004", name: db.Courses[0].id, progress: "25" });
  add("Performance", {
    person: "E004",
    name: "Improve onboarding experience",
    kpi: "90% new hire satisfaction",
    date: offset(40),
  });
  add("Timesheets", {
    person: "E004",
    project: "Atlas platform",
    task: "Planning",
    hours: "8",
    billable: "6",
    status: "Submitted",
  });
  add("Help desk", {
    name: "Update benefits enrollment",
    person: "E004",
    type: "Benefits",
    priority: "Normal",
    note: "Please review my enrollment.",
    owner: "E002",
  });
  add("Exit", { person: "E028", date: offset(30), note: "Career transition" });
  for (const [i, name] of [
    "Winter break",
    "New Year holiday",
    "Company wellness day",
  ].entries())
    add("Holidays", { name, date: offset([12, 23, 40][i]) });
  add("Announcements", {
    name: "Quarterly town hall",
    note: "Join the leadership team for our quarterly update.",
    date: offset(2),
  });
  add("Announcements", {
    name: "Benefits enrollment is open",
    note: "Review your coverage with the People team.",
    date: offset(5),
  });
  add("Audit", {
    name: "Demo workspace initialized",
    role: "Super Admin",
    time: new Date().toISOString(),
  });
  add("Alerts", {
    name: "Your HR workspace is ready",
    person: "all",
    time: new Date().toISOString(),
  });
  migrate(db);
  for (const r of db.Leave) {
    r.appliedDate = addDays(r.date, -5);
    if (r.status === "Approved") {
      const employee = db.Employees.find((e) => e.id === r.person);
      r.approvedBy =
        db.Employees.find((e) => e.id === employee?.manager)?.name ||
        "HR Admin";
      r.approvedDate = addDays(r.date, -3);
      r.managerRemarks = "Coverage confirmed.";
    }
  }
  return db;
}
