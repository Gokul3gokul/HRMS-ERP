import { Row } from "./catalog";

export type Column = { key: string; label: string; type?: string };
export type Rule = { field: string; op: string; value: string; end: string };
export type View = {
  columns: string[];
  widths: Record<string, number>;
  rules: Rule[];
  join: "AND" | "OR";
  sort: string;
  descending: boolean;
  size: number;
  base: string;
  quick?: Record<string, string[]>;
};
export const employeeColumns: Column[] = [
  ["name", "Employee Name"],
  ["id", "Employee ID"],
  ["dept", "Department"],
  ["title", "Designation"],
  ["status", "Status"],
  ["email", "Work Email"],
  ["manager", "Reporting Manager"],
  ["location", "Work Location"],
  ["date", "Joining Date", "date"],
  ["employmentType", "Employment Type"],
  ["branch", "Branch"],
  ["shift", "Shift"],
  ["phone", "Phone Number"],
].map(([key, label, type]) => ({ key, label, type }));

export function operators(type?: string) {
  return [
    "Equals",
    "Does Not Equal",
    ...(type === "date" || type === "number"
      ? [
          "Greater Than",
          "Less Than",
          type === "date" ? "Date Range" : "Between",
        ]
      : ["Contains", "Does Not Contain", "Begins With", "Ends With"]),
    "Is Empty",
    "Is Not Empty",
  ];
}
export function matches(row: Row, rule: Rule, column: Column) {
  const raw = (row[column.key] || "").toLowerCase(),
    value = rule.value.toLowerCase();
  const a = column.type === "number" ? Number(raw) : raw,
    b = column.type === "number" ? Number(value) : value;
  switch (rule.op) {
    case "Is Empty":
      return !raw;
    case "Is Not Empty":
      return !!raw;
    case "Equals":
      return a === b;
    case "Does Not Equal":
      return a !== b;
    case "Contains":
      return raw.includes(value);
    case "Does Not Contain":
      return !raw.includes(value);
    case "Begins With":
      return raw.startsWith(value);
    case "Ends With":
      return raw.endsWith(value);
    case "Greater Than":
      return !!raw && a > b;
    case "Less Than":
      return !!raw && a < b;
    default:
      return (
        !!raw &&
        a >= b &&
        a <=
          (column.type === "number" ? Number(rule.end) : rule.end.toLowerCase())
      );
  }
}
