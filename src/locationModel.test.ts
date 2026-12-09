import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import { seed } from "./data";
import { attendanceStatus } from "./engine";
import { defaults, cohort } from "./workforce";
import { historyWorkbook, filterHistory } from "./locationHistory";
import {
  assign,
  auditLocations,
  coordinates,
  evaluate,
  home,
  migrateLocations,
  punch,
  saveOffice,
} from "./locationModel";

test("office edits validate coordinates and enforce active branch assignments", () => {
  const db = migrateLocations(seed()),
    [office] = db.OfficeLocations;
  const branch = {
    ...office,
    id: "branch",
    name: "Harbor branch",
    radius: "80",
  };
  saveOffice(db, branch);
  saveOffice(db, { ...branch, radius: "150" });
  assert.equal(
    db.OfficeLocations.find((x) => x.id === "branch")?.radius,
    "150",
  );
  assert.throws(() => saveOffice(db, { ...branch, lat: "91" }));
  const employee = db.Employees[0];
  Object.assign(employee, { location: "Office", officeId: branch.id });
  assign(db, employee);
  assert.throws(
    () => saveOffice(db, { ...branch, status: "Inactive" }),
    /Reassign/,
  );
  employee.officeId = office.id;
  saveOffice(db, { ...branch, status: "Inactive" });
  assert.throws(
    () => assign(db, { ...employee, officeId: branch.id }),
    /active office/,
  );
  assert.equal(coordinates("", "0"), false);
  assert.equal(coordinates("0", "-180"), true);
});

test("category changes persist on the employee, affect reports and capture audit details", () => {
  const db = migrateLocations(seed()),
    employee = db.Employees[0];
  const previous = structuredClone(db);
  Object.assign(employee, {
    location: home,
    lat: "12.425",
    lon: "71.245",
    radius: "100",
  });
  assign(db, employee);
  assert.equal(employee.officeId, undefined);
  assert.equal(
    evaluate(db, employee, employee.lat, employee.lon).status,
    "Check-in Allowed",
  );
  assert.equal(
    evaluate(db, employee, "12.43", employee.lon).status,
    "Outside Allowed Radius",
  );
  auditLocations(previous, db, "HR Admin", "E002");
  assert.equal(db.Audit[0].newCategory, home);
  assert.equal(db.Audit[0].newRadius, "100");
  assert.equal(db.Audit[0].modifiedBy, "E002");
  const restored = migrateLocations(JSON.parse(JSON.stringify(db)));
  assert.ok(
    cohort(restored, { ...defaults(), location: home }).some(
      (x) => x.id === employee.id,
    ),
  );
  assert.equal(restored.Employees[0].radius, "100");
  employee.location = "Field";
  assign(db, employee);
  assert.equal(employee.lat, undefined);
  assert.equal(evaluate(db, employee, "0", "0").status, "Check-in Allowed");
  employee.assignmentStatus = "Inactive";
  assert.equal(
    evaluate(db, employee, "0", "0").status,
    "Location Assignment Inactive",
  );
  assert.equal(db.Employees.length, previous.Employees.length);
});

test("hybrid punches record two sessions and exclude the travel break", () => {
  const db = migrateLocations(seed()),
    [office] = db.OfficeLocations,
    [employee] = db.Employees;
  Object.assign(employee, {
    location: "Hybrid",
    officeId: office.id,
    lat: "12.425",
    lon: "71.245",
    radius: "50",
  });
  assign(db, employee);
  const date = "2099-01-02";
  punch(db, employee.id, "0", "0", date, "08:50", false);
  assert.equal(
    db.Attendance.some((r) => r.date === date),
    false,
  );
  punch(db, employee.id, office.lat, office.lon, date, "09:00", false);
  punch(db, employee.id, "", "", date, "12:00", true);
  punch(db, employee.id, employee.lat, employee.lon, date, "13:00", false);
  punch(db, employee.id, "", "", date, "17:00", true);
  const attendance = db.Attendance.find((x) => x.date === date);
  assert.equal(attendance?.hours, "7.00");
  assert.equal(attendanceStatus(db, employee.id, date), "Present");
  assert.deepEqual(
    db.LocationEvents.filter((x) => x.attendanceId === attendance?.id).map(
      (x) => [x.place, x.hours],
    ),
    [
      ["Home", "4.00"],
      ["Office", "3.00"],
    ],
  );
});

test("history scope and filters are applied to every exported Excel row", async () => {
  const db = migrateLocations(seed());
  const [employee] = db.Employees;
  const records = filterHistory(db.LocationEvents, [employee], {
    person: employee.id,
    status: "Check-in Allowed",
  });
  assert.equal(records.length, 1);
  assert.equal(
    filterHistory(db.LocationEvents, [employee], { person: db.Employees[1].id })
      .length,
    0,
  );
  const excel = new ExcelJS.Workbook();
  await excel.xlsx.load(await historyWorkbook(records));
  const sheet = excel.getWorksheet("Location History")!;
  assert.equal(sheet.rowCount, 2);
  assert.equal(sheet.getCell("B2").value, employee.id);
});
