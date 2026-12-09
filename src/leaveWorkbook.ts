import type { Worksheet, CellValue } from "exceljs";
import { DB, Row, isHR } from "./catalog";
import {
  Filters,
  cohort,
  leaveUnits,
  ledger,
  months,
  monthEnd,
} from "./workforce";

export const leaveStatuses = ["Approved", "Pending", "Rejected", "Cancelled"];
export const detailHeaders = [
  "S.No",
  "Employee ID",
  "Employee Name",
  "Department",
  "Designation",
  "Work Location",
  "Leave Start Date",
  "Leave End Date",
  "Total Leave Days",
  "Leave Days Within Selected Period",
  "Leave Type",
  "Reason for Leave",
  "Applied Date",
  "Leave Status",
  "Reporting Manager",
  "Approved By",
  "Approved Date",
  "Manager Remarks",
];
export type ApplicationDetail = {
  request: Row;
  employee: Row;
  manager: string;
  total: number;
  within: number;
};
export function canExportPerson(role: string, me: string, e: Row) {
  return isHR(role) || e.id === me || (role === "Manager" && e.manager === me);
}
export function applicationDetails(
  db: DB,
  f: Filters,
  role: string,
  me: string,
  candidates = db.Leave,
): ApplicationDetail[] {
  const staff = new Map(
      cohort(db, f)
        .filter((e) => canExportPerson(role, me, e))
        .map((e) => [e.id, e]),
    ),
    names = new Map(db.Employees.map((e) => [e.id, e.name]));
  const matches = candidates
    .filter(
      (r) =>
        staff.has(r.person) &&
        r.date <= f.end &&
        r.end >= f.start &&
        (!f.status || r.status === f.status) &&
        (!f.type || r.type === f.type),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  if (!matches.length) return [];
  const start = matches.reduce((d, r) => (d < r.date ? d : r.date), f.start),
    end = matches.reduce((d, r) => (d > r.end ? d : r.end), f.end);
  const approved = new Map<string, { total: number; within: number }>();
  for (const u of ledger(db, start, end)) {
    const days = approved.get(u.id) || { total: 0, within: 0 };
    days.total += u.amount;
    if (u.date >= f.start && u.date <= f.end) days.within += u.amount;
    approved.set(u.id, days);
  }
  return matches.map((request) => {
    const employee = staff.get(request.person)!;
    const units = request.status === "Approved" ? [] : leaveUnits(db, request);
    return {
      request,
      employee,
      manager: names.get(employee.manager) || "",
      ...(request.status === "Approved"
        ? approved.get(request.id) || { total: 0, within: 0 }
        : {
            total: units.reduce((a, u) => a + u.amount, 0),
            within: units
              .filter((u) => u.date >= f.start && u.date <= f.end)
              .reduce((a, u) => a + u.amount, 0),
          }),
    };
  });
}
export function workbookName(f: Filters) {
  const ym = f.start.slice(0, 7),
    y = ym.slice(0, 4);
  const period =
    f.start === y + "-01-01" && f.end === y + "-12-31"
      ? y
      : f.start === ym + "-01" && f.end === monthEnd(ym)
        ? months[+ym.slice(5) - 1] + "_" + y
        : f.start + "_to_" + f.end;
  return (
    [
      "Leave_Report",
      ...(f.departments.length === 1
        ? [
            f.departments[0]
              .replace(/[^\p{L}\p{N} -]/gu, "")
              .trim()
              .replace(/ +/g, "_"),
          ]
        : []),
      period,
    ].join("_") + ".xlsx"
  );
}
const dateCell = (day?: string) =>
  day ? new Date(day.slice(0, 10) + "T00:00:00Z") : null;
function formatSheet(
  sheet: Worksheet,
  headers: string[],
  rows: CellValue[][],
  totals: CellValue[],
  dateCols: number[] = [],
) {
  sheet.addRow(headers);
  rows.forEach((row) => sheet.addRow(row));
  const footer = sheet.addRow(totals);
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, rows.length + 1), column: headers.length },
  };
  sheet.eachRow((row, i) => {
    for (let c = 1; c <= headers.length; c++) {
      const cell = row.getCell(c);
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: {
          argb:
            i === 1
              ? "FFF47A20"
              : i === footer.number
                ? "FFFCEFE5"
                : i % 2 === 0
                  ? "FFFFFFFF"
                  : "FFF6F7F9",
        },
      };
      cell.font = {
        name: "Calibri",
        size: 11,
        bold: i === 1 || i === footer.number,
        color: { argb: "FF172031" },
      };
      cell.alignment = {
        vertical: "middle",
        wrapText: i === 1 || c === 12 || c === 18,
      };
      if (dateCols.includes(c) && cell.value instanceof Date)
        cell.numFmt = "dd/mm/yyyy";
    }
    if (i === 1) row.height = 32;
  });
  headers.forEach((h, i) => {
    const col = sheet.getColumn(i + 1);
    let width = h.length + 3;
    col.eachCell((c) => {
      width = Math.max(
        width,
        c.value instanceof Date ? 13 : String(c.value ?? "").length + 2,
      );
    });
    col.width = Math.min(i === 11 || i === 17 ? 58 : 42, width);
  });
}
export async function buildLeaveWorkbook(details: ApplicationDetail[]) {
  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  book.creator = "QubeSpace LLP";
  const sheet = book.addWorksheet("Leave Details");
  const rows = details.map(
    ({ employee: e, request: r, manager, total, within }, i) => [
      i + 1,
      e.id,
      e.name,
      e.dept,
      e.title,
      e.location,
      r.date && dateCell(r.date),
      dateCell(r.end),
      total,
      within,
      r.type,
      r.note || "",
      dateCell(r.appliedDate),
      r.status,
      manager,
      r.status === "Approved" ? r.approvedBy || "" : "",
      r.status === "Approved" ? dateCell(r.approvedDate) : null,
      r.managerRemarks || "",
    ],
  );
  const approved = details.filter((x) => x.request.status === "Approved"),
    totals: CellValue[] = Array(18).fill(null);
  totals[0] = "Approved total";
  totals[8] = approved.reduce((a, r) => a + r.total, 0);
  totals[9] = approved.reduce((a, r) => a + r.within, 0);
  formatSheet(sheet, detailHeaders, rows, totals, [7, 8, 13, 17]);
  const fills: Record<string, string> = {
    Approved: "FFDCF3E4",
    Pending: "FFFFE9B8",
    Rejected: "FFFBDADA",
    Cancelled: "FFE8EAED",
  };
  details.forEach(({ request: r }, i) => {
    sheet.getCell(i + 2, 14).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: fills[r.status] || "FFFFFFFF" },
    };
  });
  for (const byEmployee of [false, true]) {
    const groups = new Map<string, ApplicationDetail[]>();
    for (const d of details) {
      const k = byEmployee ? d.employee.id : d.employee.dept;
      const values = groups.get(k) || [];
      values.push(d);
      groups.set(k, values);
    }
    const names = byEmployee
      ? ["Employee ID", "Employee Name", "Department"]
      : ["Department"];
    const counts = (v: ApplicationDetail[]) => [
      v.length,
      ...leaveStatuses.map(
        (s) => v.filter((r) => r.request.status === s).length,
      ),
      v
        .filter((r) => r.request.status === "Approved")
        .reduce((n, r) => n + r.within, 0),
    ];
    const s = book.addWorksheet(
      byEmployee ? "Employee Summary" : "Department Summary",
    );
    formatSheet(
      s,
      [
        ...names,
        "Applications",
        ...leaveStatuses,
        "Approved Days Within Period",
      ],
      [...groups.values()].map((v) => [
        ...(byEmployee
          ? [v[0].employee.id, v[0].employee.name, v[0].employee.dept]
          : [v[0].employee.dept]),
        ...counts(v),
      ]),
      ["Total", ...Array(names.length - 1).fill(null), ...counts(details)],
    );
  }
  return book;
}
