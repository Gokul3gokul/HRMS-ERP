import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "./data";
import {
  actualHours,
  logActivity,
  migrateBusiness,
  projectProgress,
} from "./business";
import { employeeColumns, matches, operators } from "./viewModel";
import { actions, transition } from "./engine";
import { prepareTime } from "./business";
import { Row } from "./catalog";

test("legacy project and task names acquire stable relationships without changing historical entries", () => {
  const db = seed(),
    snapshot = structuredClone(db.Timesheets);
  migrateBusiness(db);
  for (const old of snapshot) {
    const migrated = db.Timesheets.find((x) => x.id === old.id)!;
    assert.deepEqual(
      { ...migrated, projectId: undefined, taskId: undefined },
      { ...old, projectId: undefined, taskId: undefined },
    );
    assert.equal(
      db.Tasks.find((t) => t.id === migrated.taskId)?.projectId,
      migrated.projectId,
    );
  }
  const once = structuredClone(db);
  migrateBusiness(db);
  assert.deepEqual(db, once);
});
test("project progress averages non-cancelled tasks, including completed legacy tasks", () => {
  assert.equal(projectProgress([]), 0);
  assert.equal(
    projectProgress([{ id: "a", status: "Cancelled", progress: "80" }]),
    0,
  );
  assert.equal(
    projectProgress([
      { id: "a", status: "Completed" },
      { id: "b", status: "In Progress", progress: "40" },
      { id: "c", status: "Cancelled", progress: "50" },
    ]),
    70,
  );
});
test("shared activities retain their typed parent, creator and timestamp", () => {
  const db = migrateBusiness(seed());
  logActivity(
    db,
    "Accounts",
    "1",
    "Discuss renewal",
    "E001",
    "Phone Call",
    "Sample call",
  );
  assert.deepEqual(
    [
      db.Activities[0].relatedType,
      db.Activities[0].relatedId,
      db.Activities[0].type,
      db.Activities[0].createdBy,
    ],
    ["Accounts", "1", "Phone Call", "E001"],
  );
  assert.ok(Date.parse(db.Activities[0].created));
});
test("time entry validates the project/task pair and accrues hours after approval", () => {
  const db = migrateBusiness(seed()),
    p = db.Projects[0],
    t = db.Tasks.find((x) => x.projectId === p.id)!;
  const r: Row = {
    id: "time-test",
    status: "Draft",
    date: "2026-01-20",
    person: "E003",
    hours: "3.5",
    billable: "2",
    taskId: t.id,
    projectId: p.id,
  };
  prepareTime(db, r);
  assert.throws(() => prepareTime(db, { ...r, projectId: db.Projects[1].id }));
  assert.throws(() => prepareTime(db, { ...r, billable: "5" }));
  assert.equal(actualHours([r], "taskId", t.id), 0);
  assert.ok(
    actions(db, "Timesheets", r, "Employee", r.person).includes("Submit"),
  );
  transition(db, "Timesheets", r, "Submit");
  assert.equal(actualHours([r], "projectId", p.id), 0);
  transition(db, "Timesheets", r, "Approve");
  assert.equal(actualHours([r], "taskId", t.id), 3.5);
});
test("employee view registry and typed filter boundaries", () => {
  assert.deepEqual(
    employeeColumns.slice(0, 5).map((f) => f.key),
    ["name", "id", "dept", "title", "status"],
  );
  assert.ok(
    !employeeColumns.some((f) =>
      ["pin", "lat", "lon", "salary", "address", "personalEmail"].includes(
        f.key,
      ),
    ),
  );
  for (const [type, op, val, from, end, expected] of [
    ["number", "Between", "10", "9", "11", true],
    ["date", "Date Range", "2026-02-01", "2026-02-01", "2026-02-28", true],
    ["text", "Begins With", "Office", "off", "", true],
    ["text", "Does Not Contain", "Hybrid", "rid", "", false],
    ["text", "Is Empty", "", "", "", true],
  ] as const) {
    assert.ok(operators(type).includes(op));
    assert.equal(
      matches(
        { id: "1", x: val },
        { field: "x", op, value: from, end },
        { key: "x", label: "X", type },
      ),
      expected,
    );
  }
});
