import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { seed } from "./data";
import { DB, Row } from "./catalog";
import { defaults, Filters } from "./workforce";
import {
  applicationDetails,
  buildLeaveWorkbook,
  workbookName,
  detailHeaders,
} from "./leaveWorkbook";
import { chartModel } from "./ChartExplorer";
function fixture() {
  const db = seed();
  db.Holidays = [{ id: "day-off", date: "2026-12-02" }];
  db.Company[0].weekends = "Exclude weekends";
  db.Company[0].holidays = "Exclude holidays";
  db.Employees = db.Employees.slice(0, 4);
  db.Employees.forEach((e, i) => {
    e.dept = i < 2 ? "Dynamics" : "Azure";
    e.manager = i === 0 ? "" : "E001";
  });
  const base = {
    person: "E002",
    type: "Casual",
    status: "Approved",
    note: "Original reason, unchanged.",
    appliedDate: "2026-11-20",
    approvedDate: "2026-11-23",
    approvedBy: "Avery Morgan",
    managerRemarks: "Cover confirmed.",
  };
  db.Leave = [
    { ...base, id: "one", date: "2026-11-30", end: "2026-12-04" },
    { ...base, id: "dup", date: "2026-12-03", end: "2026-12-03" },
    {
      ...base,
      id: "half",
      person: "E003",
      date: "2026-12-07",
      end: "2026-12-07",
      duration: "Half day",
    },
    {
      ...base,
      id: "newyear",
      person: "E001",
      date: "2026-12-31",
      end: "2027-01-01",
    },
    {
      ...base,
      id: "pending",
      date: "2026-12-08",
      end: "2026-12-08",
      status: "Pending",
    },
    {
      ...base,
      id: "cancel",
      date: "2026-12-09",
      end: "2026-12-09",
      status: "Cancelled",
    },
    {
      ...base,
      id: "reject",
      date: "2026-12-10",
      end: "2026-12-10",
      status: "Rejected",
    },
    { ...base, id: "old", date: "2026-01-05", end: "2026-01-05" },
  ];
  return db;
}
const month: Filters = {
  ...defaults(),
  start: "2026-12-01",
  end: "2026-12-31",
  status: "Approved",
};
for (const [name, f, expected, count, file] of [
  ["monthly", month, 4.5, 4, "Leave_Report_December_2026.xlsx"],
  [
    "yearly",
    { ...month, start: "2026-01-01" },
    6.5,
    5,
    "Leave_Report_2026.xlsx",
  ],
  [
    "department",
    { ...month, departments: ["Dynamics"] },
    4,
    3,
    "Leave_Report_Dynamics_December_2026.xlsx",
  ],
  [
    "employee",
    { ...month, employees: ["E003"] },
    0.5,
    1,
    "Leave_Report_December_2026.xlsx",
  ],
  [
    "custom",
    { ...month, start: "2026-12-03", end: "2026-12-07" },
    2.5,
    3,
    "Leave_Report_2026-12-03_to_2026-12-07.xlsx",
  ],
] as [string, Filters, number, number, string][]) {
  test(
    name + " workbook has matching application rows and reconciled summaries",
    async () => {
      const db = fixture(),
        rows = applicationDetails(db, f, "HR Admin", "E002");
      assert.equal(rows.length, count);
      assert.equal(workbookName(f), file);
      const book = await buildLeaveWorkbook(rows),
        reread = new ExcelJS.Workbook();
      await reread.xlsx.load(await book.xlsx.writeBuffer());
      assert.deepEqual(
        reread.worksheets.map((s) => s.name),
        ["Leave Details", "Department Summary", "Employee Summary"],
      );
      const sheet = reread.worksheets[0];
      assert.deepEqual(
        (sheet.getRow(1).values as unknown[]).slice(1),
        detailHeaders,
      );
      assert.equal(sheet.rowCount, count + 2);
      assert.equal(sheet.getCell(sheet.rowCount, 10).value, expected);
      for (const s of reread.worksheets.slice(1))
        assert.equal(s.getCell(s.rowCount, s.columnCount).value, expected);
      assert.equal(sheet.getCell("L2").value, "Original reason, unchanged.");
      assert.ok(sheet.getCell("G2").value instanceof Date);
      assert.equal(sheet.getCell("G2").numFmt, "dd/mm/yyyy");
      assert.equal(sheet.getCell("N2").value, "Approved");
      assert.equal(sheet.views[0].state, "frozen");
      assert.ok(sheet.autoFilter);
      if (name === "monthly") {
        assert.equal(sheet.getCell("G2").text.includes("Nov"), true);
        assert.equal(sheet.getCell("I2").value, 4);
        assert.equal(sheet.getCell("J2").value, 3);
      }
    },
  );
}
test("export scoping applies before summaries, even with forged employee filters", () => {
  const db = fixture();
  const all = { ...month, status: "" };
  for (const s of ["Pending", "Cancelled", "Rejected"])
    assert.equal(
      applicationDetails(db, { ...all, status: s }, "Super Admin", "E001")
        .length,
      1,
    );
  assert.equal(
    applicationDetails(db, { ...all, employees: ["E003"] }, "Employee", "E002")
      .length,
    0,
  );
  assert.equal(
    applicationDetails(db, all, "Manager", "E002").every(
      (r) => r.employee.id === "E002",
    ),
    true,
  );
  assert.equal(
    applicationDetails(
      db,
      { ...month, location: "Unknown" },
      "HR Admin",
      "E002",
    ).length,
    0,
  );
  assert.equal(applicationDetails(db, all, "HR Admin", "E002").length, 7);
});
test("yearly trends retain twelve months; monthly and employee selections follow the reporting period", () => {
  const db = fixture(),
    year = chartModel(db, month, "Yearly Leave Trend"),
    dec = chartModel(db, month, "Monthly Leave Trend");
  assert.equal(year.items.length, 12);
  assert.equal(year.items[0].value, 1);
  assert.equal(dec.items.length, 1);
  assert.equal(dec.items[0].value, 4.5);
  assert.equal(
    chartModel(
      db,
      { ...month, status: "Pending" },
      "Department-wise Leaves",
    ).items.reduce((n, r) => n + r.value, 0),
    1,
  );
  assert.equal(
    chartModel(db, { ...month, employees: ["E003"] }, "Employee-wise Leaves")
      .items[0].value,
    0.5,
  );
});
