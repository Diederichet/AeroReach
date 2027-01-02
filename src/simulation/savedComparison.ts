import type { Saved } from "../storage/trips";
import { activities, itinerary, defaultEconomics } from "../domain/trip";
import { performanceFields, fieldKeys } from "../domain/profiles";
import { itineraryMetrics, differences } from "./intelligence";
import type { Fields } from "./sensitivity";
export function assumptions({ trip: t, profile: p }: Saved) {
  const eco = t.economics ?? defaultEconomics;
  const values: Record<string, string | number> = {
    Aircraft: [p.manufacturer, p.model, p.variant].join(" "),
    Route: [t.departure, ...itinerary(t).map((s) => s.ident)].join(" → "),
    "Start (UTC)": t.startUtc,
    "Return to departure": t.roundTrip ? "Yes" : "No",
    "Wind (kt)": t.windKt,
    "Wind from (° true)": t.windFrom,
    "Starting fuel (US gal)": t.startingGal,
    "Reserve (US gal)": t.reserveGal,
    "Route multiplier": t.multiplier,
    "Preflight (min)": t.preflight,
    "First startup (min)": t.startup,
    "Final processing (min)": t.final,
    "Cost model": eco.mode,
    "Billing basis": eco.basis,
    "Hourly USD": eco.hourlyUsd,
    "Specified hours": eco.hours,
    Travelers: eco.travelers,
  };
  for (const k of fieldKeys) values[performanceFields[k]] = p[k];
  for (const code of new Set([
    t.departure,
    ...itinerary(t).map((s) => s.ident),
  ]))
    values[code + " USD/US gal"] = t.prices[code] ?? "Missing";
  for (const [i, stop] of itinerary(t).entries()) {
    const prefix = "Stop " + (i + 1) + " · ";
    values[prefix + "Airport"] = stop.ident;
    values[prefix + "Refueling choice"] =
      stop.purchase === "quantity" ? stop.gallons + " US gal" : stop.purchase;
    for (const key of Object.keys(activities) as (keyof typeof activities)[])
      values[prefix + activities[key] + " (min)"] = stop.minutes[key];
    for (const [fee, amount] of Object.entries(stop.fees ?? {}))
      values[prefix + fee + " (USD)"] = amount;
    values[prefix + "Reimbursement (USD)"] = stop.reimbursementUsd ?? 0;
  }
  return values;
}
export function compareSaved(a: Saved, b: Saved, fields: Fields) {
  function replay(saved: Saved) {
    try {
      return { metrics: itineraryMetrics(saved.trip, saved.profile, fields) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : "Unavailable" };
    }
  }
  const left = replay(a),
    right = replay(b),
    first = assumptions(a),
    second = assumptions(b);
  const rows = [
    ...new Set([...Object.keys(first), ...Object.keys(second)]),
  ].map((label) => ({
    label,
    left: first[label],
    right: second[label],
    changed: first[label] !== second[label],
  }));
  return {
    inputs: [a, b],
    left,
    right,
    rows,
    changes: rows.filter((r) => r.changed),
    differences: right.metrics
      ? differences(right.metrics, left.metrics)
      : null,
  };
}
