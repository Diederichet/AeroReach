import { useMemo, useState, useRef } from "react";
import { expenses } from "../simulation/expenses";
import {
  example,
  examples,
  presets,
  turnaround,
  type Preset,
} from "../domain/turnaround";
import { feeLabels, defaultEconomics } from "../domain/trip";
import { CostEditor, CostReport } from "./TravelCosts";
import {
  changeSaved,
  parseScenario,
  unusedName,
  type Saved,
} from "../storage/trips";
import {
  activities,
  itinerary,
  newStop,
  type Stop,
  type Trip,
} from "../domain/trip";
import {
  profiles,
  performanceFields,
  validProfile,
  overridden,
  fieldKeys,
  type PerformanceField,
  type Profile,
} from "../domain/profiles";
import type { Airport } from "../domain/models";
import { simulate } from "../simulation/trip";
import { readLibrary, saveItem, libraryBackup } from "../storage/trips";
import { tripCsv, tripJson, downloadTrip } from "../integrations/tripExport";
import { AirportPicker, Dialog } from "./ui";
import { PageTitle } from "./Scenarios";
import { TripMap, TripResults } from "./TripResults";
function Numeric({
  label,
  value,
  change,
}: {
  label: string;
  value: number;
  change: (n: number) => void;
}) {
  return (
    <label>
      {label}
      <input
        inputMode="decimal"
        type="number"
        step="any"
        min="0"
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => change(e.target.valueAsNumber)}
      />
    </label>
  );
}
function load() {
  try {
    const data = readLibrary();
    return { data, message: data.warning };
  } catch (e) {
    return {
      data: { profiles: [], trips: [] } as Pick<
        ReturnType<typeof readLibrary>,
        "trips" | "profiles"
      >,
      message:
        e instanceof Error
          ? e.message
          : "Local library unavailable. Export the scenario to keep a copy.",
    };
  }
}
export function TripSimulator({
  airports,
  trip,
  setTrip,
  profile,
  setProfile,
  onDeparture,
}: {
  airports: Airport[];
  trip: Trip;
  setTrip: (trip: Trip) => void;
  profile: Profile;
  setProfile: (p: Profile) => void;
  onDeparture: (a: Airport) => void;
}) {
  const [library, setLibrary] = useState(load),
    [picker, pick] = useState<number | null>(null),
    [name, setName] = useState("My itinerary"),
    [message, setMessage] = useState("");
  const [search, setSearch] = useState(""),
    [selected, setSelected] = useState(""),
    [insert, setInsert] = useState<number | null>(null);
  const dragging = useRef<number | null>(null);
  const fields = useMemo(
    () => new Map(airports.map((a) => [a.ident, a])),
    [airports],
  );
  const route = useMemo(
    () =>
      [trip.departure, ...itinerary(trip).map((s) => s.ident)].flatMap(
        (id) => fields.get(id) ?? [],
      ),
    [trip, fields],
  );
  const { result, cost, error } = useMemo(() => {
    try {
      const r = simulate(trip, profile, fields);
      return { result: r, cost: expenses(trip, r) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : "Invalid scenario." };
    }
  }, [trip, profile, fields]);
  const catalog = [...profiles, ...library.data.profiles];
  function patch(v: Partial<Trip>) {
    setTrip({ ...trip, ...v });
  }
  function stopAt(index: number, changes: Partial<Stop>) {
    if (index === trip.stops.length)
      patch({ returnStop: { ...trip.returnStop, ...changes } });
    else
      patch({
        stops: trip.stops.map((s, i) =>
          i === index ? { ...s, ...changes } : s,
        ),
      });
  }
  function move(index: number, delta: number) {
    const stops = [...trip.stops];
    stops.splice(index + delta, 0, ...stops.splice(index, 1));
    patch({ stops });
  }
  function choose(a: Airport) {
    const prices = { ...trip.prices, [a.ident]: trip.prices[a.ident] ?? 6 };
    if (insert !== null) {
      const stops = [...trip.stops];
      stops.splice(insert, 0, newStop(a.ident));
      patch({ stops, prices });
      setInsert(null);
    } else if (picker === -1) {
      patch({ departure: a.ident, prices });
      onDeparture(a);
    } else if (picker === trip.stops.length)
      patch({ stops: [...trip.stops, newStop(a.ident)], prices });
    else
      patch({
        stops: trip.stops.map((s, i) =>
          i === picker ? { ...s, ident: a.ident } : s,
        ),
        prices,
      });
    pick(null);
  }
  function save(item: Parameters<typeof saveItem>[0]) {
    try {
      setLibrary({ data: saveItem(item), message: "" });
      if ("trip" in item) setSelected(item.name);
      setMessage("Saved in this browser.");
    } catch (e) {
      setMessage(
        (e instanceof Error ? e.message : "Could not save in this browser.") +
          " Export JSON to keep a copy.",
      );
    }
  }
  function restore(s: Saved) {
    setTrip(s.trip);
    setProfile(s.profile);
    setName(s.name);
    setSelected(s.name);
    const a = fields.get(s.trip.departure);
    if (a) onDeparture(a);
  }
  function libraryAction(action: () => void) {
    try {
      action();
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : "Could not update the library.",
      );
    }
  }
  function copyTrip() {
    libraryAction(() => {
      const copy = unusedName((name.trim() || "Itinerary") + " copy");
      const data = saveItem({ name: copy, trip, profile });
      setLibrary({ data, message: "" });
      setName(copy);
      setSelected(copy);
      setMessage("Duplicate saved. You are editing the copy.");
    });
  }
  function custom(p: Profile) {
    const preset = profiles.some((b) => b.id === p.id);
    return {
      ...p,
      id: preset ? crypto.randomUUID() : p.id,
      assumptions: preset
        ? "User-defined constant phase speeds and fuel flows; base references describe the original preset only."
        : p.assumptions,
      verification: "Custom scenario; performance values not verified.",
    };
  }
  const assumptions = {
    startingGal: "Starting fuel (US gal)",
    reserveGal: "Assumed reserve (US gal)",
    windKt: "Wind speed (kt)",
    windFrom: "Wind from (degrees true)",
    multiplier: "Route distance multiplier",
    preflight: "Initial preflight (min)",
    startup: "Initial startup and taxi (min)",
    final: "Final arrival processing (min)",
  };
  return (
    <div className="trip-work">
      <PageTitle
        title="Trip simulator"
        description="Explore how wind, stop activities and fuel purchases change an educational trip estimate. Not for operational flight planning or navigation."
      />
      <section className="panel content trip-intro">
        <div>
          <h2>{name}</h2>
          <p>
            {[trip.departure, ...itinerary(trip).map((s) => s.ident)].join(
              " → ",
            )}
          </p>
          {result && cost && (
            <p>
              <strong>{result.elapsedMin.toFixed(0)} min</strong> elapsed ·{" "}
              <strong>{result.burnedGal.toFixed(1)} US gal</strong> consumed ·{" "}
              <strong>USD {cost.totalUsd.toFixed(2)}</strong> estimated
            </p>
          )}
        </div>
        <nav className="trip-actions" aria-label="Trip workspace sections">
          {[
            ["Itinerary", "edit-route"],
            ["Aircraft", "edit-aircraft"],
            ["Travel costs", "edit-costs"],
            ["Saved trips", "trip-library"],
            ["Jump to results ↓", "trip-output"],
          ].map(([label, id]) => (
            <button
              key={id}
              onClick={() => document.getElementById(id!)?.focus()}
            >
              {label}
            </button>
          ))}
          <a href="#comparison">Compare aircraft</a>
        </nav>
        <label>
          Load example
          <select
            value=""
            onChange={(e) => {
              const title = e.target.value as (typeof examples)[number];
              restore({
                name: title,
                trip: example(title),
                profile: profiles[1]!,
              });
              setSelected("");
              setMessage("Example loaded as an unsaved scenario.");
            }}
          >
            <option value="">Choose a reproducible scenario</option>
            {examples.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </section>
      <section className="panel content">
        <h2 id="edit-route" tabIndex={-1}>
          Itinerary
        </h2>
        <button className="route-field" onClick={() => pick(-1)}>
          Departure {trip.departure}
          <span>
            {fields.get(trip.departure)?.name ?? "Airport unavailable"}
          </span>
        </button>
        <Numeric
          label="Fuel price at departure (USD / US gal)"
          value={trip.prices[trip.departure]!}
          change={(v) =>
            patch({ prices: { ...trip.prices, [trip.departure]: v } })
          }
        />
        {itinerary(trip).map((s, i) => {
          const returning = i === trip.stops.length;
          return (
            <fieldset key={i} data-stop-index={returning ? undefined : i}>
              <legend>
                {returning ? "Return to departure" : "Arrival stop " + (i + 1)}
              </legend>
              {result && cost && (
                <p>
                  {result.legs[i]!.modeledNm.toFixed(1)} NM ·{" "}
                  {result.legs[i]!.airMin.toFixed(1)} min airborne ·{" "}
                  {result.legs[i]!.dwellMin.toFixed(1)} min dwell ·{" "}
                  {cost.legs[i]!.burnedGal.toFixed(2)} US gal burned · USD{" "}
                  {cost.legs[i]!.totalUsd.toFixed(2)} leg cost
                </p>
              )}
              <div className="trip-actions">
                {returning ? (
                  <strong>{s.ident}</strong>
                ) : (
                  <>
                    <span
                      className="drag-stop"
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        dragging.current = i;
                        e.currentTarget.setPointerCapture(e.pointerId);
                      }}
                      onPointerMove={(e) => {
                        if (dragging.current === null) return;
                        if (e.clientY < 45) window.scrollBy(0, -24);
                        else if (e.clientY > window.innerHeight - 45)
                          window.scrollBy(0, 24);
                      }}
                      onPointerUp={(e) => {
                        const from = dragging.current;
                        dragging.current = null;
                        const to = document
                          .elementFromPoint(e.clientX, e.clientY)
                          ?.closest<HTMLElement>("[data-stop-index]")
                          ?.dataset.stopIndex;
                        if (
                          from !== null &&
                          to !== undefined &&
                          from !== Number(to)
                        )
                          move(from, Number(to) - from);
                      }}
                      onLostPointerCapture={() => {
                        dragging.current = null;
                      }}
                      title="Drag onto another stop, or use Move up and Move down"
                    >
                      ⠿ Drag
                    </span>
                    <button onClick={() => pick(i)}>
                      Destination {s.ident} ·{" "}
                      {fields.get(s.ident)?.name ?? "Airport unavailable"}
                    </button>
                    <button disabled={!i} onClick={() => move(i, -1)}>
                      Move up
                    </button>
                    <button
                      disabled={i === trip.stops.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      Move down
                    </button>
                    <button
                      onClick={() => {
                        setInsert(i);
                        pick(i);
                      }}
                    >
                      Insert before
                    </button>
                    <button
                      onClick={() => {
                        const stops = [...trip.stops];
                        stops.splice(i + 1, 0, structuredClone(s));
                        patch({ stops });
                      }}
                    >
                      Duplicate stop
                    </button>
                    <button
                      onClick={() =>
                        patch({ stops: trip.stops.filter((_, j) => j !== i) })
                      }
                    >
                      Remove
                    </button>
                  </>
                )}
              </div>
              <div className="inputs">
                <label>
                  Purchase at {s.ident}
                  <select
                    value={s.purchase}
                    onChange={(e) =>
                      stopAt(i, {
                        purchase: e.target.value as Stop["purchase"],
                        gallons:
                          Number.isFinite(s.gallons) && s.gallons >= 0
                            ? s.gallons
                            : 0,
                      })
                    }
                  >
                    <option value="none">No purchase</option>
                    <option value="quantity">Add quantity</option>
                    <option value="full">Fill tank</option>
                  </select>
                </label>
                {s.purchase === "quantity" && (
                  <Numeric
                    label="Purchase quantity (US gal)"
                    value={s.gallons}
                    change={(gallons) => stopAt(i, { gallons })}
                  />
                )}
                <Numeric
                  label={"Price at " + s.ident + " (USD / US gal)"}
                  value={trip.prices[s.ident]!}
                  change={(v) =>
                    patch({ prices: { ...trip.prices, [s.ident]: v } })
                  }
                />
              </div>
              <details>
                <summary>Stop activities</summary>
                <label>
                  Turnaround preset
                  <select
                    value={s.preset ?? "Custom stop"}
                    onChange={(e) => {
                      const preset = e.target.value as Preset;
                      stopAt(i, {
                        preset,
                        minutes: turnaround(preset, s.minutes),
                      });
                    }}
                  >
                    {presets.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <small>
                  Editable time allowances only. No service availability or
                  purchase is assumed.
                </small>
                <div className="inputs">
                  {(Object.keys(activities) as (keyof typeof activities)[])
                    .filter(
                      (k) =>
                        k !== "startup" ||
                        i < trip.stops.length + Number(trip.roundTrip) - 1,
                    )
                    .map((k) => (
                      <Numeric
                        key={k}
                        label={activities[k] + " (min)"}
                        value={s.minutes[k]}
                        change={(v) =>
                          stopAt(i, {
                            preset: "Custom stop",
                            minutes: { ...s.minutes, [k]: v },
                          })
                        }
                      />
                    ))}
                </div>
              </details>
              <details>
                <summary>Stop expenses</summary>
                <div className="inputs">
                  {(Object.keys(feeLabels) as (keyof typeof feeLabels)[]).map(
                    (k) => (
                      <Numeric
                        key={k}
                        label={feeLabels[k] + " fee (USD)"}
                        value={s.fees?.[k] ?? 0}
                        change={(v) =>
                          stopAt(i, { fees: { ...s.fees, [k]: v } })
                        }
                      />
                    ),
                  )}
                  {trip.economics?.mode === "Wet rental" && (
                    <Numeric
                      label="Fuel reimbursement (USD)"
                      value={s.reimbursementUsd ?? 0}
                      change={(v) => stopAt(i, { reimbursementUsd: v })}
                    />
                  )}
                </div>
              </details>
            </fieldset>
          );
        })}
        <div className="trip-actions">
          <button onClick={() => pick(trip.stops.length)}>
            Add destination
          </button>
          <label>
            <input
              type="checkbox"
              checked={trip.roundTrip}
              onChange={(e) => patch({ roundTrip: e.target.checked })}
            />{" "}
            Return to departure
          </label>
        </div>
      </section>
      <section className="panel content">
        <h2 id="edit-aircraft" tabIndex={-1}>
          Aircraft and scenario
        </h2>
        <p>{profile.verification}</p>
        <div className="inputs">
          <label>
            Aircraft profile
            <select
              value={profile.id}
              onChange={(e) =>
                setProfile(catalog.find((p) => p.id === e.target.value)!)
              }
            >
              {(catalog.some((p) => p.id === profile.id)
                ? catalog.map((p) => (p.id === profile.id ? profile : p))
                : [...catalog, profile]
              ).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.manufacturer} {p.model} · {p.variant}
                </option>
              ))}
            </select>
          </label>
          <label>
            Departure date and time (UTC)
            <input
              type="datetime-local"
              value={trip.startUtc}
              onChange={(e) => patch({ startUtc: e.target.value })}
            />
          </label>
        </div>
        <details>
          <summary>Edit aircraft profile</summary>
          <p>
            {profile.verification} {profile.assumptions} {profile.notes}{" "}
            <a href={profile.source}>Base model reference</a>
            {profile.cruiseReference && (
              <>
                {" "}
                · <a href={profile.cruiseReference}>Base cruise chart</a>
              </>
            )}
          </p>
          <div className="inputs">
            {(
              [
                "manufacturer",
                "model",
                "variant",
                "assumptions",
                "notes",
              ] as const
            ).map((k) => (
              <label key={k}>
                {k}
                <input
                  value={profile[k]}
                  onChange={(e) =>
                    setProfile({ ...custom(profile), [k]: e.target.value })
                  }
                />
              </label>
            ))}
            {Object.entries(performanceFields).map(([k, label]) => (
              <Numeric
                key={k}
                label={label}
                value={profile[k as keyof typeof performanceFields]}
                change={(v) =>
                  setProfile(
                    overridden(custom(profile), k as PerformanceField, v),
                  )
                }
              />
            ))}
          </div>
          <details>
            <summary>Evidence by performance field</summary>
            <dl>
              {fieldKeys.map((k) => {
                const e = profile.evidence[k];
                return (
                  <div key={k}>
                    <dt>
                      {performanceFields[k]} · {profile[k]}
                    </dt>
                    <dd>
                      {e.status} · {e.variant}. {e.conditions}{" "}
                      {e.url && (
                        <>
                          <a href={e.url}>
                            Source{e.page ? " (PDF p. " + e.page + ")" : ""}
                          </a>{" "}
                          · {e.revision ?? "Revision not identified"}
                        </>
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </details>
          <div className="trip-actions">
            <button
              onClick={() =>
                setProfile({
                  ...custom(profiles[1]!),
                  id: crypto.randomUUID(),
                  model: "Custom aircraft",
                  variant: "New scenario",
                })
              }
            >
              New profile
            </button>
            <button
              onClick={() =>
                setProfile({
                  ...custom(profile),
                  id: crypto.randomUUID(),
                  variant: profile.variant + " copy",
                })
              }
            >
              Duplicate profile
            </button>
            <button
              onClick={() => {
                const base = profiles.find((p) => p.id === profile.baseId);
                if (!base) {
                  setMessage(
                    "This base model is unavailable. Select an existing profile to start a new scenario.",
                  );
                  return;
                }
                setProfile({ ...base, id: profile.id });
              }}
            >
              Reset to base values
            </button>
            <button
              disabled={!validProfile(profile)}
              onClick={() => {
                const p = custom(profile);
                setProfile(p);
                save(p);
              }}
            >
              Save custom profile
            </button>
          </div>
        </details>
        <div className="inputs">
          {Object.entries(assumptions).map(([k, label]) => (
            <Numeric
              key={k}
              label={label}
              value={trip[k as keyof typeof assumptions]}
              change={(v) => patch({ [k]: v })}
            />
          ))}
        </div>
      </section>
      <CostEditor
        value={trip.economics}
        change={(economics) => patch({ economics })}
      />
      <section className="panel content">
        <h2 id="trip-library" tabIndex={-1}>
          Saved itineraries
        </h2>
        <label>
          Search saved trips
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="inputs">
          <label>
            Itinerary name
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            Load itinerary
            <select
              value=""
              onChange={(e) => {
                const s = library.data.trips.find(
                  (s) => s.name === e.target.value,
                );
                if (s) {
                  restore(s);
                  const current = catalog.find((p) => p.id === s.profile.id);
                  setMessage(
                    !current ||
                      fieldKeys.some((k) => current[k] !== s.profile[k])
                      ? "Loaded the saved aircraft snapshot. The current library profile differs or is unavailable."
                      : "Loaded the itinerary and its saved aircraft snapshot.",
                  );
                }
              }}
            >
              <option value="">Choose a saved trip</option>
              {library.data.trips
                .filter((s) =>
                  s.name.toLowerCase().includes(search.toLowerCase()),
                )
                .map((s) => (
                  <option key={s.name}>{s.name}</option>
                ))}
            </select>
          </label>
        </div>
        <button
          disabled={!result || !name.trim()}
          onClick={() => save({ name: name.trim(), trip, profile })}
        >
          Save itinerary
        </button>
        <div className="trip-actions">
          <button disabled={!result} onClick={copyTrip}>
            Duplicate trip
          </button>
          <button
            disabled={!selected}
            onClick={() =>
              libraryAction(() => {
                const entry = readLibrary().trips.find(
                  (s) => s.name === selected,
                );
                if (!entry) throw new Error("The saved trip no longer exists.");
                downloadTrip(
                  JSON.stringify({ version: 2, ...entry }, null, 2),
                  "json",
                );
              })
            }
          >
            Export saved entry
          </button>
          <button
            disabled={!selected || !name.trim() || selected === name.trim()}
            onClick={() =>
              libraryAction(() => {
                const data = changeSaved(selected, name);
                setSelected(name.trim());
                setName(name.trim());
                setLibrary({ data, message: "" });
                setMessage("Saved trip renamed.");
              })
            }
          >
            Rename saved trip
          </button>
          <button
            disabled={!selected}
            onClick={() => {
              if (
                window.confirm(
                  "Delete saved trip “" + selected + "” from this browser?",
                )
              )
                libraryAction(() => {
                  setLibrary({
                    data: changeSaved(selected, null),
                    message: "",
                  });
                  setSelected("");
                  setMessage(
                    "Deleted from the library. The open scenario has not changed.",
                  );
                });
            }}
          >
            Delete saved trip
          </button>
        </div>
        {selected && (
          <p>
            Library entry: {selected} · Last modified:{" "}
            {library.data.trips.find((s) => s.name === selected)?.modified ??
              "unknown (older save)"}
          </p>
        )}
        <label>
          Import scenario JSON
          <input
            type="file"
            accept=".json,application/json"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                const s = parseScenario(await file.text());
                expenses(s.trip, simulate(s.trip, s.profile, fields));
                s.name = unusedName(s.name);
                const data = saveItem(s);
                restore(s);
                setLibrary({ data, message: "" });
                setMessage("Imported as " + s.name + ".");
              } catch (err) {
                setMessage(
                  err instanceof Error ? err.message : "Invalid scenario JSON.",
                );
              }
            }}
          />
        </label>
        <p role="status">{message || library.message}</p>
        {library.message && (
          <button
            onClick={() => {
              try {
                downloadTrip(libraryBackup(), "json");
              } catch {
                setMessage(
                  "Browser storage cannot be read. Enable local storage to export a backup.",
                );
              }
            }}
          >
            Export raw library backup
          </button>
        )}
      </section>
      <div
        id="trip-output"
        tabIndex={-1}
        aria-label="Trip results"
        role="region"
      />
      {error && (
        <p className="note" role="alert">
          {error}
        </p>
      )}
      {route.length === 1 + itinerary(trip).length && <TripMap route={route} />}
      {result && (
        <>
          <header className="print-only">
            <h1>{name}</h1>
            <p>
              Educational simulation only. Not for flight planning or
              navigation.
            </p>
            <p>
              {route.map((a) => a.ident).join(" → ")} · UTC start{" "}
              {trip.startUtc} · {profile.manufacturer} {profile.model}{" "}
              {profile.variant}
            </p>
            <p>
              Wind {trip.windKt} kt from {trip.windFrom}° true; distance
              multiplier {trip.multiplier}; starting {trip.startingGal} US gal;
              reserve {trip.reserveGal} US gal. {profile.assumptions}{" "}
              {profile.verification}
            </p>
            <p>
              {(trip.economics ?? defaultEconomics).mode} ·{" "}
              {(trip.economics ?? defaultEconomics).basis} · USD{" "}
              {(trip.economics ?? defaultEconomics).hourlyUsd}/h ·{" "}
              {(trip.economics ?? defaultEconomics).travelers} traveler(s).
            </p>
          </header>
          <CostReport trip={trip} r={result} cost={cost!} />
          <TripResults r={result} capacity={profile.capacity} route={route} />
          <div className="trip-actions">
            <button onClick={() => window.print()}>
              Print scenario summary
            </button>
            <button onClick={() => downloadTrip(tripCsv(result, cost), "csv")}>
              Export CSV
            </button>
            <button
              onClick={() =>
                downloadTrip(
                  tripJson(trip, profile, result, cost, name),
                  "json",
                )
              }
            >
              Export JSON
            </button>
          </div>
        </>
      )}
      <details className="panel content">
        <summary>Calculation assumptions</summary>
        <p>
          Constant true wind and phase TAS on each initial great-circle bearing.
          The multiplier represents extra distance, not ATC routing. Climb and
          descent use the profile's independent vertical rates relative to a
          common field level; short legs scale both phases. No terrain or
          airspace modeling.
        </p>
        <p>
          Only airborne phases, taxi and startup burn fuel. Initial fuel is
          valued at departure price; purchases update the weighted average cost
          of fuel on board. Reserve is a user assumption checked before buying
          fuel, not a regulatory determination. The ledger uses UTC; timeline
          displays can use airport-local time.
        </p>
      </details>
      {picker !== null && (
        <Dialog
          title={
            picker === -1 ? "Select departure airport" : "Select destination"
          }
          close={() => {
            pick(null);
            setInsert(null);
          }}
        >
          <AirportPicker airports={airports} onPick={choose} />
        </Dialog>
      )}
    </div>
  );
}
