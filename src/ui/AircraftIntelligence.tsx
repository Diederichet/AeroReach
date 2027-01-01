import { useEffect, useState, type ReactNode } from "react";
import type { Snapshot } from "../domain/models";
import { profiles } from "../domain/profiles";
import { costModes, itinerary, type Trip } from "../domain/trip";
import {
  comparison,
  entry,
  type Comparison,
  type Entry,
  type Results,
} from "../simulation/intelligence";
import { readLibrary } from "../storage/trips";
import {
  listComparisons,
  openComparison,
  parseComparison,
  saveComparison,
} from "../storage/comparisons";
import { downloadTrip } from "../integrations/tripExport";
import { AircraftResults } from "./AircraftResults";
function Select<T extends string>({
  label,
  value,
  options,
  change,
}: {
  label: string;
  value: T;
  options: readonly T[];
  change: (v: T) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => change(e.target.value as T)}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}
function Num({
  label,
  value,
  change,
  max,
  min = 0,
}: {
  label: string;
  value: number | null;
  change: (v: number) => void;
  max?: number;
  min?: number;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        step="any"
        min={min}
        max={max}
        value={value != null && Number.isFinite(value) ? value : ""}
        onChange={(e) => change(e.target.valueAsNumber)}
      />
    </label>
  );
}
export default function AircraftIntelligence({
  data,
  trip,
  children,
}: {
  data: Snapshot;
  trip: Trip;
  children: ReactNode;
}) {
  const [c, set] = useState(() => comparison(trip, data.meta));
  const [simple, simplify] = useState(false),
    [name, rename] = useState("My comparison"),
    [notice, tell] = useState("");
  const [names, setNames] = useState(() => {
    try {
      return listComparisons();
    } catch {
      return [];
    }
  });
  const [catalog] = useState(() => {
    try {
      return [...profiles, ...readLibrary().profiles];
    } catch {
      return profiles;
    }
  });
  const aircraft = [
    ...new Map(
      [...catalog, ...c.entries.map((e) => e.profile)].map((p) => [p.id, p]),
    ).values(),
  ];
  const [reply, receive] = useState<{
    request: Comparison;
    results?: Results;
    error?: string;
  }>();
  const patch = (v: Partial<Comparison>) => set({ ...c, ...v });
  const update = (i: number, v: Partial<Entry>) =>
    patch({ entries: c.entries.map((r, j) => (i === j ? { ...r, ...v } : r)) });
  const inputsValid =
    [
      c.quantity,
      c.percent,
      c.reserve,
      c.minutes,
      c.budget,
      c.travelers,
      c.trip.windKt,
      c.trip.windFrom,
      ...c.entries.flatMap((r) => [r.wind, r.direction, r.multiplier, r.fuel]),
    ].every((v) => Number.isFinite(v) && v >= 0) &&
    c.percent <= 100 &&
    c.travelers >= 1 &&
    Number.isInteger(c.travelers) &&
    c.trip.windFrom <= 360 &&
    c.entries.every(
      (r) =>
        r.direction <= 360 &&
        r.multiplier >= 1 &&
        (r.rate === null || r.rate >= 0),
    );
  const canAnalyze =
    Number.isInteger(c.travelers) &&
    c.travelers > 0 &&
    (c.mode !== "Accessibility" ||
      ([c.minutes, c.budget, c.trip.windKt, c.trip.windFrom].every(
        (v) => Number.isFinite(v) && v >= 0,
      ) &&
        c.trip.windFrom <= 360));
  useEffect(() => {
    if (simple || !canAnalyze) return;
    const worker = new Worker(
      new URL("../simulation/regional.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = (e) => {
      receive({ request: c, ...e.data });
      worker.terminate();
    };
    worker.onerror = () =>
      receive({ request: c, error: "Could not run comparison." });
    const timer = setTimeout(
      () => worker.postMessage({ aircraft: [c, data.airports] }),
      180,
    );
    return () => {
      clearTimeout(timer);
      worker.terminate();
    };
  }, [c, data, simple, canAnalyze]);
  function action(f: () => void) {
    try {
      f();
    } catch (e) {
      tell(e instanceof Error ? e.message : "Comparison storage unavailable.");
    }
  }
  function save(copy: boolean) {
    let next = name.trim();
    if (copy) {
      const used = listComparisons();
      let n = 2;
      while (used.includes(next + " (" + n + ")")) n++;
      next += " (" + n + ")";
    }
    saveComparison(next, c);
    rename(next);
    setNames(listComparisons());
    tell("Saved " + next);
  }
  function remove(i: number) {
    patch({
      entries: c.entries.filter((_, j) => i !== j),
      baseline:
        c.baseline === i ? 0 : c.baseline > i ? c.baseline - 1 : c.baseline,
    });
  }
  const policies = {
    "Equal quantity":
      "Every aircraft carries the same US gallons. Smaller tanks can be incompatible.",
    "Equal percentage":
      "Every tank starts at the same fill percentage. Larger tanks carry more fuel.",
    "Full tanks":
      "Each aircraft starts at its usable capacity. Payload and weight and balance are outside this model.",
    Individual:
      "Set gallons separately for each row to compare dispatch assumptions.",
  };
  const label = (r: Entry, i: number) =>
    (c.mode === "Assumptions" ? c.entries[0]!.profile : r.profile).model +
    " · " +
    (i + 1);
  return (
    <div className="trip-work intelligence">
      <header className="page-title">
        <h1>Aircraft Intelligence</h1>
        <p>
          Compare travel time, cost and geographic access with a shared
          baseline.
        </p>
      </header>
      <section className="panel content">
        <label>
          Comparison mode
          <select
            value={simple ? "Simplified cruise only" : c.mode}
            onChange={(e) => {
              simplify(e.target.value === "Simplified cruise only");
              if (e.target.value !== "Simplified cruise only")
                patch({ mode: e.target.value as Comparison["mode"] });
            }}
          >
            <option value="Itinerary">
              Same itinerary, different aircraft
            </option>
            <option value="Accessibility">
              Same budgets, different aircraft
            </option>
            <option value="Assumptions">
              Same aircraft, different assumptions
            </option>
            <option>Simplified cruise only</option>
          </select>
        </label>
        {!simple && (
          <button
            className="text-link"
            onClick={() => document.getElementById("aircraft-results")?.focus()}
          >
            Jump to comparison results ↓
          </button>
        )}
      </section>
      {simple ? (
        children
      ) : (
        <>
          <section className="panel content">
            <h2>
              {c.mode === "Accessibility"
                ? "Departure and budgets"
                : "Itinerary and policies"}
            </h2>
            <p>
              {c.mode === "Accessibility"
                ? c.trip.departure +
                  " · One-way trips to fixed-wing records across the snapshot. Each trip uses 10 ground engine minutes, 5 arrival minutes and the departure fuel price."
                : [
                    c.trip.departure,
                    ...itinerary(c.trip).map((s) => s.ident),
                  ].join(" → ")}
            </p>
            <p>
              <a href="#trip">Edit itinerary in Trip Simulator</a> · Save your
              comparison before leaving.
            </p>
            <div className="inputs">
              <Select
                label="Starting fuel policy"
                value={c.policy}
                options={Object.keys(policies) as Comparison["policy"][]}
                change={(policy) => patch({ policy })}
              />
              {c.policy === "Equal quantity" && (
                <Num
                  label="Shared starting fuel (US gal)"
                  value={c.quantity}
                  change={(quantity) => patch({ quantity })}
                />
              )}
              {c.policy === "Equal percentage" && (
                <Num
                  label="Tank fill (%)"
                  value={c.percent}
                  max={100}
                  change={(percent) => patch({ percent })}
                />
              )}
              <Select
                label="Reserve policy"
                value={c.reservePolicy}
                options={["Quantity", "Cruise minutes"] as const}
                change={(reservePolicy) => patch({ reservePolicy })}
              />
              <Num
                label={
                  c.reservePolicy === "Quantity"
                    ? "Reserve (US gal)"
                    : "Reserve cruise endurance (min)"
                }
                value={c.reserve}
                change={(reserve) => patch({ reserve })}
              />
              {c.mode === "Accessibility" ? (
                <>
                  <Select
                    label="Eligibility limits"
                    value={c.limit}
                    options={
                      ["Time only", "Spending only", "Both budgets"] as const
                    }
                    change={(limit) => patch({ limit })}
                  />
                  <Num
                    label={
                      c.limit === "Spending only"
                        ? "Time curve maximum (min)"
                        : "Elapsed budget (min)"
                    }
                    value={c.minutes}
                    change={(minutes) => patch({ minutes })}
                  />
                  <Num
                    label={
                      c.limit === "Time only"
                        ? "Spending curve maximum (USD)"
                        : "Spending budget (USD)"
                    }
                    value={c.budget}
                    change={(budget) => patch({ budget })}
                  />
                </>
              ) : (
                <Num
                  label="Travelers"
                  min={1}
                  value={c.travelers}
                  change={(travelers) => patch({ travelers })}
                />
              )}
              {c.mode !== "Assumptions" && (
                <>
                  <Num
                    label="Shared wind (kt)"
                    value={c.trip.windKt}
                    change={(windKt) => patch({ trip: { ...c.trip, windKt } })}
                  />
                  <Num
                    label="Wind from (° true)"
                    max={360}
                    value={c.trip.windFrom}
                    change={(windFrom) =>
                      patch({ trip: { ...c.trip, windFrom } })
                    }
                  />
                </>
              )}
            </div>
            <p>
              {policies[c.policy]}{" "}
              {c.reservePolicy === "Quantity"
                ? "Each aircraft must retain the same gallons."
                : "Cruise fuel flow converts equal reserve minutes into aircraft-specific gallons."}
            </p>
          </section>
          <section className="panel content">
            <h2>Comparison aircraft</h2>
            <p>
              Hourly rates use engine time. Wet rentals include fuel, subject to
              unreimbursed purchases. Dry rental and operating rates add
              consumed fuel. Choose Fuel only to compare fuel and itinerary
              fees.
            </p>
            {c.entries.map((r, i) => (
              <fieldset key={i}>
                <legend>{label(r, i)}</legend>
                <div className="inputs">
                  {(c.mode !== "Assumptions" || i === 0) && (
                    <label>
                      Aircraft profile
                      <select
                        value={r.profile.id}
                        onChange={(e) =>
                          patch({
                            entries: c.entries.map((other, j) =>
                              j === i
                                ? {
                                    ...other,
                                    profile: aircraft.find(
                                      (p) => p.id === e.target.value,
                                    )!,
                                  }
                                : other.profile.id === e.target.value
                                  ? { ...other, profile: r.profile }
                                  : other,
                            ),
                          })
                        }
                      >
                        {aircraft.map((p) => (
                          <option
                            key={p.id}
                            value={p.id}
                            disabled={
                              c.mode !== "Assumptions" &&
                              c.entries.some(
                                (other, j) =>
                                  j !== i && other.profile.id === p.id,
                              )
                            }
                          >
                            {p.manufacturer} {p.model} · {p.variant}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <Select
                    label="Cost model"
                    value={r.costMode}
                    options={costModes}
                    change={(costMode) => update(i, { costMode })}
                  />
                  {r.costMode !== "Fuel only" && (
                    <Num
                      label="Hourly rate (USD/engine h)"
                      value={r.rate}
                      change={(v) =>
                        update(i, { rate: Number.isFinite(v) ? v : null })
                      }
                    />
                  )}
                  {c.policy === "Individual" && (
                    <Num
                      label="Starting fuel (US gal)"
                      value={r.fuel}
                      change={(fuel) => update(i, { fuel })}
                    />
                  )}
                  {c.mode === "Assumptions" && (
                    <>
                      <Num
                        label="Wind (kt)"
                        value={r.wind}
                        change={(wind) => update(i, { wind })}
                      />
                      <Num
                        label="Wind from (°)"
                        value={r.direction}
                        max={360}
                        change={(direction) => update(i, { direction })}
                      />
                      <Num
                        label="Distance multiplier"
                        min={1}
                        value={r.multiplier}
                        change={(multiplier) => update(i, { multiplier })}
                      />
                    </>
                  )}
                </div>
                {c.entries.length > 2 && (
                  <button onClick={() => remove(i)}>
                    Remove {label(r, i)}
                  </button>
                )}
              </fieldset>
            ))}
            <div className="trip-actions">
              <button
                disabled={c.entries.length >= 7}
                onClick={() => {
                  const p = aircraft.find(
                    (p) => !c.entries.some((r) => r.profile.id === p.id),
                  );
                  if (p) patch({ entries: [...c.entries, entry(p, c.trip)] });
                }}
              >
                Add scenario
              </button>
              <label>
                Baseline
                <select
                  value={c.baseline}
                  onChange={(e) => patch({ baseline: Number(e.target.value) })}
                >
                  {c.entries.map((r, i) => (
                    <option key={i} value={i}>
                      {label(r, i)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>
          <section className="panel content">
            <h2 id="aircraft-results" tabIndex={-1}>
              Comparison results
            </h2>
            {!canAnalyze ? (
              <p role="alert">
                Enter valid nonnegative inputs, a whole traveler count, and
                directions from 0 to 360°.
              </p>
            ) : reply?.request !== c ? (
              <p role="status">Calculating scenarios…</p>
            ) : reply.results ? (
              <AircraftResults c={c} rows={reply.results} />
            ) : (
              <p role="alert">{reply.error}</p>
            )}
          </section>
          <section className="panel content">
            <h2>Comparison library</h2>
            <p>
              {c.engine} · {data.meta.retrieved} snapshot · Saves include
              complete aircraft, itinerary and policy inputs.
            </p>
            <label>
              Comparison name
              <input value={name} onChange={(e) => rename(e.target.value)} />
            </label>
            <div className="trip-actions">
              <button
                disabled={!inputsValid || !name.trim()}
                onClick={() => action(() => save(false))}
              >
                Save comparison
              </button>
              <button
                disabled={!inputsValid || !name.trim()}
                onClick={() => action(() => save(true))}
              >
                Duplicate comparison
              </button>
              <button
                disabled={!inputsValid}
                onClick={() =>
                  downloadTrip(
                    JSON.stringify({ ...c, name }, null, 2),
                    "json",
                    "aeroreach-comparison",
                  )
                }
              >
                Export comparison JSON
              </button>
            </div>
            <label>
              Open saved comparison
              <select
                value=""
                onChange={(e) =>
                  action(() => {
                    set(openComparison(e.target.value, data.meta));
                    rename(e.target.value);
                    tell("Opened " + e.target.value);
                  })
                }
              >
                <option value="">Choose comparison</option>
                {names.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Import comparison JSON
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file)
                    try {
                      const raw = await file.text();
                      set(parseComparison(raw, data.meta));
                      const title = JSON.parse(raw).name;
                      rename(
                        typeof title === "string"
                          ? title
                          : "Imported comparison",
                      );
                      tell("Opened exported comparison.");
                    } catch {
                      tell(
                        "Cannot open this file. Check the comparison format, engine version and snapshot.",
                      );
                    }
                }}
              />
            </label>
            <p role="status">{notice}</p>
          </section>
        </>
      )}
    </div>
  );
}
