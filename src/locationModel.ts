import { DB, Row, id, today, offset } from "./catalog";

export const home = "Work from home";
export const officeFor = (d: DB, e: Row) =>
  d.OfficeLocations.find((o) => o.id === e.officeId);
export const hasHome = (e: Row) => [home, "Hybrid"].includes(e.location);
export const hasOffice = (e: Row) => ["Office", "Hybrid"].includes(e.location);
export function coordinates(lat: string, lon: string) {
  return (
    [lat, lon].every(
      (s) => typeof s === "string" && s.trim() && Number.isFinite(+s),
    ) &&
    Math.abs(+lat) <= 90 &&
    Math.abs(+lon) <= 180
  );
}
export function validFence(r: Row) {
  return (
    coordinates(r.lat, r.lon) && Number.isFinite(+r.radius) && +r.radius > 0
  );
}
export function saveOffice(d: DB, o: Row) {
  if (!o.name.trim() || !o.address.trim() || !validFence(o))
    throw Error(
      "Enter an office name, address, valid coordinates and positive radius.",
    );
  if (
    o.status !== "Active" &&
    d.Employees.some((e) => !e.deleted && hasOffice(e) && e.officeId === o.id)
  )
    throw Error("Reassign employees before deactivating this office.");
  const existing = d.OfficeLocations.find((x) => x.id === o.id);
  if (existing) Object.assign(existing, o);
  else d.OfficeLocations.push({ ...o });
}
export function defaultAssignment(d: DB, e: Row, index = d.Employees.length) {
  if (hasOffice(e))
    e.officeId ||=
      d.OfficeLocations.find((o) => o.status === "Active")?.id || "";
  if (hasHome(e) && !validFence(e))
    Object.assign(e, {
      lat: (12.425 + (index % 100) * 0.0002).toFixed(6),
      lon: (71.245 + (index % 100) * 0.0003).toFixed(6),
      radius: d.LocationSettings[0].radius,
      homeName: "Home",
    });
  e.assignmentStatus ||= "Active";
}
export function assign(d: DB, e: Row) {
  if (hasOffice(e) && officeFor(d, e)?.status !== "Active")
    throw Error("Select an active office.");
  if (hasHome(e) && !validFence(e))
    throw Error("Enter valid home coordinates and a positive radius.");
  if (hasHome(e)) e.homeName = e.homeName?.trim() || "Home";
  if (!hasHome(e))
    for (const k of ["lat", "lon", "radius", "homeName"]) delete e[k];
  if (!hasOffice(e)) delete e.officeId;
  e.assignmentStatus ||= "Active";
}
export function migrateLocations(d: DB) {
  if (d.OfficeLocations) return d;
  d.OfficeLocations = [
    {
      id: "office-quay",
      name: "Juniper Quay",
      address: "18 Juniper Walk, West Quay",
      lat: "12.420000",
      lon: "71.240000",
      radius: "50",
      status: "Active",
    },
  ];
  d.KioskDevices = [
    {
      id: "KSK-001",
      name: "Juniper reception",
      officeId: "office-quay",
      type: "Tablet",
      date: offset(-7),
      last: "—",
      status: "Active",
    },
  ];
  d.LocationEvents = [];
  d.LocationRequests = [];
  d.LocationSettings = [{ id: "settings", radius: "50" }];
  d.Employees.forEach((e, i) => {
    defaultAssignment(d, e, i);
    if (i < 8)
      d.LocationEvents.push({
        id: id(),
        person: e.id,
        name: e.name,
        dept: e.dept,
        location: e.location,
        date: offset(-2),
        start: "09:00",
        end: "17:00",
        hours: "8.00",
        lat: e.lat || "12.420000",
        lon: e.lon || "71.240000",
        distance: e.location === "Field" ? "—" : "0",
        status: "Check-in Allowed",
      });
  });
  return d;
}
export function distance(lat: number, lon: number, a: number, b: number) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((a - lat) * rad) / 2) ** 2 +
    Math.cos(lat * rad) *
      Math.cos(a * rad) *
      Math.sin(((b - lon) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function evaluate(d: DB, e: Row, lat: string, lon: string) {
  let meters: number | undefined,
    radius: string | undefined,
    place = "";
  const result = (status: string) => ({ status, meters, radius, place });
  if (!coordinates(lat, lon)) return result("Invalid simulated coordinates");
  if (e.assignmentStatus === "Inactive")
    return result("Location Assignment Inactive");
  if (e.location === "Field") return result("Check-in Allowed");
  const office = officeFor(d, e);
  const fences: [string, Row][] = [];
  if (hasOffice(e) && office?.status === "Active" && validFence(office))
    fences.push(["Office", office]);
  if (hasHome(e) && validFence(e)) fences.push(["Home", e]);
  if (!fences.length)
    return result(
      hasOffice(e) && office?.status === "Inactive"
        ? "Location Assignment Inactive"
        : hasOffice(e) && (!office || !validFence(office))
          ? "Office Location Not Configured"
          : "Home Location Not Configured",
    );
  const checks = fences
    .map(([label, f]) => ({
      label,
      dist: distance(+lat, +lon, +f.lat, +f.lon),
      r: f.radius,
    }))
    .sort((a, b) => a.dist - b.dist);
  const hit = checks.find((x) => x.dist <= +x.r);
  const best = hit || checks[0];
  meters = best.dist;
  radius = best.r;
  place = best.label;
  return result(hit ? "Check-in Allowed" : "Outside Allowed Radius");
}
export function punch(
  d: DB,
  person: string,
  lat: string,
  lon: string,
  date: string,
  time: string,
  out: boolean,
) {
  const e = d.Employees.find((x) => x.id === person && !x.deleted);
  if (
    !e ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  )
    throw Error("Select an employee, date and time.");
  if (
    d.Attendance.some(
      (x) => x.person === person && x.status === "Clocked in" && !x.simulated,
    )
  )
    throw Error("Close the attendance clock before starting a simulation.");
  const day = d.LocationEvents.filter(
    (x) => x.person === person && x.date === date && x.attendanceId,
  );
  const open = d.LocationEvents.find(
    (x) => x.person === person && x.attendanceId && !x.end,
  );
  let att = d.Attendance.find((x) => x.person === person && x.date === date);
  const minutes = (t: string) =>
    Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  if (out) {
    if (
      !open ||
      open.date !== date ||
      time <= open.start ||
      att?.id !== open.attendanceId ||
      !att
    )
      throw Error(
        "Choose a check-out time after this session started on the same date.",
      );
    open.end = time;
    open.hours = ((minutes(time) - minutes(open.start)) / 60).toFixed(2);
    att.end = time;
    att.hours = (
      day.reduce((n, x) => n + minutes(x.end) - minutes(x.start), 0) / 60
    ).toFixed(2);
    att.status =
      +att.hours < 5 ? "Half-day" : att.start > "09:15" ? "Late" : "Present";
    return;
  }
  const v = evaluate(d, e, lat, lon);
  if (open || day.some((x) => x.end > time))
    throw Error("Close the previous session and choose a later check-in time.");
  const event: Row = {
    id: id(),
    person,
    name: e.name,
    dept: e.dept,
    location: e.location,
    place: v.place,
    date,
    start: time,
    end: "",
    hours: "",
    lat,
    lon,
    distance: v.meters?.toFixed(1) || "—",
    status: v.status,
  };
  if (v.status === "Check-in Allowed") {
    if (att && !att.simulated)
      throw Error(
        "An attendance record already exists for this date. Select another simulation date.",
      );
    if (!att) {
      att = { id: id(), person, date, start: time, simulated: "yes" };
      d.Attendance.unshift(att);
    }
    att.status = "Clocked in";
    att.end = "";
    att.stamp = String(new Date(date + "T" + time).getTime());
    event.attendanceId = att.id;
  }
  d.LocationEvents.unshift(event);
}
export function auditLocations(
  before: DB,
  after: DB,
  role: string,
  actor: string,
) {
  for (const office of after.OfficeLocations) {
    const old = before.OfficeLocations.find((o) => o.id === office.id);
    if (old && Object.keys(office).every((k) => office[k] === old[k])) continue;
    after.Audit.unshift({
      id: id(),
      person: "all",
      role,
      time: new Date().toISOString(),
      name:
        "Office configuration ? " +
        office.name +
        " ? radius " +
        (old?.radius || "?") +
        " ? " +
        office.radius +
        " m",
      modifiedBy: actor,
      previousCategory: old ? "Office" : "",
      newCategory: "Office",
      previousRadius: old?.radius || "",
      newRadius: office.radius,
    });
  }
  const fields = [
    "location",
    "officeId",
    "lat",
    "lon",
    "radius",
    "assignmentStatus",
    "homeName",
  ];
  for (const e of after.Employees) {
    const old = before.Employees.find((x) => x.id === e.id);
    const radii = (d: DB, r?: Row) =>
      r
        ? [hasOffice(r) && officeFor(d, r)?.radius, hasHome(r) && r.radius]
            .filter(Boolean)
            .join(" / ") || "—"
        : "—";
    const prev = radii(before, old),
      next = radii(after, e);
    if (old && fields.every((k) => old[k] === e[k]) && prev === next) continue;
    const name =
      "Work location · " +
      (old?.location || "Unassigned") +
      " → " +
      e.location +
      " · radius " +
      prev +
      " → " +
      next +
      " m";
    after.Audit.unshift({
      id: id(),
      person: e.id,
      role,
      time: new Date().toISOString(),
      name,
      modifiedBy: actor,
      previousCategory: old?.location || "",
      newCategory: e.location,
      previousRadius: prev,
      newRadius: next,
    });
    after.History.unshift({ id: id(), ref: e.id, date: today(), name });
  }
}
