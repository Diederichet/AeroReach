import { useMemo, useState } from "react";
import type { Snapshot } from "../domain/models";
import { readLibrary } from "../storage/trips";
import { compareSaved } from "../simulation/savedComparison";
import { inventory } from "../simulation/sensitivity";
import { engine, type Metrics } from "../simulation/intelligence";
import { downloadTrip } from "../integrations/tripExport";
const outputs: [keyof Metrics, string][] = [
  ["modeled", "Modeled distance (NM)"],
  ["air", "Airborne (min)"],
  ["engine", "Engine time (min)"],
  ["time", "Elapsed (min)"],
  ["burn", "Burn (US gal)"],
  ["remaining", "Remaining (US gal)"],
  ["margin", "Reserve margin (US gal)"],
  ["value", "Fuel value (USD)"],
  ["expenditure", "Purchases (USD)"],
  ["cost", "Total (USD)"],
  ["perTraveler", "USD per traveler"],
];
const format = (v: unknown) =>
  typeof v === "number"
    ? v.toLocaleString("en-US", { maximumFractionDigits: 3 })
    : String(v ?? "—");
export function SavedAnalysis({ data }: { data: Snapshot }) {
  const [{ trips, warning }] = useState(() => {
    try {
      return readLibrary();
    } catch {
      return {
        trips: [],
        warning: "Saved trips could not be read. Check browser storage.",
      };
    }
  });
  const [left, setLeft] = useState(0),
    [right, setRight] = useState(1),
    [changed, filter] = useState(false);
  const a = trips[left],
    b = trips[right];
  const report = useMemo(
    () =>
      a && b && a !== b ? compareSaved(a, b, inventory(data.airports)) : null,
    [a, b, data],
  );
  function choose(label: string, value: number, set: (i: number) => void) {
    return (
      <label>
        {label}
        <select value={value} onChange={(e) => set(Number(e.target.value))}>
          {trips.map((t, i) => (
            <option value={i} key={t.name}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <section className="panel content">
      <h2>Compare saved trips</h2>
      {warning && <p role="alert">{warning}</p>}
      {trips.length < 2 ? (
        <p>
          Save two named itineraries in <a href="#trip">Trip Simulator</a> to
          compare their original aircraft, activities and costs.
        </p>
      ) : (
        <>
          <div className="inputs">
            {choose("Baseline trip", left, setLeft)}
            {choose("Alternative trip", right, setRight)}
          </div>
          {report && a && b ? (
            <>
              <p>
                Each trip uses its saved billing rules and aircraft. Differences
                include all changed assumptions.
              </p>
              <div
                className="table-scroll"
                role="region"
                aria-label="Saved trip comparison"
                tabIndex={0}
              >
                <table>
                  <thead>
                    <tr>
                      <th>Result</th>
                      <th>{a.name}</th>
                      <th>{b.name}</th>
                      <th>Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th>Status</th>
                      {[report.left, report.right].map((r, i) => (
                        <td key={i}>
                          {r.error ||
                            r.metrics?.warnings.join(" ") ||
                            "Completed"}
                        </td>
                      ))}
                      <td>—</td>
                    </tr>
                    {outputs.map(([k, title]) => {
                      const first = report.left.metrics?.[k],
                        second = report.right.metrics?.[k];
                      return (
                        <tr key={k}>
                          <th scope="row">{title}</th>
                          <td>{format(first)}</td>
                          <td>{format(second)}</td>
                          <td>
                            {typeof first === "number" &&
                            typeof second === "number"
                              ? format(second - first)
                              : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <h3>{report.changes.length} changed assumptions</h3>
              <label className="filter-check">
                <input
                  type="checkbox"
                  checked={changed}
                  onChange={(e) => filter(e.target.checked)}
                />{" "}
                Show changes only
              </label>
              <div
                className="table-scroll"
                tabIndex={0}
                role="region"
                aria-label="Saved assumptions"
              >
                <table>
                  <thead>
                    <tr>
                      <th>Assumption</th>
                      <th>{a.name}</th>
                      <th>{b.name}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(changed ? report.changes : report.rows).map((r) => (
                      <tr key={r.label}>
                        <th scope="row">{r.label}</th>
                        <td>{format(r.left)}</td>
                        <td>
                          {r.changed ? (
                            <strong>Changed · {format(r.right)}</strong>
                          ) : (
                            format(r.right)
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                className="button primary"
                onClick={() =>
                  downloadTrip(
                    JSON.stringify(
                      { schema: 1, engine, snapshot: data.meta, ...report },
                      null,
                      2,
                    ),
                    "json",
                    "aeroreach-saved-trips",
                  )
                }
              >
                Export both trips and differences
              </button>
            </>
          ) : (
            <p role="status">Select two different trips.</p>
          )}
        </>
      )}
    </section>
  );
}
