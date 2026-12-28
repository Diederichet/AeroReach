import { useMemo, useState } from "react";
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
  type Profile,
} from "../domain/profiles";
import type { Airport } from "../domain/models";
import { simulate } from "../simulation/trip";
import { readLibrary, saveItem } from "../storage/trips";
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
    return { data: readLibrary(), message: "" };
  } catch {
    return {
      data: { profiles: [], trips: [] } as Pick<
        ReturnType<typeof readLibrary>,
        "trips" | "profiles"
      >,
      message: "Local library unavailable. Changes can still be exported.",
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
  const { result, error } = useMemo(() => {
    try {
      return { result: simulate(trip, profile, fields) };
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
    if (picker === -1) {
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
      setMessage("Saved in this browser.");
    } catch {
      setMessage("Could not save in this browser. Export JSON to keep a copy.");
    }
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
      <section className="panel content">
        <button
          className="jump"
          onClick={() => document.getElementById("trip-output")?.focus()}
        >
          Jump to results ↓
        </button>
        <h2>Aircraft and scenario</h2>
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
                ? catalog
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
                change={(v) => setProfile({ ...custom(profile), [k]: v })}
              />
            ))}
          </div>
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
                const base =
                  profiles.find((p) => p.id === profile.baseId) ?? profiles[1]!;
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
      <section className="panel content">
        <h2>Itinerary</h2>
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
            <fieldset key={i}>
              <legend>{returning ? "Return" : "Stop " + (i + 1)}</legend>
              <div className="trip-actions">
                {returning ? (
                  <strong>{s.ident}</strong>
                ) : (
                  <>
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
                          stopAt(i, { minutes: { ...s.minutes, [k]: v } })
                        }
                      />
                    ))}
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
        <h2>Saved itineraries</h2>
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
                  setTrip(s.trip);
                  setProfile(s.profile);
                  setName(s.name);
                  const a = fields.get(s.trip.departure);
                  if (a) onDeparture(a);
                }
              }}
            >
              <option value="">Choose a saved trip</option>
              {library.data.trips.map((s) => (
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
        <p role="status">{message || library.message}</p>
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
          <TripResults r={result} capacity={profile.capacity} />
          <div className="trip-actions">
            <button onClick={() => downloadTrip(tripCsv(result), "csv")}>
              Export CSV
            </button>
            <button
              onClick={() =>
                downloadTrip(tripJson(trip, profile, result), "json")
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
          descent use 500 ft/min relative to a common field level; short legs
          scale both phases. No terrain or airspace modeling.
        </p>
        <p>
          Only airborne phases, taxi and startup burn fuel. Initial fuel is
          valued at departure price; purchases update the weighted average cost
          of fuel on board. Reserve is a user assumption checked before buying
          fuel, not a regulatory determination. All times are UTC.
        </p>
      </details>
      {picker !== null && (
        <Dialog
          title={
            picker === -1 ? "Select departure airport" : "Select destination"
          }
          close={() => pick(null)}
        >
          <AirportPicker airports={airports} onPick={choose} />
        </Dialog>
      )}
    </div>
  );
}
