import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "./data";
import { departments, DB, roles, today } from "./catalog";
import { migrate, ledger, facts, defaults } from "./workforce";
import { balance } from "./engine";
test("leave totals clip ranges, skip holidays and weekends, cap overlaps, and separate request statuses", () => {
  const d = seed();
  d.Holidays = [{ id: "h", date: "2025-01-06" }];
  const base = { person: "E001", type: "Casual", status: "Approved" };
  d.Leave = [
    { ...base, id: "a", date: "2025-01-03", end: "2025-01-07" },
    {
      ...base,
      id: "b",
      date: "2025-01-07",
      end: "2025-01-07",
      duration: "Half day",
    },
    {
      ...base,
      id: "c",
      date: "2025-01-08",
      end: "2025-01-08",
      duration: "Half day",
    },
    {
      ...base,
      id: "d",
      date: "2025-01-08",
      end: "2025-01-08",
      status: "Pending",
    },
    {
      ...base,
      id: "e",
      date: "2025-01-08",
      end: "2025-01-08",
      status: "Rejected",
    },
  ];
  const f = {
    ...defaults(),
    start: "2025-01-01",
    end: "2025-01-31",
    employee: "E001",
  };
  const rows = facts(d, f);
  assert.equal(
    rows.entries.reduce((s, r) => s + r.amount, 0),
    2.5,
  );
  assert.equal(rows.requests.length, 5);
  assert.equal(facts(d, { ...f, status: "Pending" }).entries.length, 0);
  assert.equal(balance(d, "E001", "Casual", "2025"), 9.5);
  assert.equal(ledger(d, "2025-01-07", "2025-01-07").length, 1);
  d.Company[0].weekends = "Count weekends";
  d.Company[0].holidays = "Count holidays";
  assert.equal(balance(d, "E001", "Casual", "2025"), 6.5);
});
test("legacy migration keeps IDs, transactions, customized departments, roles and company edits", () => {
  const db = seed();
  delete db.WorkforceVersion;
  delete db.CompanyIdentity;
  db.Company[0].name = "Orbit People";
  const staff = db.Employees[0],
    assignment = db.Attendance.find((r) => r.person === staff.id)!;
  staff.dept = "Engineering";
  db.Departments[0].name = "Engineering";
  db.Departments.push({ id: "custom", name: "Support", status: "Active" });
  db.Jobs[0].dept = "Engineering";
  migrate(db);
  assert.equal(db.Company[0].name, "QubeSpace LLP");
  assert.equal(staff.dept, "Azure");
  assert.equal(db.Jobs[0].dept, "Azure");
  assert.equal(assignment.person, staff.id);
  assert.ok(db.Departments.some((r) => r.name === "Support"));
  assert.ok(roles.includes("Finance Admin"));
  db.Company[0].name = "Edited company";
  const before = JSON.stringify(db);
  migrate(db);
  assert.equal(JSON.stringify(db), before);
  assert.deepEqual(
    seed().Departments.map((r) => r.name),
    departments,
  );
});
test("the shared year has all twelve months and responds to cohort filters", () => {
  const db = seed(),
    year = +today().slice(0, 4) - 1,
    f = { ...defaults(), start: year + "-01-01", end: year + "-12-31" };
  assert.equal(
    new Set(ledger(db, f.start, f.end).map((r) => r.date.slice(5, 7))).size,
    12,
  );
  const e = db.Employees[8],
    rows = facts(db, {
      ...f,
      departments: [e.dept],
      location: e.location,
      employee: e.id,
    });
  assert.deepEqual(
    rows.staff.map((e) => e.id),
    [e.id],
  );
  assert.ok(rows.entries.every((r) => r.person === e.id));
  assert.equal(facts(db, { ...f, employee: "missing" }).staff.length, 0);
});
