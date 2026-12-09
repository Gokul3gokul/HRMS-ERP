import { Row } from "./catalog";
import { home } from "./locationModel";
export const label = (s: string) => (s === home ? "Work From Home" : s);
export const histKeys = [
  "name",
  "person",
  "dept",
  "location",
  "date",
  "start",
  "end",
  "hours",
  "lat",
  "lon",
  "distance",
  "status",
];
export const histHeads = [
  "Employee name",
  "Employee ID",
  "Department",
  "Work location",
  "Date",
  "Check-in time",
  "Check-out time",
  "Total working hours",
  "Simulated latitude",
  "Simulated longitude",
  "Distance (m)",
  "Validation status",
];
export async function historyWorkbook(rows: Row[]) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook(),
    ws = wb.addWorksheet("Location History");
  ws.addRow(histHeads);
  rows.forEach((r) =>
    ws.addRow(
      histKeys.map((k) => (k === "location" ? label(r[k]) : r[k] || "")),
    ),
  );
  ws.getRow(1).font = { bold: true };
  ws.columns.forEach((c) => (c.width = 23));
  return wb.xlsx.writeBuffer();
}
export function filterHistory(
  events: Row[],
  people: Row[],
  f: Record<string, string>,
) {
  const allowed = new Set(people.map((person) => person.id));
  return events.filter(
    (r) =>
      allowed.has(r.person) &&
      ["person", "dept", "location", "status"].every(
        (k) => !f[k] || r[k] === f[k],
      ) &&
      (!f.from || r.date >= f.from) &&
      (!f.to || r.date <= f.to),
  );
}
