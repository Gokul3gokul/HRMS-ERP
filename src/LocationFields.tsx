import React, { useId, useRef, useState } from "react";
import { Crosshair, Minus, Plus } from "lucide-react";
import { DB, Row } from "./catalog";
import { coordinates, hasOffice, hasHome, officeFor } from "./locationModel";

export function GeoMap({
  lat,
  lon,
  radius,
  select,
}: {
  lat: string;
  lon: string;
  radius: string;
  select?: (lat: string, lon: string) => void;
}) {
  const initial = () => (coordinates(lat, lon) ? [+lat, +lon] : [12.42, 71.24]);
  const [center, C] = useState(initial),
    [zoom, Z] = useState(1);
  const pattern = useId();
  const svg = useRef<SVGSVGElement>(null);
  const scale = 1.6 / zoom,
    lonScale = 111195 * Math.max(0.001, Math.cos((center[0] * Math.PI) / 180));
  const x = 300 + ((+lon - center[1]) * lonScale) / scale,
    y = 170 - ((+lat - center[0]) * 111195) / scale;
  function pick(ev: React.PointerEvent<SVGSVGElement>) {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix || !select) return;
    const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(
      matrix.inverse(),
    );
    select(
      Math.max(
        -90,
        Math.min(90, center[0] - ((p.y - 170) * scale) / 111195),
      ).toFixed(6),
      Math.max(
        -180,
        Math.min(180, center[1] + ((p.x - 300) * scale) / lonScale),
      ).toFixed(6),
    );
  }
  return (
    <div className="geo-map">
      <svg
        ref={svg}
        viewBox="0 0 600 340"
        aria-label="Fictional location map"
        onPointerDown={(e) => {
          if (select) {
            e.currentTarget.setPointerCapture(e.pointerId);
            pick(e);
          }
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) pick(e);
        }}
      >
        <defs>
          <pattern
            id={pattern}
            width="86"
            height="58"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-18)"
          >
            <rect width="86" height="58" fill="#f9faf4" />
            <rect x="5" y="5" width="75" height="47" rx="5" fill="#e7e6dc" />
            <rect x="11" y="11" width="24" height="18" rx="2" fill="#d8d7cc" />
            <rect x="40" y="14" width="31" height="29" rx="2" fill="#deddd2" />
          </pattern>
        </defs>
        <rect width="600" height="340" fill={`url(#${pattern})`} />
        <g transform={`translate(300 170) scale(${zoom}) translate(-300 -170)`}>
          <path
            d="M-120 220 Q120 85 280 264 T800 220"
            stroke="#b8dce2"
            strokeWidth="34"
            fill="none"
          />
          <path d="M-40 40 L140 20 204 106 75 164Z" fill="#cbdcc0" />
          <path
            d="M-100 330 L700 -15 M245 -40 Q230 100 308 190 T380 400"
            stroke="#e0cda6"
            strokeWidth="16"
            fill="none"
          />
          <path
            d="M-100 330 L700 -15 M245 -40 Q230 100 308 190 T380 400"
            stroke="#fff4d7"
            strokeWidth="11"
            fill="none"
          />
          <g fill="#607065" fontSize="11" letterSpacing="1.2">
            <text x="45" y="80">
              JUNIPER PARK
            </text>
            <text x="395" y="83">
              WEST QUAY
            </text>
            <text x="106" y="299">
              MILL WALK
            </text>
          </g>
        </g>
        {coordinates(lat, lon) && (
          <g transform={`translate(${x} ${y})`}>
            <circle
              r={Math.max(0, +radius || 0) / scale}
              fill="#ff762c"
              fillOpacity=".18"
              stroke="#e96a28"
              strokeWidth="2"
            />
            <path
              d="M0 0Q-14 -15 -14 -23a14 14 0 1 1 28 0Q14 -15 0 0"
              fill="#e96720"
              stroke="white"
              strokeWidth="2"
            />
            <circle cy="-23" r="4" fill="white" />
          </g>
        )}
      </svg>
      <div className="geo-controls">
        {[
          [Plus, "Zoom in", () => Z(Math.min(16, zoom * 2))],
          [Minus, "Zoom out", () => Z(Math.max(0.125, zoom / 2))],
          [Crosshair, "Recenter", () => C(initial())],
        ].map(([Icon, title, fn]) => {
          const I = Icon as typeof Plus;
          return (
            <button
              type="button"
              key={String(title)}
              title={String(title)}
              aria-label={String(title)}
              onClick={fn as () => void}
            >
              <I size={17} />
            </button>
          );
        })}
      </div>
      <small>
        Simulated map · {lat}, {lon}
      </small>
    </div>
  );
}

export function Input({
  label,
  value,
  onChange,
  type = "text",
  min,
  max,
}: {
  label: string;
  value?: string;
  onChange: (s: string) => void;
  type?: string;
  min?: number;
  max?: number;
}) {
  return (
    <label>
      {label}
      <input
        required
        type={type}
        step="any"
        min={min}
        max={max}
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
export function FenceFields({
  v,
  update,
}: {
  v: Record<string, string>;
  update: (k: string, s: string) => void;
}) {
  const suggestions = useId();
  return (
    <>
      <Input
        label="Latitude"
        type="number"
        min={-90}
        max={90}
        value={v.lat}
        onChange={(s) => update("lat", s)}
      />
      <Input
        label="Longitude"
        type="number"
        min={-180}
        max={180}
        value={v.lon}
        onChange={(s) => update("lon", s)}
      />
      <label>
        Allowed radius (meters)
        <input
          type="number"
          required
          step="any"
          min="0.000001"
          list={suggestions}
          value={v.radius || ""}
          onChange={(e) => update("radius", e.target.value)}
        />
        <datalist id={suggestions}>
          {[50, 80, 100, 150, 200].map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
      </label>
    </>
  );
}
export function AssignmentFields({
  db,
  v,
  update,
}: {
  db: DB;
  v: Record<string, string>;
  update: (k: string, s: string) => void;
}) {
  const e = v as Row;
  return (
    <div className="geo-fields">
      {hasOffice(e) && (
        <>
          <label>
            Assigned office
            <select
              required
              value={e.officeId || ""}
              onChange={(ev) => update("officeId", ev.target.value)}
            >
              <option value="">Select an active office</option>
              {db.OfficeLocations.filter((o) => o.status === "Active").map(
                (o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ),
              )}
            </select>
          </label>
          <p>Office radius · {officeFor(db, e)?.radius || "—"} m</p>
        </>
      )}
      {hasHome(e) && (
        <>
          <Input
            label="Assigned home location"
            value={v.homeName ?? "Home"}
            onChange={(s) => update("homeName", s)}
          />
          <FenceFields v={v} update={update} />
          <GeoMap
            lat={v.lat}
            lon={v.lon}
            radius={v.radius}
            select={(a, b) => {
              update("lat", a);
              update("lon", b);
            }}
          />
        </>
      )}
      {e.location === "Field" && <p>Anywhere check-in enabled</p>}
      <label>
        Assignment status
        <select
          value={v.assignmentStatus || "Active"}
          onChange={(ev) => update("assignmentStatus", ev.target.value)}
        >
          <option>Active</option>
          <option>Inactive</option>
        </select>
      </label>
    </div>
  );
}
