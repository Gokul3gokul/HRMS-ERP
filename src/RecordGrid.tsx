import { useState, ReactNode } from "react";
import { Row } from "./catalog";
import { useApp, Empty, Badge } from "./ui";
import { Column, View, operators, matches } from "./viewModel";
import { downloadExcel } from "./excelDownload";
import "./crm.css";

type Library = { views: Record<string, View>; default: string };
export type GridTabs = {
  initial?: string;
  render: (base: string, select: (s: string) => void) => ReactNode;
};
type Props = {
  tabs?: GridTabs;
  name: string;
  fields: Column[];
  defaults: string[];
  rows: Row[];
  systems?: Record<string, (r: Row) => boolean>;
  open?: (r: Row) => void;
  quickTools?: (
    values: Record<string, string[]>,
    set: (key: string, values: string[]) => void,
  ) => ReactNode;
  action?: (r: Row) => ReactNode;
};
export function RecordGrid({
  name,
  fields,
  defaults,
  rows,
  systems = { "All Records": () => true },
  open,
  action,
  quickTools,
  tabs,
}: Props) {
  const { role, me, toast } = useApp(),
    key = JSON.stringify(["qs.views", role, me, name]);
  const first = Object.keys(systems)[0];
  const initial = (base: string): View => ({
    base,
    columns: defaults,
    widths: {},
    rules: [],
    join: "AND",
    sort: "",
    descending: false,
    size: 10,
  });
  const [lib, setLib] = useState<Library>(() => {
    try {
      return (
        JSON.parse(localStorage.getItem(key) || "null") || {
          views: {},
          default: first,
        }
      );
    } catch {
      return { views: {}, default: first };
    }
  });
  const [selected, select] = useState(tabs?.initial || lib.default);
  const [view, set] = useState<View>(
    () => lib.views[selected] || initial(systems[selected] ? selected : first),
  );
  const [panel, show] = useState(""),
    [draft, edit] = useState(view),
    [search, query] = useState(""),
    [available, find] = useState("");
  const [page, paginate] = useState(1),
    [checks, check] = useState<string[]>([]),
    [title, rename] = useState("");
  const field = (k: string) => fields.find((f) => f.key === k);
  const cols = view.columns.filter((k) => field(k));
  const filtered = rows
    .filter(
      (r) =>
        Object.entries(view.quick || {}).every(
          ([key, values]) => !values.length || values.includes(r[key]),
        ) &&
        (systems[view.base] || systems[first])(r) &&
        fields.some((f) =>
          (r[f.key] || "").toLowerCase().includes(search.toLowerCase()),
        ) &&
        (!view.rules.length ||
          view.rules[view.join === "AND" ? "every" : "some"]((rule) => {
            const f = field(rule.field);
            return !!f && matches(r, rule, f);
          })),
    )
    .sort((a, b) =>
      view.sort
        ? (a[view.sort] || "").localeCompare(b[view.sort] || "", undefined, {
            numeric: true,
          }) * (view.descending ? -1 : 1)
        : 0,
    );
  const pages = Math.max(1, Math.ceil(filtered.length / view.size)),
    current = Math.min(page, pages),
    visible = filtered.slice((current - 1) * view.size, current * view.size);
  function persist(next: Library) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setLib(next);
      return true;
    } catch {
      toast("View preferences could not be saved.");
      return false;
    }
  }
  function choose(s: string) {
    select(s);
    set(lib.views[s] || initial(s));
    paginate(1);
    check([]);
  }
  function configure(s: string) {
    edit(structuredClone(view));
    find("");
    rename("");
    show(s);
  }
  function move(k: string, index: number) {
    const columns = draft.columns.filter((c) => c !== k);
    columns.splice(Math.max(0, index), 0, k);
    edit({ ...draft, columns });
  }
  function saveAs(replace: boolean) {
    const s = title.trim();
    if (!s || Object.hasOwn(systems, s) || Object.hasOwn(lib.views, s)) {
      toast("Choose an unused view name.");
      return;
    }
    const views = { ...lib.views, [s]: view };
    if (replace) delete views[selected];
    if (
      persist({
        views,
        default: replace && lib.default === selected ? s : lib.default,
      })
    ) {
      select(s);
      show("");
    }
  }
  async function exportRows(onlySelected: boolean) {
    try {
      const { default: ExcelJS } = await import("exceljs");
      const wb = new ExcelJS.Workbook(),
        sheet = wb.addWorksheet("Records");
      sheet.addRow(cols.map((k) => field(k)!.label));
      filtered
        .filter((r) => !onlySelected || checks.includes(r.id))
        .forEach((r) => sheet.addRow(cols.map((k) => r[k] || "")));
      downloadExcel((await wb.xlsx.writeBuffer()) as BlobPart, name + ".xlsx");
    } catch {
      toast("Excel export failed.");
    }
  }
  return (
    <>
      {tabs?.render(view.base, choose)}
      {quickTools?.(view.quick || {}, (k, values) => {
        set({ ...view, quick: { ...view.quick, [k]: values } });
        paginate(1);
      })}
      <div className="table-tools">
        <select
          aria-label="Current view"
          value={selected}
          onChange={(e) => choose(e.target.value)}
        >
          <optgroup label="System Views">
            {Object.keys(systems).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </optgroup>
          <optgroup label="Personal Views">
            {Object.keys(lib.views)
              .filter((s) => !systems[s])
              .map((s) => (
                <option key={s}>{s}</option>
              ))}
          </optgroup>
        </select>
        <input
          aria-label={"Search " + name}
          placeholder={"Search " + name}
          value={search}
          onChange={(e) => {
            query(e.target.value);
            paginate(1);
          }}
        />
        {["Edit Columns", "Edit Filters", "View Configuration"].map((s) => (
          <button className="secondary" key={s} onClick={() => configure(s)}>
            {s}
          </button>
        ))}
        <select
          aria-label="Excel export"
          value=""
          onChange={(e) => exportRows(e.target.value === "selected")}
        >
          <option value="">Export Excel</option>
          <option>Current View Columns</option>
          <option
            value="selected"
            disabled={!filtered.some((r) => checks.includes(r.id))}
          >
            Selected Records
          </option>
          <option>All Filtered Records</option>
        </select>
      </div>
      <div className="scroll">
        <table
          className="record-grid"
          style={{
            width: cols.reduce((n, k) => n + (view.widths[k] || 160), 140),
          }}
        >
          <colgroup>
            <col style={{ width: 42 }} />
            {cols.map((k) => (
              <col key={k} style={{ width: view.widths[k] || 160 }} />
            ))}
            <col style={{ width: 98 }} />
          </colgroup>
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="Select page"
                  checked={
                    !!visible.length &&
                    visible.every((r) => checks.includes(r.id))
                  }
                  onChange={(e) =>
                    check(
                      e.target.checked
                        ? [...new Set([...checks, ...visible.map((r) => r.id)])]
                        : checks.filter(
                            (id) => !visible.some((r) => r.id === id),
                          ),
                    )
                  }
                />
              </th>
              {cols.map((k) => (
                <th key={k}>
                  <button
                    onClick={() =>
                      set({
                        ...view,
                        sort: k,
                        descending: view.sort === k && !view.descending,
                      })
                    }
                  >
                    {field(k)!.label}{" "}
                    {view.sort === k ? (view.descending ? "↓" : "↑") : ""}
                  </button>
                  <span
                    className="resize-column"
                    onPointerDown={(e) => {
                      const x = e.clientX,
                        w = view.widths[k] || 160;
                      e.preventDefault();
                      const drag = new AbortController();
                      const options = { signal: drag.signal };
                      window.addEventListener(
                        "pointermove",
                        (event) => {
                          const width = Math.max(
                            70,
                            Math.min(600, w + event.clientX - x),
                          );
                          set((current) => ({
                            ...current,
                            widths: { ...current.widths, [k]: width },
                          }));
                        },
                        options,
                      );
                      for (const event of [
                        "pointerup",
                        "pointercancel",
                        "blur",
                      ]) {
                        window.addEventListener(
                          event,
                          () => drag.abort(),
                          options,
                        );
                      }
                    }}
                  />
                </th>
              ))}
              <th>Manage</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <tr key={r.id}>
                <td>
                  <input
                    aria-label={"Select " + r.id}
                    type="checkbox"
                    checked={checks.includes(r.id)}
                    onChange={(e) =>
                      check(
                        e.target.checked
                          ? [...checks, r.id]
                          : checks.filter((x) => x !== r.id),
                      )
                    }
                  />
                </td>
                {cols.map((k) => (
                  <td key={k}>
                    {k === "status" ? (
                      <Badge s={r[k] || "—"} />
                    ) : k === "name" && open ? (
                      <button className="cell-name" onClick={() => open(r)}>
                        {r[k]}
                      </button>
                    ) : (
                      r[k] || "—"
                    )}
                  </td>
                ))}
                <td>
                  {action ? (
                    action(r)
                  ) : (
                    <button className="manage" onClick={() => open?.(r)}>
                      Manage
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filtered.length && <Empty />}
      </div>
      <div className="pager">
        <label>
          Rows{" "}
          <select
            value={view.size}
            onChange={(e) => {
              set({ ...view, size: +e.target.value });
              paginate(1);
            }}
          >
            {[5, 10, 25, 50, 100].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <small>
          {filtered.length} records · Page {current} of {pages}
        </small>
        <button disabled={current === 1} onClick={() => paginate(current - 1)}>
          Previous
        </button>
        <button
          disabled={current === pages}
          onClick={() => paginate(current + 1)}
        >
          Next
        </button>
      </div>
      {panel && (
        <div role="dialog" className="crm-drawer" aria-label={panel}>
          <h2>{panel}</h2>
          {panel === "Edit Columns" ? (
            <>
              {draft.columns.map((k, i) => (
                <div
                  className="crm-control"
                  key={k}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData("text/plain", k)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    const from = e.dataTransfer.getData("text/plain");
                    if (draft.columns.includes(from)) move(from, i);
                  }}
                >
                  <strong>{field(k)?.label}</strong>
                  <label>
                    Width{" "}
                    <input
                      type="number"
                      min="70"
                      max="600"
                      value={draft.widths[k] || 160}
                      onChange={(e) =>
                        edit({
                          ...draft,
                          widths: {
                            ...draft.widths,
                            [k]: Math.min(600, Math.max(70, +e.target.value)),
                          },
                        })
                      }
                    />
                  </label>
                  <button disabled={!i} onClick={() => move(k, i - 1)}>
                    Move Up
                  </button>
                  <button
                    disabled={i === draft.columns.length - 1}
                    onClick={() => move(k, i + 1)}
                  >
                    Move Down
                  </button>
                  <button
                    disabled={draft.columns.length === 1}
                    onClick={() =>
                      edit({
                        ...draft,
                        columns: draft.columns.filter((c) => c !== k),
                      })
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
              <h3>Add Columns</h3>
              <input
                placeholder="Search available fields"
                value={available}
                onChange={(e) => find(e.target.value)}
              />
              {fields
                .filter(
                  (f) =>
                    !draft.columns.includes(f.key) &&
                    f.label.toLowerCase().includes(available.toLowerCase()),
                )
                .map((f) => (
                  <button
                    key={f.key}
                    onClick={() =>
                      edit({ ...draft, columns: [...draft.columns, f.key] })
                    }
                  >
                    Add {f.label}
                  </button>
                ))}
            </>
          ) : panel === "Edit Filters" ? (
            <>
              <select
                value={draft.join}
                onChange={(e) =>
                  edit({ ...draft, join: e.target.value as View["join"] })
                }
              >
                <option>AND</option>
                <option>OR</option>
              </select>
              {draft.rules.map((r, i) => {
                const f = field(r.field)!;
                const patch = (p: Partial<typeof r>) =>
                  edit({
                    ...draft,
                    rules: draft.rules.map((x, j) =>
                      i === j ? { ...x, ...p } : x,
                    ),
                  });
                return (
                  <div className="crm-control" key={i}>
                    <select
                      value={r.field}
                      onChange={(e) =>
                        patch({
                          field: e.target.value,
                          op: "Equals",
                          value: "",
                          end: "",
                        })
                      }
                    >
                      {fields.map((f) => (
                        <option key={f.key} value={f.key}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={r.op}
                      onChange={(e) => patch({ op: e.target.value })}
                    >
                      {operators(f.type).map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                    {!r.op.includes("Empty") && (
                      <input
                        type={f.type || "text"}
                        value={r.value}
                        onChange={(e) => patch({ value: e.target.value })}
                      />
                    )}
                    {["Between", "Date Range"].includes(r.op) && (
                      <input
                        type={f.type}
                        value={r.end}
                        onChange={(e) => patch({ end: e.target.value })}
                      />
                    )}
                    <button
                      onClick={() =>
                        edit({
                          ...draft,
                          rules: draft.rules.filter((_, j) => j !== i),
                        })
                      }
                    >
                      Remove
                    </button>
                  </div>
                );
              })}
              <button
                onClick={() =>
                  edit({
                    ...draft,
                    rules: [
                      ...draft.rules,
                      {
                        field: fields[0].key,
                        op: "Equals",
                        value: "",
                        end: "",
                      },
                    ],
                  })
                }
              >
                Add condition
              </button>
            </>
          ) : (
            <>
              <p>
                {selected}
                {selected === lib.default ? " · Default view" : ""}
              </p>
              <button
                onClick={() => {
                  if (
                    persist({
                      ...lib,
                      views: { ...lib.views, [selected]: view },
                    })
                  )
                    show("");
                }}
              >
                Save View
              </button>
              <input
                placeholder="Personal view name"
                value={title}
                onChange={(e) => rename(e.target.value)}
              />
              <button onClick={() => saveAs(false)}>Save As New View</button>
              {!systems[selected] && (
                <>
                  <button onClick={() => saveAs(true)}>
                    Rename Personal View
                  </button>
                  <button
                    onClick={() => {
                      const views = { ...lib.views };
                      delete views[selected];
                      if (
                        persist({
                          views,
                          default:
                            lib.default === selected ? first : lib.default,
                        })
                      ) {
                        choose(first);
                        show("");
                      }
                    }}
                  >
                    Delete Personal View
                  </button>
                </>
              )}
              <button
                onClick={() => {
                  if (
                    persist({
                      ...lib,
                      default: selected,
                      views: { ...lib.views, [selected]: view },
                    })
                  )
                    show("");
                }}
              >
                Set as Default View
              </button>
              <button
                onClick={() => {
                  const v = initial(view.base);
                  if (
                    persist({ ...lib, views: { ...lib.views, [selected]: v } })
                  ) {
                    set(v);
                    show("");
                  }
                }}
              >
                Reset View
              </button>
            </>
          )}
          {panel !== "View Configuration" && (
            <>
              <button
                onClick={() =>
                  edit(
                    panel === "Edit Columns"
                      ? { ...draft, columns: defaults, widths: {} }
                      : { ...draft, rules: [], join: "AND" },
                  )
                }
              >
                Reset to Default
              </button>
              <button
                className="primary"
                onClick={() => {
                  if (
                    persist({
                      ...lib,
                      views: { ...lib.views, [selected]: draft },
                    })
                  ) {
                    set(draft);
                    paginate(1);
                    show("");
                  }
                }}
              >
                Apply Changes
              </button>
            </>
          )}
          <button onClick={() => show("")}>Cancel</button>
        </div>
      )}
    </>
  );
}
