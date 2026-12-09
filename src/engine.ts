import {defaultAssignment} from "./locationModel";
import { DB, Row, id, today, policies, isHR, checks } from "./catalog";
import { ledger, leaveUnits, businessDay } from "./workforce";
export const days = (a: string, b: string) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1;
export const personName = (db: DB, key: string) =>
  db.Employees.find((e) => e.id === key)?.name || key || "—";
export function balance(
  db: DB,
  p: string,
  type = policies[0],
  year = today().slice(0, 4),
) {
  const used = ledger(db, year + "-01-01", year + "-12-31")
    .filter((r) => r.person === p && r.type === type)
    .reduce((n, r) => n + r.amount, 0);
  return Number(db.Policies.find((r) => r.name === type)?.days || 0) - used;
}
export function pay(b: number) {
  const hra = Math.round(b * 0.4),
    allow = Math.round(b * 0.1),
    gross = b + hra + allow,
    pf = Math.round(b * 0.12),
    esi = gross <= 21000 ? Math.round(gross * 0.0075) : 0,
    tax = Math.round(gross * 0.05);
  return {
    basic: b,
    hra,
    allow,
    gross,
    pf,
    esi,
    tax,
    net: gross - pf - esi - tax,
  };
}
export function makePayroll(db: DB, r: Row) {
  if (db.Payroll.some((p) => p.id !== r.id && p.month === r.month))
    throw Error("A payroll run already exists for this month.");
  const staff = db.Employees.filter(
    (e) => e.status === "Active" && e.date.slice(0, 7) <= r.month,
  );
  if (!staff.length) throw Error("No eligible employees for that month.");
  let gross = 0,
    net = 0;
  for (const e of staff) {
    const salary = pay(+e.salary);
    gross += salary.gross;
    net += salary.net;
    db.Slips.push({
      id: id(),
      run: r.id,
      month: r.month,
      person: e.id,
      ...Object.fromEntries(
        Object.entries(salary).map(([k, v]) => [k, String(v)]),
      ),
    });
  }
  Object.assign(r, {
    count: String(staff.length),
    gross: String(gross),
    net: String(net),
  });
}
export function hours(a: string, b: string) {
  const parse = (t: string) =>
    Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return (parse(b) - parse(a)) / 60;
}
export function validate(db: DB, k: string, r: Row) {
  if (k === "Leave") {
    if (!r.date || !r.end || r.end < r.date)
      throw Error("Choose an end date on or after the start.");
    const units = leaveUnits(db, r);
    if (!units.length)
      throw Error("These dates contain no chargeable leave days.");
    if (r.duration === "Half day" && r.date !== r.end)
      throw Error("Choose one date for half-day leave.");
    const reserved = new Map<string, number>();
    for (const other of db.Leave.filter(
      (x) =>
        x.id !== r.id &&
        x.person === r.person &&
        !["Rejected", "Cancelled"].includes(x.status) &&
        x.date <= r.end &&
        x.end >= r.date,
    ))
      for (const u of leaveUnits(db, other, r.date, r.end))
        reserved.set(u.date, (reserved.get(u.date) || 0) + u.amount);
    if (units.some((u) => (reserved.get(u.date) || 0) + u.amount > 1))
      throw Error("Overlapping leave exceeds one working day.");
    if (r.type !== "Unpaid") {
      const years = new Map<string, number>();
      for (const u of units) {
        const y = u.date.slice(0, 4);
        years.set(y, (years.get(y) || 0) + u.amount);
      }
      for (const [y, amount] of years)
        if (amount > balance(db, r.person, r.type, y))
          throw Error("Insufficient leave balance for " + y);
    }
  }
  if (k === "Shifts" && Number(r.overtime) > 24)
    throw Error("Overtime must be at most 24 hours.");
  if (k === "Expenses" && Number(r.amount) <= 0)
    throw Error("Enter a positive claim amount.");
  if (
    k === "Employees" &&
    db.Employees.some(
      (x) => x.id !== r.id && x.email.toLowerCase() === r.email.toLowerCase(),
    )
  )
    throw Error("An employee with that email already exists.");
  if (k === "Timesheets" && (+r.hours > 24 || +r.billable > +r.hours))
    throw Error(
      "Working hours must be at most 24 and cover the billable hours.",
    );
  if (k === "Attendance" && hours(r.start, r.end) <= 0)
    throw Error("Check-out must follow check-in.");

  if (k === "Employees") {
    let m = r.manager;
    const seen = new Set([r.id]);
    while (m) {
      if (seen.has(m))
        throw Error("Reporting relationships cannot form a cycle.");
      seen.add(m);
      m = db.Employees.find((x) => x.id === m)?.manager || "";
    }
  }
  if (
    k === "Exit" &&
    db.Exit.some(
      (x) => x.id !== r.id && x.person === r.person && x.status !== "Rejected",
    )
  )
    throw Error("A resignation already exists for this employee.");
  if (
    k === "Training" &&
    db.Training.some(
      (x) => x.id !== r.id && x.person === r.person && x.name === r.name,
    )
  )
    throw Error("Employee is already enrolled.");
}
export function attendanceStatus(db: DB, p: string, date: string) {
  if (
    db.Leave.some(
      (r) =>
        r.person === p &&
        businessDay(db, date) &&
        r.duration !== "Half day" &&
        r.status === "Approved" &&
        r.date <= date &&
        r.end >= date,
    )
  )
    return "On leave";
  return (
    db.Attendance.find(
      (r) =>
        r.person === p &&
        r.date === date &&
        !["Pending correction", "Rejected"].includes(r.status),
    )?.status || "Absent"
  );
}
export function reviewRole(db: DB, k: string, role: string) {
  return (
    role === "Super Admin" ||
    role === (db.Workflows.find((w) => w.name === k)?.reviewer || "Manager")
  );
}
export function actions(db: DB, k: string, r: Row, role: string, me: string) {
  const admin = isHR(role),
    owner = admin || r.person === me,
    review = reviewRole(db, k, role),
    s = r.status;
  if (k === "Employees") return admin && s === "Active" ? ["Deactivate"] : [];
  if (
    ((k === "Leave" && s === "Pending") ||
      (k === "Attendance" && s === "Pending correction") ||
      (k === "Timesheets" && s === "Submitted") ||
      (["Expenses", "Exit"].includes(k) && s === "Manager review")) &&
    review
  )
    return ["Approve", "Reject"];
  if (k === "Expenses" && ["Finance Admin", "Super Admin"].includes(role))
    return s === "Finance review"
      ? ["Approve", "Reject"]
      : s === "Approved"
        ? ["Reimburse"]
        : [];
  if (k === "Payroll" && s === "Review" && review) return ["Approve"];
  if (k === "Shifts" && Number(r.overtime) > 24)
    throw Error("Overtime must be at most 24 hours.");
  if (k === "Expenses" && Number(r.amount) <= 0)
    throw Error("Enter a positive claim amount.");
  if (
    k === "Employees" &&
    db.Employees.some(
      (x) => x.id !== r.id && x.email.toLowerCase() === r.email.toLowerCase(),
    )
  )
    throw Error("An employee with that email already exists.");
  if (k === "Timesheets" && s === "Draft" && owner) return ["Submit"];
  if (k === "Shifts")
    return s === "Change requested" && (admin || role === "Manager")
      ? ["Approve", "Reject"]
      : s === "Assigned" && owner
        ? ["Request change"]
        : [];
  if (k === "Exit" && admin)
    return s === "HR review"
      ? ["Approve", "Reject"]
      : s === "Clearance"
        ? [
            "Clear assets",
            "Clear department",
            ...(r.assetClear && r.deptClear ? ["Calculate settlement"] : []),
          ]
        : s === "Settlement"
          ? ["Finalize exit"]
          : [];
  if (
    k === "Onboarding" &&
    (admin || role === "Recruiter") &&
    s !== "Completed"
  )
    return [
      ...checks.filter((_, i) => !r["check" + i]),
      ...(checks.every((_, i) => r["check" + i]) ? ["Activate employee"] : []),
    ];
  if (k === "Assets")
    return s === "Assigned" && owner
      ? ["Request return"]
      : admin
        ? s === "Available"
          ? ["Allocate", "Maintenance"]
          : s === "Return requested"
            ? ["Receive asset"]
            : s === "Under maintenance"
              ? ["Restore"]
              : []
        : [];
  if (k === "Performance")
    return s === "Goal set" && owner
      ? ["Self assessment"]
      : s === "Self assessed" && (admin || role === "Manager")
        ? ["Manager assessment"]
        : s === "Rated" && admin
          ? ["Apply increment"]
          : [];
  if (k === "Training" && owner)
    return s === "Enrolled"
      ? ["Record progress"]
      : s === "Assessment"
        ? ["Take assessment"]
        : [];
  if (k === "Help desk")
    return [
      ...(admin || role === "Manager"
        ? [
            "Assign",
            ...(s === "Open"
              ? ["Start work"]
              : s === "In progress"
                ? ["Resolve"]
                : []),
          ]
        : []),
      ...(s === "Resolved" && owner ? ["Close"] : []),
      ...(s !== "Closed" ? ["Comment"] : []),
    ];
  return [];
}
export function transition(
  db: DB,
  k: string,
  r: Row,
  action: string,
  input: Record<string, string> = {},
) {
  const s = r.status;
  if (action === "Approve") {
    if (k === "Leave") {
      validate(db, k, r);
      db.Alerts.unshift({
        id: id(),
        person: r.person,
        name: "Your leave request was approved",
        time: new Date().toISOString(),
      });
    }
    if (k === "Attendance") {
      db.Attendance = db.Attendance.filter(
        (x) =>
          x.id === r.id ||
          x.person !== r.person ||
          x.date !== r.date ||
          ["Pending correction", "Rejected"].includes(x.status),
      );
      r.hours = hours(r.start, r.end).toFixed(2);
      r.status =
        +r.hours < 5 ? "Half-day" : r.start > "09:15" ? "Late" : "Present";
      return;
    }
    if (k === "Shifts") {
      r.type = r.proposed;
      r.status = "Assigned";
      return;
    }
    r.status =
      k === "Expenses" && s === "Manager review"
        ? "Finance review"
        : k === "Exit"
          ? s === "Manager review"
            ? "HR review"
            : "Clearance"
          : "Approved";
    return;
  }
  if (action === "Reject") {
    r.status = k === "Shifts" ? "Assigned" : "Rejected";
    return;
  }
  if (action === "Clear assets") {
    for (const a of db.Assets.filter((a) => a.person === r.person)) {
      a.status = "Available";
      a.person = "";
      db.History.unshift({
        id: id(),
        ref: a.id,
        name: "Returned during exit clearance",
        person: r.person,
        date: today(),
      });
    }
    r.assetClear = "yes";
    return;
  }
  if (action === "Clear department") {
    r.deptClear = "yes";
    return;
  }
  if (action === "Calculate settlement") {
    r.amount = String(
      pay(Number(db.Employees.find((e) => e.id === r.person)?.salary || 0)).net,
    );
    r.status = "Settlement";
    return;
  }
  if (action === "Finalize exit") {
    const e = db.Employees.find((e) => e.id === r.person);
    if (e) e.status = "Inactive";
    r.status = "Completed";
    return;
  }
  if (checks.includes(action)) {
    r["check" + checks.indexOf(action)] = "yes";
    if (action === "Equipment allocated") {
      const a = db.Assets.find(
        (x) => x.id === input.asset && x.status === "Available",
      );
      if (!a) throw Error("Choose an available asset.");
      a.person = r.id;
      a.status = "Assigned";
      db.History.unshift({
        id: id(),
        ref: a.id,
        name: "Allocated to " + r.name,
        date: today(),
      });
    }
    return;
  }
  if (action === "Activate employee") {
    const e: Row = {
      ...r,
      id: id(),
      title: db.Designations[0]?.name || "Associate",
      salary: input.salary || "45000",
      status: "Active",
    };
    validate(db, "Employees", e);
    e.location ||= "Office";
    if(db.OfficeLocations) defaultAssignment(db,e);
    db.History.push({
      id: id(),
      ref: e.id,
      name: "Employee created through onboarding · " + e.location,
      date: today(),
    });
    db.Employees.push(e);
    db.Assets.filter((x) => x.person === r.id).forEach(
      (x) => (x.person = e.id),
    );
    r.employee = e.id;
    r.status = "Completed";
    return;
  }
  if (action === "Apply increment") {
    const e = db.Employees.find((x) => x.id === r.person);
    if (e)
      e.salary = String(
        Math.round(+e.salary * (1 + Number(input.increment) / 100)),
      );
    r.status = "Appraised";
  }
  const assetPerson = r.person || input.person;
  if (action === "Allocate") r.person = input.person;
  if (action === "Receive asset") r.person = "";
  if (action === "Record progress") {
    r.progress = String(Math.min(100, +(r.progress || 0) + 25));
    r.status = r.progress === "100" ? "Assessment" : "Enrolled";
  }
  if (action === "Take assessment") {
    if (input.answer !== "Clarify goals and provide feedback")
      throw Error("Review the learning material and try again.");
    r.status = "Certified";
  }
  Object.assign(r, input);
  const statuses: Record<string, string> = {
    Deactivate: "Inactive",
    Submit: "Submitted",
    Reimburse: "Reimbursed",
    "Request change": "Change requested",
    Allocate: "Assigned",
    Maintenance: "Under maintenance",
    Restore: "Available",
    "Request return": "Return requested",
    "Receive asset": "Available",
    "Self assessment": "Self assessed",
    "Manager assessment": "Rated",
    "Start work": "In progress",
    Resolve: "Resolved",
    Close: "Closed",
  };
  if (statuses[action]) r.status = statuses[action];
  db.History.unshift({
    id: id(),
    ref: r.id,
    person: k === "Assets" ? assetPerson || "" : "",
    name: action + (input.comment ? " · " + input.comment : ""),
    date: today(),
  });
}
export function moveCandidate(
  db: DB,
  r: Row,
  stage: string,
  info: Record<string, string> = {},
) {
  if (r.status === "Hired")
    throw Error("This candidate has already joined onboarding.");
  if (stage === "Hired" && r.status !== "Offered")
    throw Error("Generate an offer before hiring.");
  Object.assign(r, info, { status: stage });
  if (stage === "Hired") {
    const job = db.Jobs.find((j) => j.id === r.job);
    db.Onboarding.unshift({
      id: id(),
      name: r.name,
      email: r.email,
      dept:
        job?.dept ||
        db.Departments.find((x) => x.status === "Active")?.name ||
        "",
      manager: info.manager || "E002",
      date: info.date || today(),
      status: "In progress",
      candidate: r.id,
    });
  }
}
