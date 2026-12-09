import { downloadExcel } from "./excelDownload";
import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { useApp } from "./ui";
import { Filters, defaults } from "./workforce";
import { FiltersPanel } from "./ReportFilters";
import { Row, isHR } from "./catalog";
import {
  applicationDetails,
  buildLeaveWorkbook,
  workbookName,
  canExportPerson,
} from "./leaveWorkbook";
export function LeaveExport({
  f,
  candidates,
}: {
  f: Filters;
  candidates?: Row[];
}) {
  const { db, role, me, toast } = useApp(),
    [busy, B] = useState(false),
    rows = useMemo(
      () => applicationDetails(db, f, role, me, candidates),
      [db, JSON.stringify(f), role, me, candidates],
    );
  async function download() {
    if (!rows.length || busy) return;
    B(true);
    try {
      const workbook = await buildLeaveWorkbook(rows);
      downloadExcel(await workbook.xlsx.writeBuffer(), workbookName(f));
      toast("Excel report generated · " + rows.length + " leave applications");
    } catch {
      toast("Excel export failed. Please retry.");
    } finally {
      B(false);
    }
  }
  return (
    <div className="export-row">
      <div>
        <b>Leave applications</b>
        <small aria-live="polite">
          {rows.length
            ? rows.length +
              " matching " +
              (rows.length === 1 ? "application" : "applications")
            : "No matching applications to export."}
          {!isHR(role) &&
            (role === "Manager"
              ? " · You and your direct reports"
              : " · Your own records")}
        </small>
      </div>
      <button
        className="primary"
        disabled={busy || !rows.length}
        onClick={download}
      >
        <Download size={16} />
        {busy ? "Generating workbook…" : "Export to Excel"}
      </button>
    </div>
  );
}
function ExportOptions({
  initial,
  candidates,
}: {
  initial: Filters;
  candidates?: Row[];
}) {
  const { db, me, role } = useApp(),
    [f, F] = useState(initial);
  return (
    <>
      <FiltersPanel
        db={db}
        f={f}
        set={F}
        staff={db.Employees.filter((e) => canExportPerson(role, me, e))}
      />
      <LeaveExport f={f} candidates={candidates} />
    </>
  );
}
export function ExportLauncher({
  initial,
  candidates,
}: {
  initial?: Partial<Filters>;
  candidates?: Row[];
}) {
  const { modal } = useApp();
  return (
    <button
      className="secondary"
      onClick={() =>
        modal({
          title: "Export leave applications",
          content: (
            <ExportOptions
              initial={{ ...defaults(), status: "Approved", ...initial }}
              candidates={candidates}
            />
          ),
        })
      }
    >
      <Download size={16} />
      Export to Excel
    </button>
  );
}
