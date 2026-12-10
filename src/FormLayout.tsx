import { useState } from "react";
import { useApp } from "./ui";
import { isHR } from "./catalog";

export type LayoutField = { key: string; label: string; required?: boolean };
type Setting = {
  key: string;
  section: string;
  hidden?: boolean;
  wide?: boolean;
  locked?: boolean;
};
export function useFormLayout(
  name: string,
  fields: LayoutField[],
  groups: Record<string, string[]>,
) {
  const { role, change, db } = useApp();
  const base = Object.entries(groups).flatMap(([section, keys]) =>
    keys.map((key) => ({ key, section }) as Setting),
  );
  const restore = () => {
    try {
      const raw: Setting[] = JSON.parse(
        db.FormLayouts?.find((x) => x.id === name)?.layout || "[]",
      );
      const valid = raw.filter((s) => fields.some((f) => f.key === s.key));
      return [
        ...valid,
        ...base.filter((s) => !valid.some((v) => v.key === s.key)),
      ];
    } catch {
      return base;
    }
  };
  const settings = restore(),
    [draft, edit] = useState<Setting[] | null>(null),
    [preview, see] = useState(false);
  const active = preview && draft ? draft : settings;
  const sections = Object.fromEntries(
    [...new Set(active.map((x) => x.section))].map((s) => [
      s,
      active
        .filter(
          (x) =>
            x.section === s &&
            (!x.hidden || fields.find((f) => f.key === x.key)?.required),
        )
        .map((x) => x.key),
    ]),
  );
  const patch = (key: string, props: Partial<Setting>) =>
    edit(draft!.map((s) => (s.key === key ? { ...s, ...props } : s)));
  const shift = (key: string, i: number) => {
    const list = [...draft!],
      index = list.findIndex((x) => x.key === key);
    list.splice(i, 0, ...list.splice(index, 1));
    edit(list);
  };
  const controls = isHR(role) && (
    <>
      <button
        type="button"
        className="secondary"
        onClick={() => {
          edit(settings);
          see(false);
        }}
      >
        Configure Form
      </button>
      {draft && (
        <div className="crm-drawer" role="dialog" aria-label="Configure form">
          <h2>Configure form</h2>
          {!preview && (
            <section>
              <h3>Tab order</h3>
              {[...new Set(draft.map((x) => x.section))].map(
                (section, i, order) => {
                  function move(delta: number) {
                    const next = [...order];
                    next.splice(i + delta, 0, ...next.splice(i, 1));
                    edit(
                      next.flatMap((s) =>
                        draft!.filter((f) => f.section === s),
                      ),
                    );
                  }
                  return (
                    <div className="crm-control" key={section}>
                      <b>{section}</b>
                      <button
                        type="button"
                        disabled={!i}
                        onClick={() => move(-1)}
                      >
                        Move Up
                      </button>
                      <button
                        type="button"
                        disabled={i === order.length - 1}
                        onClick={() => move(1)}
                      >
                        Move Down
                      </button>
                    </div>
                  );
                },
              )}
            </section>
          )}
          {preview ? (
            <>
              {Object.entries(sections).map(([s, keys]) => (
                <section key={s}>
                  <h3>{s}</h3>
                  <div className="crm-fields">
                    {keys.map((k) => (
                      <label
                        className={
                          active.find((x) => x.key === k)?.wide
                            ? "crm-wide"
                            : ""
                        }
                        key={k}
                      >
                        {fields.find((f) => f.key === k)?.label}
                        <input disabled />
                      </label>
                    ))}
                  </div>
                </section>
              ))}
            </>
          ) : (
            draft.map((s, i) => {
              const f = fields.find((f) => f.key === s.key)!;
              return (
                <div className="crm-control" key={s.key}>
                  <strong>{f.label}</strong>
                  <label>
                    Section{" "}
                    <select
                      value={s.section}
                      onChange={(e) =>
                        patch(s.key, { section: e.target.value })
                      }
                    >
                      {Object.keys(groups).map((g) => (
                        <option key={g}>{g}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    disabled={!i}
                    onClick={() => shift(s.key, i - 1)}
                  >
                    Move Up
                  </button>
                  <button
                    type="button"
                    disabled={i === draft.length - 1}
                    onClick={() => shift(s.key, i + 1)}
                  >
                    Move Down
                  </button>
                  {(["hidden", "wide", "locked"] as const).map((k, j) => (
                    <label key={k}>
                      <input
                        type="checkbox"
                        disabled={!!f.required && k !== "wide"}
                        checked={!!s[k]}
                        onChange={(e) =>
                          patch(s.key, { [k]: e.target.checked })
                        }
                      />
                      {["Hide", "Full width", "Read-only"][j]}
                    </label>
                  ))}
                </div>
              );
            })
          )}
          <button type="button" onClick={() => see(!preview)}>
            {preview ? "Continue configuring" : "Preview Form"}
          </button>
          <button type="button" onClick={() => edit(base)}>
            Restore Default Layout
          </button>
          <button
            type="button"
            onClick={() => {
              if (
                change("Updated " + name + " form layout", (d) => {
                  d.FormLayouts = [
                    ...(d.FormLayouts || []).filter((x) => x.id !== name),
                    { id: name, layout: JSON.stringify(draft) },
                  ];
                })
              ) {
                edit(null);
                see(false);
              }
            }}
          >
            Save Layout
          </button>
          <button
            type="button"
            onClick={() => {
              edit(null);
              see(false);
            }}
          >
            Cancel
          </button>
        </div>
      )}
    </>
  );
  return {
    controls,
    sections,
    setting: (key: string) => active.find((x) => x.key === key),
  };
}
