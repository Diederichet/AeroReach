import { useEffect, useState } from "react";
import type { Airport, Snapshot } from "../domain/models";
import type { Profile } from "../domain/profiles";
import type { Scenario } from "../simulation/reach";
import type { Comparison, DiscoveryFilter } from "../simulation/discovery";
import { Dialog, AirportPicker } from "./ui";
const fixed = ["KGMU", "KGYH", "KAND", "KCEU"];
export function RegionalComparison({
  data,
  s,
  profile,
  filters,
  edges,
}: {
  data: Snapshot;
  s: Scenario;
  profile: Profile;
  filters: DiscoveryFilter;
  edges: number[];
}) {
  const [open, setOpen] = useState(false),
    [ids, setIds] = useState(() => [
      ...new Set([
        s.origin,
        ...fixed.filter((id) => data.airports.some((a) => a.ident === id)),
      ]),
    ]),
    [picker, setPicker] = useState(false);
  const [reply, setReply] = useState<{
    comparison?: Comparison;
    ms?: number;
    error?: string;
  }>({});
  useEffect(() => {
    setReply({});
    if (!open || ids.length < 2) return;
    let active = true;
    const worker = new Worker(
      new URL("../simulation/regional.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = (e) => active && setReply(e.data);
    worker.onerror = () =>
      active && setReply({ error: "Comparison worker unavailable." });
    worker.postMessage([data.airports, s, profile, ids, filters, edges]);
    return () => {
      active = false;
      worker.terminate();
    };
  }, [open, data, s, profile, ids, filters, edges]);
  const r = reply.comparison;
  function add(a: Airport) {
    setIds((list) => (list.includes(a.ident) ? list : [...list, a.ident]));
    setPicker(false);
  }
  return (
    <details
      className="panel content"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>Compare departure airports</summary>
      {open && (
        <>
          <h2>Regional accessibility</h2>
          <div className="trip-actions">
            {ids.map((id) => (
              <button
                key={id}
                onClick={() => setIds(ids.filter((x) => x !== id))}
                aria-label={"Remove origin " + id}
              >
                {id} ×
              </button>
            ))}
            <button onClick={() => setPicker(true)}>
              Add comparison origin
            </button>
          </div>
          {picker && (
            <Dialog
              title="Choose comparison departure"
              close={() => setPicker(false)}
            >
              <AirportPicker airports={data.airports} onPick={add} />
            </Dialog>
          )}
          <p>
            Snapshot {data.meta.retrieved} UTC · {profile.manufacturer}{" "}
            {profile.model} {profile.variant} · {s.minutes} min (
            {s.basis === "airMin"
              ? "airborne"
              : s.basis === "engineMin"
                ? "engine running"
                : "elapsed"}
            ) · {s.round ? "round trip" : "one way"}. Same applied scenario for
            every origin.
          </p>
          <p>
            Candidate scope: {s.type},{" "}
            {filters.region || "all snapshot regions"},{" "}
            {filters.municipality || "all reported municipalities and unknowns"}
            , search {filters.query || "(none)"},{" "}
            {filters.saved === null
              ? "all bookmarks and unsaved airports"
              : "saved airports only"}
            . All selected departure IDs are excluded for every origin.
            Result-view status and time-band selections do not narrow this
            comparison.
          </p>
          <p>
            Qualification: {s.fuel} US gal start; {s.reserve} US gal reserve
            plus {s.minMargin ?? 0} US gal margin; {s.minFt} ft minimum, surface{" "}
            {s.surface || "any"} (
            {s.sameRunway ? "same runway" : "airport aggregates"});{" "}
            {s.maxCost === null ? "no cost cap" : "USD " + s.maxCost + " cap"},
            {s.maxBurn === undefined
              ? "no burn cap"
              : s.maxBurn + " US gal burn cap"}
            ; {s.maxNm === undefined ? "no distance cap" : s.maxNm + " NM cap"};
            USD {s.price}/US gal and USD {s.hourlyUsd ?? 0}/engine h. Wind{" "}
            {s.wind} kt from {s.direction}°; distance ×{s.multiplier}; ground{" "}
            {s.ground} min, arrival {s.arrival} min, round-trip visit {s.dwell}{" "}
            min.
          </p>
          {ids.length < 2 ? (
            <p>Select at least two departure airports.</p>
          ) : reply.error ? (
            <p role="alert">{reply.error}</p>
          ) : !r ? (
            <p role="status">Comparing origins…</p>
          ) : (
            <>
              <p>
                Common denominator: {r.denominator} evaluated airports per
                origin · worker {reply.ms?.toFixed(0)} ms. Unobserved airports
                outside this snapshot are not failures.
              </p>
              <div
                className="table-scroll"
                tabIndex={0}
                role="region"
                aria-label="Origin comparison"
              >
                <table>
                  <thead>
                    <tr>
                      {[
                        "Origin",
                        "Qualifying",
                        "Share",
                        "Municipalities",
                        "States represented",
                        "Max modeled NM",
                        "Median time (min)",
                        "Median trip USD",
                        "Only this origin",
                      ].map((x) => (
                        <th key={x}>{x}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {r.summaries.map((v) => (
                      <tr key={v.id}>
                        <th>{v.id}</th>
                        <td>{v.count}</td>
                        <td>
                          {v.percent === null
                            ? "—"
                            : v.percent.toFixed(1) + "%"}
                        </td>
                        <td>{v.municipalities}</td>
                        <td>{v.states.join(", ") || "—"}</td>
                        <td>{v.maximum?.toFixed(1) ?? "—"}</td>
                        <td>{v.time?.toFixed(1) ?? "—"}</td>
                        <td>{v.cost?.toFixed(2) ?? "—"}</td>
                        <td>{v.unique.length}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <h3>How many destinations fit each time budget?</h3>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Budget (min)</th>
                      {ids.map((id) => (
                        <th key={id}>{id}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {r.budgets.map((b, i) => (
                      <tr key={b}>
                        <th>{b}</th>
                        {r.summaries.map((v) => (
                          <td key={v.id}>
                            <meter
                              aria-label={v.id + " at " + b + " minutes"}
                              max={Math.max(1, r.denominator)}
                              value={v.cumulative[i]}
                            />{" "}
                            {v.cumulative[i]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <h3>Which airports overlap?</h3>
              {[
                ["Shared by every origin", r.shared],
                ...(ids.length > 2
                  ? [["Shared by some, not all", r.partial] as const]
                  : []),
                ...r.summaries.map(
                  (v) => ["Unique to " + v.id, v.unique] as const,
                ),
              ].map((entry) => {
                const [title, codes] = entry as [string, string[]];
                return (
                  <details key={title}>
                    <summary>
                      {title}: {codes.length}{" "}
                      <meter
                        aria-label={title}
                        value={codes.length}
                        max={Math.max(1, r.denominator)}
                      />
                    </summary>
                    <p>{codes.join(", ") || "None in this snapshot."}</p>
                  </details>
                );
              })}
            </>
          )}
        </>
      )}
    </details>
  );
}
