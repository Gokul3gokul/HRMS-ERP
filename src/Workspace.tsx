import { downloadExcel } from "./excelDownload";
import React, { useState } from "react";
import { Plus, Search } from "lucide-react";
import { id, isHR, locations, Row, today } from "./catalog";
import { useApp, Panel, Badge, Empty } from "./ui";
import { AssignmentFields, FenceFields, GeoMap, Input } from "./LocationFields";
import {
  assign,
  evaluate,
  hasHome,
  hasOffice,
  home,
  officeFor,
  punch,
  saveOffice,
} from "./locationModel";
import "./workspace.css";

import {
  filterHistory,
  historyWorkbook,
  histKeys,
  histHeads,
  label,
} from "./locationHistory";
const opt = (s: string) => <option key={s}>{s}</option>;
function usePeople() {
  const { db, role, me } = useApp();
  return db.Employees.filter(
    (e) =>
      !e.deleted &&
      (isHR(role) || e.id === me || (role === "Manager" && e.manager === me)),
  );
}
function Table({
  heads,
  rows,
}: {
  heads: string[];
  rows: { id: string; cells: React.ReactNode[] }[];
}) {
  return (
    <div className="geo-table">
      <table>
        <thead>
          <tr>
            {heads.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              {r.cells.map((c, i) => (
                <td key={i}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <Empty />}
    </div>
  );
}
function Office() {
  const { db, change } = useApp();
  const [v, V] = useState<Row>({ ...db.OfficeLocations[0] });
  const update = (k: string, s: string) => V((v) => ({ ...v, [k]: s }));
  return (
    <Panel
      title="Office configuration"
      side={
        <button
          className="secondary"
          onClick={() =>
            V({
              id: id(),
              name: "",
              address: "",
              lat: "12.420000",
              lon: "71.240000",
              radius: db.LocationSettings[0].radius,
              status: "Active",
            })
          }
        >
          <Plus size={15} />
          Add office
        </button>
      }
    >
      <label>
        Office branch
        <select
          value={db.OfficeLocations.some((o) => o.id === v.id) ? v.id : ""}
          onChange={(e) =>
            V({ ...db.OfficeLocations.find((o) => o.id === e.target.value)! })
          }
        >
          {!db.OfficeLocations.some((o) => o.id === v.id) && (
            <option value="">New office</option>
          )}
          {db.OfficeLocations.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name} · {o.status}
            </option>
          ))}
        </select>
      </label>
      <div className="geo-split">
        <GeoMap
          key={v.id}
          lat={v.lat}
          lon={v.lon}
          radius={v.radius}
          select={(lat, lon) => V({ ...v, lat, lon })}
        />
        <form
          className="geo-fields"
          onSubmit={(e) => {
            e.preventDefault();
            change("Saved office · " + v.name, (d) => saveOffice(d, v));
          }}
        >
          <Input
            label="Office name"
            value={v.name}
            onChange={(s) => update("name", s)}
          />
          <FenceFields v={v} update={update} />
          <Input
            label="Office address"
            value={v.address}
            onChange={(s) => update("address", s)}
          />
          <label>
            Status
            <select
              value={v.status}
              onChange={(e) => update("status", e.target.value)}
            >
              {["Active", "Inactive"].map(opt)}
            </select>
          </label>
          <button className="primary">Save Location</button>
        </form>
      </div>
    </Panel>
  );
}
function EmployeePicker({
  people,
  value,
  select,
}: {
  people: Row[];
  value: string;
  select: (s: string) => void;
}) {
  const [q, Q] = useState("");
  return (
    <>
      <label>
        Search employees
        <input
          type="search"
          placeholder="Name or employee ID"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
      </label>
      <label>
        Employee
        <select required value={value} onChange={(e) => select(e.target.value)}>
          <option value="">Select employee</option>
          {people
            .filter(
              (e) =>
                e.id === value ||
                (e.name + " " + e.id).toLowerCase().includes(q.toLowerCase()),
            )
            .map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} · {e.id}
              </option>
            ))}
        </select>
      </label>
    </>
  );
}
function Editor({
  category,
  employee,
  remove = false,
}: {
  category: string;
  employee?: Row;
  remove?: boolean;
}) {
  const { db, modal, change } = useApp(),
    people = usePeople();
  const draft = (e?: Row): Row => ({
    ...{ id: "", radius: db.LocationSettings[0].radius },
    ...e,
    location: remove ? "" : category,
  });
  const [v, V] = useState(draft(employee));
  const update = (k: string, s: string) => V((x) => ({ ...x, [k]: s }));
  return (
    <form
      className="geo-form"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (
          change(
            "Updated work location · " + v.name,
            (d) => {
              const current = d.Employees.find(
                (e) => e.id === v.id && !e.deleted,
              );
              if (!current) throw Error("Select an existing employee.");
              for (const k of [
                "location",
                "officeId",
                "homeName",
                "lat",
                "lon",
                "radius",
                "assignmentStatus",
              ])
                current[k] = v[k] || "";
              assign(d, current);
            },
            v.id,
          )
        )
          modal(null);
      }}
    >
      {employee ? (
        <h3>
          {employee.name} · {employee.id}
        </h3>
      ) : (
        <EmployeePicker
          value={v.id}
          people={people}
          select={(s) => V(draft(people.find((e) => e.id === s)))}
        />
      )}
      <p>Department · {v.dept || "—"}</p>
      {remove && (
        <label>
          New work location category
          <select
            required
            value={v.location}
            onChange={(e) => update("location", e.target.value)}
          >
            <option value="">Select a replacement category</option>
            {locations
              .filter((s) => s !== category)
              .map((s) => (
                <option key={s} value={s}>
                  {label(s)}
                </option>
              ))}
          </select>
        </label>
      )}
      {v.location && <AssignmentFields db={db} v={v} update={update} />}
      <div className="buttons">
        <button type="button" className="secondary" onClick={() => modal(null)}>
          Cancel
        </button>
        <button className="primary">Save assignment</button>
      </div>
    </form>
  );
}
function Assignments({
  category,
  title,
  description,
}: {
  category: string;
  title: string;
  description?: string;
}) {
  const { db, role, modal, change } = useApp(),
    people = usePeople(),
    admin = isHR(role);
  const [q, Q] = useState(""),
    [dept, D] = useState(""),
    [page, P] = useState(0);
  const rows = people.filter(
    (e) =>
      e.location === category &&
      (!dept || e.dept === dept) &&
      (e.name + " " + e.id).toLowerCase().includes(q.toLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(rows.length / 5)),
    at = Math.min(page, pages - 1);
  const open = (e?: Row, remove = false) =>
    modal({
      title: remove
        ? "Replace location assignment"
        : (e ? "Edit" : "Add") + " " + label(category) + " assignment",
      content: <Editor category={category} employee={e} remove={remove} />,
    });
  const office = ["Hybrid", "Office"].includes(category),
    fixed = [home, "Hybrid"].includes(category);
  return (
    <Panel
      title={title}
      side={
        admin && (
          <button className="primary" onClick={() => open()}>
            <Plus size={15} />
            Add employee
          </button>
        )
      }
    >
      {description && <p>{description}</p>}
      <div className="geo-tools">
        <label>
          <Search size={15} />
          <input
            aria-label={"Search " + title}
            placeholder="Search by name or ID"
            value={q}
            onChange={(e) => {
              Q(e.target.value);
              P(0);
            }}
          />
        </label>
        <select
          aria-label={"Department for " + title}
          value={dept}
          onChange={(e) => {
            D(e.target.value);
            P(0);
          }}
        >
          <option value="">All departments</option>
          {[...new Set(people.map((e) => e.dept))].map(opt)}
        </select>
      </div>
      <Table
        heads={[
          "Employee name",
          "Employee ID",
          "Department",
          ...(office ? ["Assigned office"] : []),
          ...(fixed ? ["Home latitude", "Home longitude"] : []),
          ...(office || fixed ? ["Allowed radius"] : []),
          "Status",
          ...(admin ? ["Actions"] : []),
        ]}
        rows={rows.slice(at * 5, at * 5 + 5).map((e) => ({
          id: e.id,
          cells: [
            e.name,
            e.id,
            e.dept,
            ...(office ? [officeFor(db, e)?.name || "Unassigned"] : []),
            ...(fixed ? [e.lat, e.lon] : []),
            ...(office || fixed
              ? [(fixed ? e.radius : officeFor(db, e)?.radius) || "—"].map(
                  (s) => s + " m",
                )
              : []),
            <Badge s={e.assignmentStatus || "Active"} />,
            ...(admin
              ? [
                  <div className="geo-actions">
                    <button onClick={() => open(e)}>Edit</button>
                    {fixed && (
                      <button
                        onClick={() =>
                          modal({
                            title: e.name + " · Home location",
                            content: (
                              <GeoMap
                                lat={e.lat}
                                lon={e.lon}
                                radius={e.radius}
                              />
                            ),
                          })
                        }
                      >
                        View location
                      </button>
                    )}
                    {category === "Field" && (
                      <button
                        onClick={() =>
                          change(
                            "Changed field assignment status",
                            (d) => {
                              const r = d.Employees.find((x) => x.id === e.id)!;
                              r.assignmentStatus =
                                r.assignmentStatus === "Inactive"
                                  ? "Active"
                                  : "Inactive";
                            },
                            e.id,
                          )
                        }
                      >
                        {e.assignmentStatus === "Inactive"
                          ? "Activate"
                          : "Deactivate"}
                      </button>
                    )}
                    {category !== "Office" && (
                      <button
                        className="geo-delete"
                        onClick={() => open(e, true)}
                      >
                        {category === "Field" ? "Remove" : "Delete"}
                      </button>
                    )}
                  </div>,
                ]
              : []),
          ],
        }))}
      />
      <div className="geo-pages">
        <small>{rows.length} employees</small>
        <button disabled={!at} onClick={() => P(at - 1)}>
          Previous
        </button>
        {at + 1} / {pages}
        <button disabled={at + 1 === pages} onClick={() => P(at + 1)}>
          Next
        </button>
      </div>
    </Panel>
  );
}
function Simulation() {
  const { db, change } = useApp(),
    people = usePeople();
  const [person, S] = useState(people[0]?.id || ""),
    [lat, A] = useState("12.420000"),
    [lon, B] = useState("71.240000"),
    [date, D] = useState(today()),
    [time, T] = useState("09:00");
  const e = people.find((x) => x.id === person);
  if (!e)
    return (
      <Panel title="Test Check-in">
        <EmployeePicker people={people} value={person} select={S} />
      </Panel>
    );
  const v = evaluate(db, e, lat, lon),
    open = db.LocationEvents.find(
      (x) => x.person === person && x.attendanceId && !x.end,
    ),
    last = db.LocationEvents.find(
      (x) => x.person === person && x.date === date && x.attendanceId,
    );
  return (
    <Panel title="Test Check-in">
      <div className="geo-split">
        <GeoMap
          lat={lat}
          lon={lon}
          radius="0"
          select={(a, b) => {
            A(a);
            B(b);
          }}
        />
        <div className="geo-fields">
          <EmployeePicker people={people} value={person} select={S} />
          <Input
            label="Simulated latitude"
            value={lat}
            type="number"
            min={-90}
            max={90}
            onChange={A}
          />
          <Input
            label="Simulated longitude"
            value={lon}
            type="number"
            min={-180}
            max={180}
            onChange={B}
          />
          <Input label="Date" type="date" value={date} onChange={D} />
          <Input label="Simulated time" type="time" value={time} onChange={T} />
          <div className="geo-actions">
            {[
              ...(hasOffice(e) ? [officeFor(db, e)] : []),
              ...(hasHome(e) ? [e] : []),
            ]
              .filter((f): f is Row => !!f)
              .map((f) => (
                <button
                  key={f.id}
                  onClick={() => {
                    A(f.lat);
                    B(f.lon);
                  }}
                >
                  {f === e ? "Use home" : "Use office"}
                </button>
              ))}
          </div>
        </div>
      </div>
      <div className="geo-result">
        <b>
          {e.name} · {label(e.location)}
        </b>
        <span>Allowed radius · {v.radius ? v.radius + " m" : "—"}</span>
        <span>
          Distance · {v.meters === undefined ? "—" : v.meters.toFixed(1) + " m"}
        </span>
        <strong>{v.status}</strong>
      </div>
      {e.location === "Hybrid" && last && (
        <p>
          {open
            ? open.place + " session in progress"
            : "Off the clock · travel break excluded from working hours"}
        </p>
      )}
      <button
        className="primary"
        onClick={() =>
          change(
            open ? "Simulated check-out" : v.status,
            (d) => punch(d, person, lat, lon, date, time, !!open),
            person,
          )
        }
      >
        {open ? "Check out" : "Record simulated check-in"}
      </button>
    </Panel>
  );
}
function History() {
  const { db, toast } = useApp(),
    people = usePeople(),
    [f, F] = useState<Record<string, string>>({});
  const rows = filterHistory(db.LocationEvents, people, f);
  async function download() {
    try {
      downloadExcel(await historyWorkbook(rows), "Location History.xlsx");
    } catch {
      toast("Excel export failed.");
    }
  }
  return (
    <Panel
      title="Check-in and check-out events"
      side={
        <button className="primary" onClick={download}>
          Export to Excel
        </button>
      }
    >
      <div className="geo-fields">
        {Object.entries({
          person: people.map((e) => [e.id, e.name]),
          dept: [...new Set(people.map((e) => e.dept))].map((s) => [s, s]),
          location: locations.map((s) => [s, label(s)]),
          status: [...new Set(db.LocationEvents.map((r) => r.status))].map(
            (s) => [s, s],
          ),
        }).map(([k, opts], i) => (
          <label key={k}>
            {["Employee", "Department", "Work location", "Check-in status"][i]}
            <select
              value={f[k] || ""}
              onChange={(e) => F({ ...f, [k]: e.target.value })}
            >
              <option value="">All</option>
              {opts.map(([s, n]) => (
                <option key={s} value={s}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        ))}
        {["from", "to"].map((k, i) => (
          <label key={k}>
            {i ? "End date" : "Start date"}
            <input
              type="date"
              value={f[k] || ""}
              onChange={(e) => F({ ...f, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <Table
        heads={histHeads}
        rows={rows.map((r) => ({
          id: r.id,
          cells: histKeys.map((k) => r[k] || "—"),
        }))}
      />
    </Panel>
  );
}
function Devices() {
  const { db, change } = useApp();
  const [v, V] = useState<Row | null>(null);
  return (
    <Panel
      title="Registered devices"
      side={
        <button
          className="primary"
          onClick={() =>
            V({
              id: "",
              name: "",
              type: "Tablet",
              officeId: "",
              status: "Active",
              date: today(),
              last: "—",
            })
          }
        >
          Add device
        </button>
      }
    >
      {v && (
        <form
          className="geo-fields"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (
              change("Saved kiosk · " + v.name, (d) => {
                if (d.KioskDevices.some((x) => x.id === v.id) && !v.editing)
                  throw Error("Device ID already exists.");
                const { editing, ...r } = v;
                d.KioskDevices = [
                  ...d.KioskDevices.filter((x) => x.id !== r.id),
                  r,
                ];
              })
            )
              V(null);
          }}
        >
          <Input
            label="Device name"
            value={v.name}
            onChange={(name) => V({ ...v, name })}
          />
          <label>
            Device ID
            <input
              required
              readOnly={!!v.editing}
              value={v.id}
              onChange={(e) => V({ ...v, id: e.target.value.trim() })}
            />
          </label>
          <label>
            Assigned office
            <select
              required
              value={v.officeId}
              onChange={(e) => V({ ...v, officeId: e.target.value })}
            >
              <option value="">Select office</option>
              {db.OfficeLocations.filter(
                (o) => o.status === "Active" || o.id === v.officeId,
              ).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          <Input
            label="Device type"
            value={v.type}
            onChange={(type) => V({ ...v, type })}
          />
          <button className="primary">Save device</button>
          <button type="button" onClick={() => V(null)}>
            Cancel
          </button>
        </form>
      )}
      <Table
        heads={[
          "Device name",
          "Device ID",
          "Assigned office",
          "Type",
          "Registration date",
          "Last activity",
          "Status",
          "Actions",
        ]}
        rows={db.KioskDevices.map((r) => ({
          id: r.id,
          cells: [
            r.name,
            r.id,
            officeFor(db, r)?.name,
            r.type,
            r.date,
            r.last,
            <Badge s={r.status} />,
            <div className="geo-actions">
              <button onClick={() => V({ ...r, editing: "yes" })}>Edit</button>
              <button
                onClick={() =>
                  change("Changed kiosk status", (d) => {
                    const device = d.KioskDevices.find((x) => x.id === r.id)!;
                    device.status =
                      device.status === "Active" ? "Inactive" : "Active";
                  })
                }
              >
                {r.status === "Active" ? "Deactivate" : "Activate"}
              </button>
              <button
                className="geo-delete"
                onClick={() =>
                  change("Removed kiosk · " + r.name, (d) => {
                    d.KioskDevices = d.KioskDevices.filter(
                      (x) => x.id !== r.id,
                    );
                  })
                }
              >
                Remove
              </button>
            </div>,
          ],
        }))}
      />
    </Panel>
  );
}
function Settings() {
  const { db, change } = useApp(),
    [radius, R] = useState(db.LocationSettings[0].radius);
  return (
    <Panel title="Location defaults">
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          change("Updated default location radius", (d) => {
            if (!Number.isFinite(+radius) || +radius <= 0)
              throw Error("Enter a positive radius.");
            d.LocationSettings[0].radius = radius;
          });
        }}
      >
        <Input
          label="Default radius for new locations (meters)"
          type="number"
          value={radius}
          onChange={R}
        />
        <button className="primary">Save settings</button>
      </form>
    </Panel>
  );
}
export function Workspace({ page }: { page: string }) {
  const { db, role, me, change } = useApp(),
    [requested, R] = useState("Office");
  const admin = isHR(role);
  return (
    <div className="geo">
      <div className="page-title">
        <div>
          <h1>
            {page === "Office & Work Locations" ? "Office Location" : page}
          </h1>
          {page === "Office & Work Locations" && (
            <p>
              Employees must check in within the allowed radius of their
              assigned work location.
            </p>
          )}
        </div>
      </div>
      {page === "Location History" ? (
        <History />
      ) : page === "Kiosk Devices" ? (
        admin && <Devices />
      ) : page === "Settings" ? (
        admin && <Settings />
      ) : (
        <>
          {admin && <Office />}
          <Assignments category={home} title="Work From Home Locations" />
          <Assignments
            category="Hybrid"
            title="Hybrid Employees"
            description="Hybrid employees can check in from their assigned office or home location and can switch between these locations during the working day. Travel time between locations is not counted as working time."
          />
          <Assignments
            category="Field"
            title="Anywhere (Field Workers)"
            description="No location radius is enforced. These employees can check in from any location."
          />
          <Assignments category="Office" title="Office Employees" />
          {admin && <Simulation />}
          {role === "Employee" && (
            <Panel title="Request a location change">
              <select
                aria-label="Requested category"
                value={requested}
                onChange={(e) => R(e.target.value)}
              >
                {locations.map(opt)}
              </select>
              <button
                className="primary"
                onClick={() =>
                  change(
                    "Submitted location change request",
                    (d) => {
                      if (
                        d.LocationRequests.some(
                          (x) =>
                            x.person === me &&
                            x.location === requested &&
                            x.status === "Pending",
                        )
                      )
                        throw Error("This request is already pending.");
                      d.LocationRequests.unshift({
                        id: id(),
                        person: me,
                        location: requested,
                        date: today(),
                        status: "Pending",
                      });
                    },
                    me,
                  )
                }
              >
                Submit request
              </button>
              {db.LocationRequests.filter((x) => x.person === me).map((x) => (
                <p key={x.id}>
                  {x.date} · {label(x.location)} · {x.status}
                </p>
              ))}
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
