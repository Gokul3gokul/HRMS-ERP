import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "./data";
import { Row, today, offset, checks } from "./catalog";
import {
  actions,
  transition,
  moveCandidate,
  makePayroll,
  validate,
  balance,
  attendanceStatus,
} from "./engine";
test("leave request, manager approval, balance and attendance", () => {
  const d = seed(),
    r: Row = {
      id: "leave-test",
      person: "E004",
      status: "Pending",
      type: "Casual",
      date: today(),
      end: today(),
    };
  const before = balance(d, r.person);
  validate(d, "Leave", r);
  d.Leave.push(r);
  assert.deepEqual(actions(d, "Leave", r, "Employee", "E004"), []);
  assert.ok(actions(d, "Leave", r, "Manager", "E003").includes("Approve"));
  transition(d, "Leave", r, "Approve");
  assert.equal(balance(d, r.person), before - 1);
  assert.equal(attendanceStatus(d, r.person, today()), "On leave");
  assert.ok(d.Alerts.some((x) => x.person === r.person));
});
test("correction replaces previous attendance with calculated hours", () => {
  const d = seed(),
    r: Row = {
      id: "correction",
      person: "E010",
      date: today(),
      start: "09:00",
      end: "17:15",
      status: "Pending correction",
    };
  d.Attendance.unshift(r);
  transition(d, "Attendance", r, "Approve");
  assert.equal(r.hours, "8.25");
  assert.equal(r.status, "Present");
  assert.equal(
    d.Attendance.filter((x) => x.person === r.person && x.date === r.date)
      .length,
    1,
  );
});
test("offer, onboarding, equipment and active employee", () => {
  const d = seed(),
    r = d.Recruitment[0];
  moveCandidate(d, r, "Interview", { interview: today() + "T12:00" });
  moveCandidate(d, r, "Selected");
  moveCandidate(d, r, "Offered", { offer: "60000" });
  moveCandidate(d, r, "Hired");
  const hire = d.Onboarding[0],
    asset = d.Assets.find((x) => x.status === "Available")!;
  checks.forEach((a) =>
    transition(d, "Onboarding", hire, a, { asset: asset.id }),
  );
  transition(d, "Onboarding", hire, "Activate employee", { salary: "60000" });
  assert.equal(hire.status, "Completed");
  assert.equal(
    d.Employees.find((x) => x.id === hire.employee)?.salary,
    "60000",
  );
  assert.equal(asset.person, hire.employee);
  assert.throws(() => moveCandidate(d, r, "Hired"));
});
test("manager review, finance approval and reimbursement", () => {
  const d = seed(),
    r = d.Expenses[1];
  transition(d, "Expenses", r, "Approve");
  assert.equal(r.status, "Finance review");
  assert.deepEqual(actions(d, "Expenses", r, "Manager", "E003"), []);
  transition(d, "Expenses", r, "Approve");
  transition(d, "Expenses", r, "Reimburse");
  assert.equal(r.status, "Reimbursed");
});
test("payroll stores snapshots and prevents duplicate months", () => {
  const d = seed(),
    r: Row = { id: "run", month: today().slice(0, 7), status: "Review" };
  makePayroll(d, r);
  d.Payroll.unshift(r);
  assert.equal(
    +r.net,
    d.Slips.reduce((a, s) => a + Number(s.net), 0),
  );
  assert.equal(d.Slips.length, 36);
  transition(d, "Payroll", r, "Approve");
  assert.equal(r.status, "Approved");
  assert.throws(() => makePayroll(d, { ...r, id: "duplicate" }));
  const slip = d.Slips[0],
    basic = slip.basic;
  d.Employees[0].salary = "60000";
  assert.equal(slip.basic, basic);
});
test("exit requires clearance before settlement and deactivation", () => {
  const d = seed(),
    r = d.Exit[0];
  transition(d, "Exit", r, "Approve");
  transition(d, "Exit", r, "Approve");
  assert.ok(
    !actions(d, "Exit", r, "HR Admin", "E002").includes("Calculate settlement"),
  );
  transition(d, "Exit", r, "Clear assets");
  transition(d, "Exit", r, "Clear department");
  transition(d, "Exit", r, "Calculate settlement");
  transition(d, "Exit", r, "Finalize exit");
  assert.equal(d.Employees.find((e) => e.id === r.person)?.status, "Inactive");
  assert.equal(r.status, "Completed");
  assert.ok(+r.amount > 0);
});
test("timesheets and appraisal update related records", () => {
  const d = seed(),
    r = d.Timesheets[0];
  assert.throws(() => validate(d, "Timesheets", { ...r, billable: "20" }));
  transition(d, "Timesheets", r, "Approve");
  const goal = d.Performance[0],
    e = d.Employees.find((x) => x.id === goal.person)!,
    salary = +e.salary;
  transition(d, "Performance", goal, "Self assessment", { self: "Target met" });
  transition(d, "Performance", goal, "Manager assessment", { rating: "5" });
  transition(d, "Performance", goal, "Apply increment", { increment: "5" });
  assert.equal(+e.salary, Math.round(salary * 1.05));
});
