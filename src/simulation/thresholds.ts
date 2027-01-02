import type { Profile } from "../domain/profiles";
import { bearingTrue } from "../geo/distance";
import { differences, itineraryMetrics, type Metrics } from "./intelligence";
import { explorerTrip, projected, type Scenario } from "./reach";
import { groundSpeed } from "./trip";
import { invalid, settings, type Experiment, type Fields } from "./sensitivity";

export interface Reference {
  profile: Profile;
  rate: number;
  save: number;
}
export type Threshold = number | string;
const absent = "No crossing in the tested domain";
const reason = (err: unknown) =>
  err instanceof Error ? err.message : "Unavailable estimate";
function attempt<T>(fn: () => T) {
  try {
    return fn();
  } catch (err) {
    return reason(err);
  }
}
// At a fixed track each profile has one transition between scaled phases and cruise.
// Never bisect the time difference across a change in either profile's slope.
export function distanceThreshold(
  e: Experiment,
  fields: Fields,
  other: Profile,
  save: number,
): Threshold {
  const { p, s } = settings(e, e.values);
  const origin = fields.get(e.origin)!,
    target = fields.get(e.target)!;
  const track = bearingTrue(origin, target);
  if (track === null) return "Undefined bearing";
  if (other.cruiseKt <= p.cruiseKt) return "Choose a higher cruise speed";
  if (!Number.isFinite(save) || save <= 0)
    return "Enter a positive time saving";
  const breaks = [0, 1000];
  for (const profile of [p, other]) {
    if (s.fuel > profile.capacity) return "Starting fuel exceeds capacity";
    const climb = groundSpeed(profile.climbKt, s.wind, s.direction, track);
    const descent = groundSpeed(profile.descentKt, s.wind, s.direction, track);
    if (profile.heightFt && (climb === null || descent === null))
      return "Wind prevents the modeled transitions";
    const transition =
      (profile.heightFt *
        ((climb ?? 0) / profile.climbFpm +
          (descent ?? 0) / profile.descentFpm)) /
      60 /
      s.multiplier;
    if (transition > 0 && transition < 1000) breaks.push(transition);
  }
  function saving(nm: number) {
    const to = projected(origin, track!, nm);
    const coords = new Map([
      [origin.ident, origin],
      [to.ident, to],
    ]);
    const trip = explorerTrip(s, to.ident);
    try {
      const a = itineraryMetrics(trip, p, coords),
        b = itineraryMetrics(trip, other, coords);
      return a.eligible && b.eligible ? a.time - b.time : null;
    } catch {
      return null;
    }
  }
  // With constant wind, positive phase flows and no purchases, feasible fuel
  // inventories form a prefix. Locate its endpoint before checking each segment.
  if (saving(0) === null)
    return "Insufficient fuel for ground operations and reserve";
  let end = 1000;
  if (saving(end) === null) {
    let lo = 0,
      hi = end;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (saving(mid) === null) hi = mid;
      else lo = mid;
    }
    end = lo;
  }
  const points = [...breaks.filter((n) => n < end), end].sort((a, b) => a - b);
  let previous = 0,
    last = 0;
  for (const nm of points) {
    const current = saving(nm);
    if (current === null) return "Unresolved feasibility boundary";
    if (current > last && current >= save - 1e-8) {
      const root =
        previous + ((nm - previous) * (save - last)) / (current - last);
      const checked = saving(Math.min(root, end));
      if (checked != null && Math.abs(checked - save) < 1e-5)
        return Math.min(root, end);
      return "Unresolved time crossing";
    }
    previous = nm;
    last = current;
  }
  return absent;
}
export function priceThreshold(
  a: Metrics,
  b: Metrics,
  price: number,
): Threshold {
  // One leg, dry rates and no fuel purchases. Price only affects the fuel line.
  const slope = b.burn - a.burn;
  const difference = b.cost! - a.cost!;
  const intercept = difference - price * slope;
  if (Math.abs(slope) < 1e-10)
    return Math.abs(intercept) < 1e-8
      ? "Equal throughout the price interval"
      : absent;
  if (Math.abs(intercept) < 1e-9) return 0;
  if (Math.abs(intercept + 30 * slope) < 1e-9) return 30;
  const priceAtParity = -intercept / slope;
  return priceAtParity > 0 && priceAtParity < 30 ? priceAtParity : absent;
}
export function thresholds(
  e: Experiment,
  fields: Fields,
  reference: Reference,
) {
  const { p, s } = settings(e, e.values);
  const issue = invalid(e.values, p);
  if (issue) throw Error(issue);
  const to = fields.get(e.target);
  if (!to || !fields.has(e.origin) || e.target === e.origin)
    throw Error("Choose two distinct airports.");
  const fly = (profile: Profile, changes: Partial<Scenario> = {}) =>
    itineraryMetrics(
      explorerTrip({ ...s, ...changes }, to.ident),
      profile,
      fields,
    );
  const primary = attempt(() => fly(p));
  const alternative = attempt(() =>
    fly(reference.profile, { hourlyUsd: reference.rate }),
  );
  const required = attempt(() => {
    const full = fly(p, { fuel: p.capacity });
    return full.eligible
      ? full.burn + s.reserve
      : "Reserve cannot be met within usable capacity";
  });
  const unreachable =
    typeof primary === "string"
      ? primary
      : !primary.eligible
        ? "Reserve violated"
        : null;
  const pairIssue =
    unreachable ??
    (typeof alternative === "string"
      ? alternative
      : !alternative.eligible
        ? "Alternative violates reserve"
        : null);
  let incremental: Threshold = pairIssue ?? "No positive time saving";
  let parity: Threshold = pairIssue ?? absent;
  if (
    !pairIssue &&
    typeof primary !== "string" &&
    typeof alternative !== "string"
  ) {
    incremental = differences(alternative, primary).incremental ?? incremental;
    parity = priceThreshold(primary, alternative, s.price);
  }
  const minimum =
    typeof primary === "string"
      ? primary
      : (unreachable ??
        (!to.type.endsWith("_airport")
          ? "Outside fixed-wing inventory"
          : primary.cost! > e.values.budget + 1e-9
            ? "Spending limit exceeded"
            : primary.time));
  const dwell =
    typeof primary === "string"
      ? primary
      : (unreachable ??
        (primary.time - e.values.dwell > s.minutes
          ? "Already over at zero dwell"
          : s.minutes - primary.time + e.values.dwell));
  return {
    distance: attempt(() =>
      distanceThreshold(e, fields, reference.profile, reference.save),
    ),
    incremental,
    parity,
    dwell,
    minimum,
    required,
  };
}
