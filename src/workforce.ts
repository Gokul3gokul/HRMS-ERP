import { DB, Row, today, departments, policies, locations } from "./catalog";
export const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
export function addDays(day: string, n: number) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function monthEnd(ym: string) {
  return new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0))
    .toISOString()
    .slice(0, 10);
}
export function businessDay(db: DB, day: string) {
  const c = db.Company[0],
    w = new Date(day + "T12:00Z").getUTCDay();
  return (
    !(c?.weekends !== "Count weekends" && (w === 0 || w === 6)) &&
    !(
      c?.holidays !== "Count holidays" &&
      db.Holidays.some((h) => h.date === day)
    )
  );
}
export function leaveUnits(db: DB, r: Row, start = r.date, end = r.end) {
  const units: { date: string; amount: number }[] = [];
  for (
    let day = r.date > start ? r.date : start;
    day <= r.end && day <= end;
    day = addDays(day, 1)
  )
    if (businessDay(db, day))
      units.push({ date: day, amount: r.duration === "Half day" ? 0.5 : 1 });
  return units;
}
export function ledger(db: DB, start: string, end: string) {
  const used = new Map<string, number>();
  return db.Leave.filter(
    (r) => r.status === "Approved" && r.date <= end && r.end >= start,
  )
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .flatMap((r) =>
      leaveUnits(db, r, start, end).flatMap((u) => {
        const key = r.person + "|" + u.date,
          prior = used.get(key) || 0,
          amount = Math.min(1 - prior, u.amount);
        used.set(key, prior + amount);
        return amount
          ? [{ ...u, amount, person: r.person, type: r.type, id: r.id }]
          : [];
      }),
    );
}
export function migrate(db: DB) {
  if (!db.CompanyIdentity) {
    if (db.Company[0]) {
      db.Company[0].name = "QubeSpace LLP";
      if (db.Company[0].email === "people@orbit.example")
        db.Company[0].email = "info@qubespace.in";
    }
    db.CompanyIdentity = [{ id: "company-brand", name: "QS" }];
  }
  if (db.WorkforceVersion?.[0]?.name === "2") return db;
  const legacy = [
    "Engineering",
    "Product",
    "Design",
    "People",
    "Finance",
    "Marketing",
    "Operations",
    "Sales",
  ];
  const mapped = (name: string) =>
    legacy.includes(name) ? departments[legacy.indexOf(name)] : name;
  for (const rows of Object.values(db))
    for (const r of rows) {
      if (r.dept) r.dept = mapped(r.dept);
    }
  db.Departments = db.Departments.map((r) => ({
    ...r,
    name: mapped(r.name),
  })).filter((r, i, all) => all.findIndex((x) => x.name === r.name) === i);
  for (const name of [
    ...departments,
    ...new Set(
      Object.values(db)
        .flat()
        .map((r) => r.dept)
        .filter(Boolean),
    ),
  ])
    if (!db.Departments.some((d) => d.name === name))
      db.Departments.push({ id: "dept-" + name, name, status: "Active" });
  for (const doc of db.Documents) {
    if (doc.name === "Joining confirmation") {
      const e = db.Employees.find((e) => e.id === doc.person);
      if (e)
        doc.note =
          "Appointment confirmed for " + e.title + " in " + e.dept + ".";
    }
  }
  const company = db.Company[0];
  if (company) {
    company.weekends ??= "Exclude weekends";
    company.holidays ??= "Exclude holidays";
  }
  db.Employees.forEach((e, i) => {
    e.location ??= locations[i % 4];
    e.branch ??= db.Branches[i % db.Branches.length]?.name || "";
    e.employmentType ??= "Full time";
    e.shift ??= "General";
    e.weeklyOff ??= "Saturday and Sunday";
    e.timings ??= "09:00–17:30";
    if (!db.History.some((h) => h.ref === e.id))
      db.History.push({
        id: "joined-" + e.id,
        ref: e.id,
        date: e.date,
        name: "Joined " + e.dept + " · " + e.location,
      });
  });
  for (const e of db.Employees.filter((e) => /^E0\d\d$/.test(e.id))) {
    const n = Number(e.id.slice(1));
    e.personalEmail ??=
      e.name.toLowerCase().replaceAll(" ", ".") + "@example.org";
    e.phone ??= "+1 202 555 " + String(100 + n).padStart(4, "0");
    e.gender ??= "Prefer not to say";
    e.address ??= n + " Example Lane";
    e.emergency ??= "Demo contact · +1 202 555 0100";
    e.office ??= e.branch;
    for (const name of [
      "Identity document",
      "Offer letter",
      "Appointment letter",
      "Educational certificate",
      "Experience certificate",
    ])
      if (!db.Documents.some((r) => r.name === name && r.person === e.id))
        db.Documents.push({
          id: "sample-" + name + e.id,
          person: e.id,
          name,
          note:
            "Fictional " + name.toLowerCase() + " preview for " + e.name + ".",
          date: e.date,
        });
  }
  const day = today(),
    year = +day.slice(0, 4),
    occupied = new Set(db.Attendance.map((r) => r.person + "|" + r.date));
  // Fill a complete past calendar year and the current year through today, without replacing saved transactions.
  for (let d = year - 1 + "-01-01", n = 0; d < day; d = addDays(d, 1), n++) {
    if (!businessDay(db, d)) continue;
    db.Employees.forEach((e, i) => {
      if (
        !/^E0\d\d$/.test(e.id) ||
        e.date > d ||
        occupied.has(e.id + "|" + d) ||
        d >= addDays(day, -34)
      )
        return;
      const v = (n * 31 + i * 19 + n * i * 3) % 101;
      if (v < 5 + (n % 7)) return;
      db.Attendance.push({
        id: "A" + d + e.id,
        person: e.id,
        date: d,
        start: v < 20 ? "09:25" : "09:00",
        end: "17:30",
        hours: v < 20 ? "8.08" : "8.50",
        status: v < 20 ? "Late" : "Present",
      });
    });
  }
  for (let yr = year - 1; yr <= year; yr++)
    for (let m = 1; m <= 12; m++)
      for (let j = 0; j < 5 + (m % 4); j++) {
        let d =
          yr +
          "-" +
          String(m).padStart(2, "0") +
          "-" +
          String(2 + ((j * 3) % 24)).padStart(2, "0");
        if (d >= day) continue;
        while (!businessDay(db, d)) d = addDays(d, 1);
        const pool = db.Employees.filter(
          (e) => /^E0\d\d$/.test(e.id) && e.date <= d,
        );
        if (!pool.length) continue;
        const e = pool[(m * 7 + j * 5) % pool.length];
        if (
          db.Leave.some((x) => x.person === e.id && x.date <= d && x.end >= d)
        )
          continue;
        db.Leave.push({
          id: "L" + d + "-" + j,
          person: e.id,
          date: d,
          end: d,
          type: policies[(m + j) % 4],
          duration: j % 4 === 0 ? "Half day" : "Full day",
          status: j === 4 ? "Rejected" : j === 6 ? "Cancelled" : "Approved",
          note: "Fictional historical leave",
        });
      }
  db.WorkforceVersion = [{ id: "schema", name: "2" }];
  return db;
}
export type Filters = {
  start: string;
  end: string;
  departments: string[];
  employee: string;
  employees?: string[];
  location: string;
  type: string;
  status: string;
};
export function defaults(): Filters {
  const y = today().slice(0, 4);
  return {
    start: y + "-01-01",
    end: y + "-12-31",
    departments: [],
    employee: "",
    location: "",
    type: "",
    status: "",
  };
}
export function cohort(db: DB, f: Filters) {
  return db.Employees.filter(
    (e) =>
      !e.deleted &&
      (!f.departments.length || f.departments.includes(e.dept)) &&
      (!f.employee || e.id === f.employee) &&
      (!f.employees?.length || f.employees.includes(e.id)) &&
      (!f.location || e.location === f.location),
  );
}
export function facts(db: DB, f: Filters) {
  const staff = cohort(db, f),
    ids = new Set(staff.map((e) => e.id)),
    match = (r: { person: string; type: string }) =>
      ids.has(r.person) && (!f.type || r.type === f.type);
  const entries =
    !f.status || f.status === "Approved"
      ? ledger(db, f.start, f.end).filter(match)
      : [];
  const requests = db.Leave.filter(
    (r) =>
      match({ person: r.person, type: r.type }) &&
      r.date <= f.end &&
      r.end >= f.start &&
      (!f.status || r.status === f.status),
  );
  return { staff, entries, requests };
}
