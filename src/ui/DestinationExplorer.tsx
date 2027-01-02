import { useEffect, useMemo, useRef, useState } from "react";
import { profiles, type Profile } from "../domain/profiles";
import { regionName, type Snapshot } from "../domain/models";
import {
  defaults,
  validSettings,
  matchesScope,
  orderRows,
  duration,
  withinTime,
  explorerTrip,
  type Row,
  type Scenario,
} from "../simulation/reach";
import type { Analysis } from "../simulation/reach.worker";
import { readLibrary } from "../storage/trips";
import { AirportPicker, Dialog } from "./ui";
import {
  PageTitle,
  Explorer as CruiseExplorer,
  AirportDetails,
} from "./Scenarios";
import { ReachMap, bandColor } from "./ReachMap";
import { destinationOrders } from "../domain/destinations";
import {
  bandOf,
  bandLabel,
  filterAirports,
  groups,
  parseBands,
  standardBands,
} from "../simulation/discovery";
import { DiscoveryCards, GeographyCharts } from "./DiscoveryViews";
import { RegionalComparison } from "./RegionalComparison";
import {
  readCollections,
  editCollections,
  type Collection,
} from "../storage/collections";
import { CollectionEditor, type Mutate } from "./DestinationCollections";
type Props = {
  append: (a: Snapshot["airports"][number]) => void;
  data: Snapshot;
  transfer: (trip: ReturnType<typeof explorerTrip>, p: Profile) => void;
  baseline: React.ComponentProps<typeof CruiseExplorer>;
};
function defaultScenario(data: Snapshot): Scenario {
  return {
    ...defaults,
    origin:
      data.airports.find((a) => a.ident === defaults.origin)?.ident ??
      data.airports[0]!.ident,
  };
}
function initial(data: Snapshot) {
  const raw = new URLSearchParams(location.search).get("reach");
  try {
    if (raw) {
      const s = JSON.parse(raw);
      if (s.version === 1 && validSettings(s.settings))
        return { scenario: s.settings as Scenario, invalidLink: false };
    }
  } catch {
    /* Use local defaults when the URL is malformed. */
  }
  return { scenario: defaultScenario(data), invalidLink: raw !== null };
}
const numbers = {
  minutes: "Maximum travel time (min)",
  customMinutes: "Custom contour (min)",
  fuel: "Starting fuel (US gal)",
  reserve: "Assumed reserve (US gal)",
  wind: "Wind speed (kt)",
  direction: "Wind from (° true)",
  ground: "Ground engine time per leg (min)",
  arrival: "Final arrival processing (min)",
  dwell: "Round-trip destination dwell (min)",
  multiplier: "Route-distance multiplier",
  price: "Fuel price (USD/US gal)",
  minFt: "Minimum reported runway length (ft)",
};
const orderNames = {
  ...destinationOrders,
  air: "Airborne time",
  total: "Elapsed time",
  engine: "Engine-running time",
  cost: "Modeled trip cost",
  region: "State / region",
  municipality: "Reported municipality",
  type: "Source airport type",
  margin: "Reserve margin: highest first",
  burned: "Fuel consumed",
  remaining: "Remaining fuel",
};
const f = (v?: number) => (v === undefined ? "—" : v.toFixed(1));
function histogram(values: number[], step: number, unit: string) {
  const bins = [0, 0, 0, 0];
  for (const value of values) {
    const i = Math.min(3, Math.floor(value / step));
    bins[i] = bins[i]! + 1;
  }
  return (
    <ul>
      {bins.map((count, i) => (
        <li key={i}>
          {i === 3 ? "≥ " + 3 * step : i * step + " to < " + (i + 1) * step}{" "}
          {unit} · {count} airports{" "}
          <meter
            aria-label={unit + " distribution bin " + (i + 1)}
            value={count}
            max={Math.max(1, ...bins)}
          />
        </li>
      ))}
    </ul>
  );
}
export function DestinationExplorer({
  data,
  transfer,
  baseline,
  append,
}: Props) {
  const [loaded] = useState(() => initial(data)),
    [s, setScenario] = useState(loaded.scenario),
    [invalidLink, warn] = useState(loaded.invalidLink),
    [draft, edit] = useState(s);
  const [catalog] = useState(() => {
    try {
      return [...profiles, ...readLibrary().profiles];
    } catch {
      return profiles;
    }
  });
  const [compare, setCompare] = useState(""),
    [picker, pick] = useState(false),
    [old, showOld] = useState(false);
  const [selected, select] = useState<Row | null>(null),
    [query, search] = useState(""),
    [order, sort] = useState("nearest"),
    [page, paginate] = useState(0),
    [scope, filter] = useState("all"),
    [enabled, toggle] = useState<number[]>([180]);
  const [result, setResult] = useState<Analysis | null>(null),
    [failure, fail] = useState("");
  const activeWorker = useRef<Worker | null>(null);
  const [mode, setMode] = useState("Map and table"),
    [region, setRegion] = useState(""),
    [municipality, setMunicipality] = useState(""),
    [savedOnly, setSavedOnly] = useState(false),
    [edges, setEdges] = useState(standardBands),
    [edgeText, setEdgeText] = useState(standardBands.join(", ")),
    [edgeError, setEdgeError] = useState(""),
    [band, setBand] = useState(-1);
  const [library, setLibrary] = useState(() => {
      try {
        return { all: readCollections().collections, message: "" };
      } catch {
        return {
          all: [] as Collection[],
          message:
            "Local collections unavailable. Existing data has not been changed.",
        };
      }
    }),
    [activeId, setActive] = useState("bookmarks");
  const active = library.all.find((c) => c.id === activeId) ?? library.all[0];
  const mutate: Mutate = (fn) => {
    try {
      setLibrary({
        all: editCollections(fn).collections,
        message: "Changes saved in this browser.",
      });
      return true;
    } catch (e) {
      setLibrary((l) => ({
        ...l,
        message: e instanceof Error ? e.message : "Local save failed.",
      }));
      return false;
    }
  };
  const saved = useMemo(
    () =>
      new Set(library.all.flatMap((c) => c.entries.map((b) => b.airportId))),
    [library.all],
  );
  const filters = useMemo(
    () => ({
      query,
      region,
      municipality,
      saved: savedOnly ? [...saved] : null,
    }),
    [query, region, municipality, savedOnly, saved],
  );
  const [comparison, setComparison] = useState<{
    id: string;
    count: number | null;
  } | null>(null);
  const origin = data.airports.find((a) => a.ident === s.origin),
    profile = catalog.find((p) => p.id === s.aircraft);
  const canRun = (v: Scenario) => {
    const p = catalog.find((p) => p.id === v.aircraft);
    return (
      p &&
      data.airports.some((a) => a.ident === v.origin) &&
      validSettings(v) &&
      (v.type === "all" ||
        v.type === "fixed-wing" ||
        Object.hasOwn(data.meta.byType, v.type)) &&
      v.reserve <= v.fuel &&
      Math.max(v.fuel, v.reserve) <= p.capacity
    );
  };
  const valid = !!canRun(draft),
    activeValid = !!canRun(s);
  useEffect(() => {
    setResult(null);
    select(null);
    paginate(0);
    fail("");
    if (!activeValid || !profile) return;
    const worker = new Worker(
      new URL("../simulation/reach.worker.ts", import.meta.url),
      { type: "module" },
    );
    activeWorker.current = worker;
    setComparison(null);
    worker.onmessage = ({
      data: reply,
    }: {
      data: Analysis | { id: string; count: number | null };
    }) => {
      if (activeWorker.current !== worker) return;
      if ("rows" in reply) setResult(reply);
      else setComparison(reply);
    };
    worker.onerror = () => {
      if (activeWorker.current === worker)
        fail("Analysis could not run. Reload the page to retry.");
    };
    worker.postMessage({
      airports: data.airports,
      scenario: s,
      profile,
    });
    return () => {
      worker.terminate();
      activeWorker.current = null;
    };
  }, [s, profile, activeValid, data.airports]);
  useEffect(() => {
    const other = catalog.find((p) => p.id === compare);
    if (result && other) activeWorker.current?.postMessage(other);
  }, [compare, catalog, result]);
  const bands = useMemo(
    () => result?.bands.filter((b) => enabled.includes(b.minutes)) ?? [],
    [result, enabled],
  );
  const surfaces = useMemo(
    () => [...new Set(data.airports.flatMap((a) => a.surfaces))].sort(),
    [data],
  );
  const cohort = useMemo(() => {
    const all = result?.rows ?? [];
    const matches = new Set(
      filterAirports(
        all.map((r) => r.a),
        filters,
      ).map((a) => a.id),
    );
    return all.filter((r) => matches.has(r.a.id));
  }, [result, filters]);
  const rows = useMemo(
    () =>
      orderRows(
        cohort.filter(
          (r) =>
            matchesScope(r, scope) &&
            (band < 0 ||
              (r.metrics && bandOf(duration(r.metrics, s), edges) === band)),
        ),
        order,
      ),
    [cohort, scope, band, edges, s, order],
  );
  const included = useMemo(() => rows.filter((r) => !r.reasons.length), [rows]);
  const timeCounts = useMemo(
    () =>
      [...new Set([...edges, s.minutes])]
        .sort((a, b) => a - b)
        .map((minutes) => ({
          minutes,
          count: cohort.filter((r) => withinTime(r, s, minutes)).length,
        })),
    [cohort, edges, s],
  );
  const chosen =
    selected && rows.some((r) => r.a.id === selected.a.id) ? selected : null;
  const states = [...new Set(included.map((r) => r.a.region))].sort();
  const maxPage = Math.max(0, Math.ceil(rows.length / 20) - 1),
    current = Math.min(page, maxPage);
  function patch(v: Partial<Scenario>) {
    edit({ ...draft, ...v });
  }
  const dirty = JSON.stringify(s) !== JSON.stringify(draft);
  function apply() {
    if (!valid) return;
    warn(false);
    if (dirty) {
      setCompare("");
      setScenario({ ...draft });
    }
    const url = new URL(location.href);
    url.searchParams.set(
      "reach",
      JSON.stringify({ version: 1, settings: draft }),
    );
    history.replaceState(null, "", url);
  }
  return (
    <div className="trip-work">
      <PageTitle
        title="Destination explorer"
        description="Compare direct trips against your time, fuel and cost limits."
      />
      <form
        className="panel content"
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        {result && (
          <button
            type="button"
            className="jump"
            onClick={() => document.getElementById("summary")?.focus()}
          >
            Jump to results ↓
          </button>
        )}
        <h2>Travel assumptions</h2>
        {invalidLink && (
          <p role="alert">
            The shared settings are invalid or unsupported. Showing the default
            scenario. Apply to replace the link.
          </p>
        )}
        <p>
          Apply changes to recalculate. The optional trip cost limit covers fuel
          consumed plus the entered hourly operating rate. This view assumes no
          airport fees. Select a map dot or table row to inspect a route.
        </p>
        <div className="trip-actions">
          <button type="button" onClick={() => pick(true)}>
            Departure {draft.origin} · Change airport
          </button>
        </div>
        <div className="inputs">
          <label>
            Aircraft profile
            <select
              value={draft.aircraft}
              onChange={(e) => patch({ aircraft: e.target.value })}
            >
              {catalog.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.manufacturer} {p.model} · {p.variant}
                </option>
              ))}
            </select>
          </label>
          <label>
            Time budget measures
            <select
              value={draft.basis}
              onChange={(e) => patch({ basis: e.target.value })}
            >
              <option value="elapsedMin">Total elapsed time</option>
              <option value="airMin">Airborne time</option>
              <option value="engineMin">Engine-running time</option>
            </select>
          </label>
          <label>
            Travel direction
            <select
              value={String(draft.round)}
              onChange={(e) => patch({ round: e.target.value === "true" })}
            >
              <option value="false">One way</option>
              <option value="true">Round trip</option>
            </select>
          </label>
          {Object.entries(numbers)
            .filter(([k]) => k !== "dwell" || draft.round)
            .map(([k, label]) => {
              const key = k as keyof typeof numbers;
              return (
                <label key={key}>
                  {label}
                  <input
                    inputMode="decimal"
                    type="number"
                    step="any"
                    min={key === "multiplier" ? 1 : 0}
                    max={key === "direction" ? 360 : undefined}
                    required
                    value={Number.isFinite(draft[key]) ? draft[key] : ""}
                    onChange={(e) => patch({ [key]: e.target.valueAsNumber })}
                  />
                </label>
              );
            })}
          <label>
            Maximum trip cost (USD, optional)
            <input
              inputMode="decimal"
              type="number"
              min="0"
              step="any"
              value={draft.maxCost ?? ""}
              onChange={(e) =>
                patch({
                  maxCost:
                    e.target.value === "" ? null : e.target.valueAsNumber,
                })
              }
            />
          </label>
          <label>
            Non-fuel operating rate (USD/engine h)
            <input
              type="number"
              min="0"
              step="any"
              value={
                Number.isNaN(draft.hourlyUsd) ? "" : (draft.hourlyUsd ?? 0)
              }
              onChange={(e) => patch({ hourlyUsd: e.target.valueAsNumber })}
            />
          </label>
          <label>
            Minimum fuel above reserve (US gal)
            <input
              type="number"
              min="0"
              step="any"
              value={
                Number.isNaN(draft.minMargin) ? "" : (draft.minMargin ?? 0)
              }
              onChange={(e) => patch({ minMargin: e.target.valueAsNumber })}
            />
          </label>
          <label>
            Airport type
            <select
              value={draft.type}
              onChange={(e) => patch({ type: e.target.value })}
            >
              {["fixed-wing", "all", ...Object.keys(data.meta.byType)].map(
                (t) => (
                  <option key={t} value={t}>
                    {t.replaceAll("_", " ")}
                  </option>
                ),
              )}
            </select>
          </label>
          {(["maxBurn", "maxNm"] as const).map((key) => (
            <label key={key}>
              {key === "maxBurn"
                ? "Maximum fuel consumed (US gal, optional)"
                : "Maximum modeled distance (NM, optional)"}
              <input
                type="number"
                min="0"
                step="any"
                value={draft[key] ?? ""}
                onChange={(e) =>
                  patch({
                    [key]:
                      e.target.value === ""
                        ? undefined
                        : e.target.valueAsNumber,
                  })
                }
              />
            </label>
          ))}
          <label>
            Reported runway surface
            <select
              value={draft.surface}
              onChange={(e) => patch({ surface: e.target.value })}
            >
              <option value="">All surfaces</option>
              {surfaces.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={draft.sameRunway ?? false}
              onChange={(e) => patch({ sameRunway: e.target.checked })}
            />{" "}
            Require length and surface on the same reported non-closed runway
          </label>
        </div>
        {!valid && (
          <p role="alert">
            {draft.reserve > draft.fuel
              ? "Reserve cannot exceed starting fuel."
              : "Check the airport, airport type, profile, quantities, wind direction and usable tank capacity."}
          </p>
        )}
        {dirty && activeValid && (
          <p role="status">
            Results still use the last applied settings. Apply changes to update
            the estimates.
          </p>
        )}
        <button className="button primary" disabled={!valid}>
          Apply scenario
        </button>{" "}
        <button
          type="button"
          onClick={() => {
            const next = defaultScenario(data);
            edit(next);
            setScenario(next);
            setCompare("");
            warn(false);
            history.replaceState(null, "", location.pathname + "#explorer");
          }}
        >
          Reset scenario
        </button>{" "}
        <small>
          Updates the shareable page URL. Custom aircraft require the same saved
          profile.
        </small>
      </form>
      {picker && (
        <Dialog title="Explorer departure" close={() => pick(false)}>
          <AirportPicker
            airports={data.airports}
            onPick={(a) => {
              patch({ origin: a.ident });
              pick(false);
            }}
          />
        </Dialog>
      )}
      {failure && <p role="alert">{failure}</p>}
      {!result && activeValid && !failure && (
        <p role="status">Evaluating airport records…</p>
      )}
      {result && origin && profile && (
        <>
          <section className="panel content">
            <h2 id="summary" tabIndex={-1}>
              Within modeled limits from {s.origin}
            </h2>
            <p>
              {profile.manufacturer} {profile.model} ·{" "}
              {s.round ? "Round trip" : "One way"} · {s.minutes} min{" "}
              {s.basis === "airMin"
                ? "airborne"
                : s.basis === "engineMin"
                  ? "engine-running"
                  : "total elapsed"}
            </p>
            <div className="profile-grid">
              {[
                ["Airports", included.length.toLocaleString("en-US")],
                [
                  "Municipalities",
                  groups(included.filter((r) => r.a.municipality)).length,
                ],
                ["States", states.length],
                [
                  "Longest modeled itinerary",
                  included.length
                    ? f(
                        included.reduce(
                          (v, r) => Math.max(v, r.metrics!.modeled),
                          0,
                        ),
                      ) + " NM"
                    : "—",
                ],
              ].map(([k, v]) => (
                <div key={k} className="panel content">
                  <small>{k}</small>
                  <h3>{v}</h3>
                </div>
              ))}
            </div>
            <p>
              {included.length
                ? states.map(regionName).join(", ")
                : "No qualifying airports in this view. Check the display filters and the exclusion reasons; areas outside the snapshot were not evaluated."}
            </p>
          </section>
          <section className="panel content">
            <h2>Explore destinations</h2>{" "}
            <div className="inputs">
              <label>
                Presentation
                <select value={mode} onChange={(e) => setMode(e.target.value)}>
                  {[
                    "Map and table",
                    "Airport table",
                    "Geographic map",
                    "Discovery cards",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Filter state / region
                <select
                  value={region}
                  onChange={(e) => {
                    setRegion(e.target.value);
                    setMunicipality("");
                    paginate(0);
                  }}
                >
                  <option value="">All snapshot regions</option>
                  {Object.keys(data.meta.byRegion)
                    .sort()
                    .map((id) => (
                      <option key={id} value={id}>
                        {regionName(id)}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Reported municipality
                <input
                  value={municipality}
                  list="reach-places"
                  onChange={(e) => {
                    setMunicipality(e.target.value);
                    paginate(0);
                  }}
                />
              </label>
              <datalist id="reach-places">
                {[
                  ...new Set(
                    data.airports
                      .filter((a) => !region || a.region === region)
                      .map((a) => a.municipality)
                      .filter(Boolean),
                  ),
                ]
                  .sort()
                  .map((x) => (
                    <option key={x} value={x!} />
                  ))}
              </datalist>
              <label>
                View time band
                <select
                  value={band}
                  onChange={(e) => {
                    setBand(Number(e.target.value));
                    paginate(0);
                  }}
                >
                  <option value={-1}>All durations</option>
                  {edges.concat(Infinity).map((_, i) => (
                    <option value={i} key={i}>
                      {bandLabel(i, edges)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={savedOnly}
                  onChange={(e) => {
                    setSavedOnly(e.target.checked);
                    paginate(0);
                  }}
                />{" "}
                Bookmarked airports only
              </label>
              <label>
                Filter destinations
                <input
                  value={query}
                  onChange={(e) => {
                    search(e.target.value);
                    paginate(0);
                  }}
                />
              </label>
              <label>
                Show results
                <select
                  value={scope}
                  onChange={(e) => {
                    filter(e.target.value);
                    paginate(0);
                  }}
                >
                  <option value="all">All evaluated</option>
                  <option value="within">Within limits</option>
                  <option value="outside">Outside limits</option>
                  <option value="time">Time-limited</option>
                  <option value="fuel">Fuel-limited</option>
                  <option value="other">
                    Cost, airport filter or other exclusion
                  </option>
                </select>
              </label>
              <label>
                Sort by
                <select
                  value={order}
                  onChange={(e) => {
                    sort(e.target.value);
                    paginate(0);
                  }}
                >
                  {Object.entries(orderNames).map(([k, v]) => (
                    <option value={k} key={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p role="status">
              {rows.length} matching records · {result.rows.length} evaluated
            </p>
            <details>
              <summary>What was excluded?</summary>
              <p>
                Snapshot {data.meta.retrieved}: {data.airports.length} records.
                The departure is excluded;{" "}
                {data.airports.length - 1 - result.rows.length} records are
                outside the applied airport type ({s.type}). Of{" "}
                {result.rows.length} evaluated,{" "}
                {result.rows.length - cohort.length} do not match the selected
                region, municipality, text or bookmark filters. The status and
                time-band selections hide another {cohort.length - rows.length}.
                An incomplete estimate cannot be assigned a time band. Use All
                evaluated and All durations to inspect each modeled exclusion.
              </p>
            </details>
            {!rows.length && (
              <button
                className="button primary"
                onClick={() => {
                  search("");
                  filter("all");
                  setRegion("");
                  setMunicipality("");
                  setBand(-1);
                  setSavedOnly(false);
                  paginate(0);
                }}
              >
                No matches · Clear view filters
              </button>
            )}
            <details>
              <summary>Edit time bands</summary>
              <label>
                Upper boundaries (minutes, ascending)
                <input
                  value={edgeText}
                  onChange={(e) => setEdgeText(e.target.value)}
                />
              </label>
              <button
                onClick={() => {
                  try {
                    setEdges(parseBands(edgeText));
                    setBand(-1);
                    setEdgeError("");
                  } catch (e) {
                    setEdgeError((e as Error).message);
                  }
                }}
              >
                Apply bands
              </button>
              {edgeError && <p role="alert">{edgeError}</p>}
            </details>
            <p>
              Snapshot coverage only: airports outside the inventory are
              unevaluated. View filters narrow the displayed records; excluded
              simulations retain their reasons.
            </p>
          </section>
          {(mode === "Geographic map" || mode === "Map and table") && (
            <>
              {" "}
              <section className="panel content">
                <h2>Destination map</h2>
                <p>
                  Select a dot to see its route or use the airport table below.
                  Larger teal dots meet the limits. Smaller red dots are
                  excluded. Dashed contours approximate theoretical limits in
                  each direction.
                </p>
                <div className="trip-actions">
                  {result.bands.map((b) => (
                    <label key={b.minutes}>
                      <input
                        type="checkbox"
                        checked={enabled.includes(b.minutes)}
                        onChange={(e) =>
                          toggle(
                            e.target.checked
                              ? [...enabled, b.minutes]
                              : enabled.filter((n) => n !== b.minutes),
                          )
                        }
                      />{" "}
                      <span style={{ color: bandColor(b.minutes) }}>
                        {b.minutes} min contour
                      </span>
                    </label>
                  ))}
                </div>
                <ReachMap
                  origin={origin}
                  rows={rows}
                  bands={bands}
                  selected={chosen?.a}
                  onPick={select}
                />
                <p>
                  Snapshot coverage ·{" "}
                  {Object.keys(data.meta.byRegion).map(regionName).join(", ")}.
                  Airports beyond these regions are unevaluated. Direct
                  simulation segments show modeled trips. Terrain, airspace
                  clearance, airport suitability and flight safety are outside
                  the model.
                </p>
              </section>
            </>
          )}
          {chosen && (
            <div id="reach-selection" className="note" aria-live="polite">
              <button className="jump" onClick={() => select(null)}>
                Clear selection
              </button>
              <strong>
                {chosen.a.ident} · {chosen.a.name}
              </strong>
              <details>
                <summary>Airport and runway details</summary>
                <AirportDetails a={chosen.a} data={data} />
              </details>
              <p>
                {chosen.a.municipality} · {f(chosen.nm)} NM ·{" "}
                {f(chosen.metrics?.total)} min elapsed ·{" "}
                {chosen.reasons.join(" · ") || "Within limits"}
              </p>
              <button
                disabled={
                  !active ||
                  active.entries.some((b) => b.airportId === chosen.a.id)
                }
                onClick={() =>
                  mutate((list) => {
                    const c = list.find((c) => c.id === active?.id);
                    if (!c) throw Error("Create a collection first.");
                    if (!c.entries.some((b) => b.airportId === chosen.a.id))
                      c.entries.push({
                        airportId: chosen.a.id,
                        ident: chosen.a.ident,
                        notes: "",
                        tags: [],
                      });
                  })
                }
              >
                {active?.entries.some((b) => b.airportId === chosen.a.id)
                  ? "Bookmarked in "
                  : "Bookmark in "}
                {active?.name ?? "collection"}
              </button>
              <button onClick={() => append(chosen.a)}>
                Append selected airport to open itinerary
              </button>
              <button
                onClick={() =>
                  transfer(
                    explorerTrip(
                      s,
                      chosen.a.ident,
                      new Date().toISOString().slice(0, 16),
                    ),
                    profile,
                  )
                }
              >
                Open selected trip in Trip Simulator
              </button>
            </div>
          )}

          {mode === "Discovery cards" && (
            <DiscoveryCards
              rows={rows}
              s={s}
              select={(r) => {
                select(r);
                requestAnimationFrame(() =>
                  document
                    .getElementById("reach-selection")
                    ?.scrollIntoView({ block: "center" }),
                );
              }}
              saved={saved}
            />
          )}
          {(mode === "Airport table" || mode === "Map and table") && (
            <>
              <section className="panel content">
                <h2>Airport results</h2>
                <p>
                  Scroll across for fuel, cost and exclusion reasons. Select an
                  airport to show its route.
                </p>
                <div
                  className="table-scroll"
                  tabIndex={0}
                  role="region"
                  aria-label="Airport estimates, scroll for all columns"
                >
                  <table>
                    <thead>
                      <tr>
                        {[
                          "Airport",
                          "Municipality",
                          "Direct NM",
                          "Air min",
                          "Elapsed min",
                          "Burn US gal",
                          "Cost USD",
                          "Remaining US gal",
                          "Reserve margin US gal",
                          "Result",
                        ].map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(current * 20, current * 20 + 20).map((r) => (
                        <tr key={r.a.id}>
                          <td>
                            <button
                              onClick={() => {
                                select(r);
                                requestAnimationFrame(() =>
                                  document
                                    .getElementById("reach-selection")
                                    ?.scrollIntoView({ block: "center" }),
                                );
                              }}
                            >
                              {r.a.ident} · {r.a.name}
                            </button>
                          </td>
                          <td>{r.a.municipality ?? "Unknown"}</td>
                          <td>{f(r.nm)}</td>
                          {[
                            r.metrics?.air,
                            r.metrics?.total,
                            r.metrics?.burned,
                          ].map((v, i) => (
                            <td key={i}>{f(v)}</td>
                          ))}
                          <td>{r.metrics?.cost.toFixed(2) ?? "—"}</td>
                          {[
                            r.metrics?.remaining,
                            r.metrics
                              ? r.metrics.remaining - s.reserve
                              : undefined,
                          ].map((v, i) => (
                            <td key={i}>{f(v)}</td>
                          ))}
                          <td>{r.reasons.join(" · ") || "Within limits"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="pager">
                  <button
                    disabled={!current}
                    onClick={() => paginate(current - 1)}
                  >
                    Previous
                  </button>{" "}
                  {current + 1} / {maxPage + 1}{" "}
                  <button
                    disabled={current === maxPage}
                    onClick={() => paginate(current + 1)}
                  >
                    Next
                  </button>
                </div>
              </section>
            </>
          )}
          <section className="panel content">
            <h2>Reachability analytics</h2>
            <div className="profile-grid">
              <div>
                <h3>Travel time within limits</h3>
                {histogram(
                  included.map((r) => duration(r.metrics!, s)),
                  60,
                  "min",
                )}
              </div>
              <div>
                <h3>Trip cost within limits</h3>
                {histogram(
                  included.map((r) => r.metrics!.cost),
                  50,
                  "USD",
                )}
              </div>
              <div>
                <h3>Time-budget sensitivity</h3>
                <ul>
                  {timeCounts.map(({ minutes, count }) => (
                    <li key={minutes}>
                      {minutes} min · {count}{" "}
                      <meter
                        aria-label={
                          "Qualifying airports at " + minutes + " min"
                        }
                        value={count}
                        max={Math.max(1, cohort.length)}
                      />{" "}
                      airports
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <GeographyCharts rows={included} s={s} edges={edges} />
            <p>
              Wind sensitivity (full scenario, before view filters) ·{" "}
              {result.rows.filter((r) => !r.reasons.length).length} airports at{" "}
              {s.wind} kt versus {result.windCount} at {result.windKt} kt, from{" "}
              {s.direction}° true.
            </p>
            <label>
              Compare aircraft
              <select
                value={compare}
                onChange={(e) => setCompare(e.target.value)}
              >
                <option value="">Select comparison</option>
                {catalog
                  .filter((p) => p.id !== s.aircraft)
                  .map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.manufacturer} {p.model} · {p.variant}
                    </option>
                  ))}
              </select>
            </label>
            {compare && (
              <p>
                {comparison?.id !== compare
                  ? "Comparing airports…"
                  : comparison.count === null
                    ? "Fuel assumptions exceed comparison aircraft capacity."
                    : comparison.count +
                      " airports within the same limits, compared with " +
                      result.rows.filter((r) => !r.reasons.length).length +
                      " for " +
                      profile.model +
                      "."}
              </p>
            )}
            <small>
              Worker calculation: {result.ms.toFixed(0)} ms · snapshot{" "}
              {data.meta.retrieved}
            </small>
          </section>
        </>
      )}
      {result && profile && (
        <RegionalComparison
          data={data}
          s={s}
          profile={profile}
          filters={filters}
          edges={edges}
        />
      )}
      <CollectionEditor
        all={library.all}
        active={active}
        choose={setActive}
        mutate={mutate}
        airports={data.airports}
        append={append}
        open={(a) => {
          if (profile && activeValid)
            transfer(
              explorerTrip(s, a.ident, new Date().toISOString().slice(0, 16)),
              profile,
            );
          else
            fail("Apply a valid aircraft and origin before starting a trip.");
        }}
      />
      <p role="status">{library.message}</p>
      <details
        className="panel content"
        onToggle={(e) => showOld(e.currentTarget.open)}
      >
        <summary>Cruise-only baseline explorer</summary>
        {old && <CruiseExplorer {...baseline} />}
      </details>
    </div>
  );
}
