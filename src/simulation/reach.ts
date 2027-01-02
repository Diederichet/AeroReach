import { type Airport } from "../domain/models";
import { type Profile } from "../domain/profiles";
import {
  newTrip,
  defaultEconomics,
  costModes,
  type Field,
  type Economics,
} from "../domain/trip";
import { expenses } from "./expenses";
import { distanceNm } from "../geo/distance";
import { simulate, belowReserve } from "./trip";

export const defaults = {
  origin: "KGMU",
  aircraft: "172S",
  minutes: 180,
  customMinutes: 90,
  basis: "elapsedMin",
  fuel: 24,
  reserve: 4,
  wind: 0,
  direction: 0,
  ground: 10,
  arrival: 5,
  multiplier: 1,
  price: 6,
  maxCost: null as number | null,
  type: "fixed-wing",
  minFt: 0,
  surface: "",
  round: false,
  dwell: 30,
};
export type Scenario = typeof defaults & {
  sameRunway?: boolean;
  hourlyUsd?: number;
  costMode?: Economics["mode"];
  minMargin?: number;
  maxBurn?: number;
  maxNm?: number;
};
export function validSettings(s: Scenario) {
  return (
    (s.costMode === undefined || costModes.includes(s.costMode)) &&
    [s.hourlyUsd, s.minMargin, s.maxBurn, s.maxNm].every(
      (n) => n === undefined || (Number.isFinite(n) && n >= 0),
    ) &&
    (s.sameRunway === undefined || typeof s.sameRunway === "boolean") &&
    Object.entries(defaults).every(([key, v]) => {
      const value = s[key as keyof Scenario];
      if (key === "maxCost")
        return (
          value === null ||
          (typeof value === "number" && Number.isFinite(value) && value >= 0)
        );
      return (
        typeof value === typeof v &&
        (typeof value !== "number" || (Number.isFinite(value) && value >= 0))
      );
    }) &&
    s.direction <= 360 &&
    s.multiplier >= 1 &&
    ["elapsedMin", "engineMin", "airMin"].includes(s.basis)
  );
}
export function explorerTrip(
  s: Scenario,
  to: string,
  start = "2000-01-01T12:00",
) {
  const t = newTrip(s.origin, to, start);
  if (s.costMode || s.hourlyUsd)
    t.economics = {
      ...defaultEconomics,
      mode: s.costMode ?? "Operating costs",
      hourlyUsd: s.hourlyUsd ?? 0,
    };
  Object.assign(t, {
    startingGal: s.fuel,
    reserveGal: s.reserve,
    roundTrip: s.round,
    windKt: s.wind,
    windFrom: s.direction,
    multiplier: s.multiplier,
    preflight: 0,
    startup: s.ground / 2,
    final: s.arrival,
  });
  for (const stop of [t.stops[0]!, t.returnStop]) {
    stop.minutes.landing = s.ground / 2;
    stop.minutes.shutdown = 0;
    stop.minutes.startup = s.ground / 2;
  }
  t.stops[0]!.minutes.visit = s.round ? s.dwell : 0;
  t.prices = { [to]: s.price, [s.origin]: s.price };
  return t;
}
export interface Estimate {
  air: number;
  total: number;
  engine: number;
  burned: number;
  cost: number;
  remaining: number;
  modeled: number;
}
export type Row = {
  a: Airport;
  nm: number;
  metrics?: Estimate;
  reasons: string[];
};
export function duration(m: Estimate, s: Scenario) {
  return s.basis === "airMin"
    ? m.air
    : s.basis === "engineMin"
      ? m.engine
      : m.total;
}
function estimate(
  s: Scenario,
  p: Profile,
  to: string,
  fields: ReadonlyMap<string, Field>,
): Estimate {
  const trip = explorerTrip(s, to);
  const r = simulate(trip, p, fields);
  return {
    air: r.airMin,
    total: r.elapsedMin,
    engine: r.engineMin,
    burned: r.burnedGal,
    cost: s.costMode || s.hourlyUsd ? expenses(trip, r).totalUsd : r.burnCost,
    remaining: r.remainingGal,
    modeled: r.legs.reduce((d, l) => d + l.modeledNm, 0),
  };
}
// A budget can disqualify a completed trip without changing the ledger.
export function budgetReasons(m: Estimate, s: Scenario, reasons: string[]) {
  if (s.maxCost !== null && m.cost > s.maxCost + 1e-9)
    reasons.push(s.hourlyUsd ? "Trip cost" : "Fuel cost");
  if (duration(m, s) > s.minutes + 1e-8) reasons.push("Time budget");
}
export function evaluate(
  s: Scenario,
  p: Profile,
  origin: Airport,
  a: Airport,
  fields: ReadonlyMap<string, Field>,
): Row {
  const reasons: string[] = [];
  const row: Row = { a, nm: distanceNm(origin, a), reasons };
  if (s.minFt && (a.longestFt === null || a.longestFt < s.minFt))
    reasons.push(
      a.longestFt === null ? "Runway length unknown" : "Runway length",
    );
  if (s.surface && !a.surfaces.includes(s.surface))
    reasons.push(
      a.surfaces.length ? "Runway surface" : "Runway surface unknown",
    );
  if (
    s.sameRunway &&
    s.minFt > 0 &&
    s.surface &&
    !reasons.length &&
    !a.runways?.some(
      (r) =>
        r.closed === false &&
        r.lengthFt !== null &&
        r.lengthFt >= s.minFt &&
        r.surface === s.surface,
    )
  )
    reasons.push(
      a.runways
        ? "No single reported non-closed runway matches both filters"
        : "Individual runway records unavailable",
    );
  try {
    const m = estimate(s, p, a.ident, fields);
    row.metrics = m;
    if (s.maxNm !== undefined && m.modeled > s.maxNm + 1e-9)
      reasons.push("Modeled distance limit");
    if (s.maxBurn !== undefined && m.burned > s.maxBurn + 1e-9)
      reasons.push("Fuel consumption limit");
    if (belowReserve(m.remaining, s.reserve)) reasons.push("Fuel reserve");
    else if (s.minMargin && belowReserve(m.remaining, s.reserve + s.minMargin))
      reasons.push("Reserve margin");
    budgetReasons(m, s, reasons);
  } catch (e) {
    reasons.push(e instanceof Error ? e.message : "Unavailable estimate");
  }
  return row;
}
export function candidates(airports: Airport[], s: Scenario) {
  return airports.filter(
    (a) =>
      a.ident !== s.origin &&
      (s.type === "all" ||
        (s.type === "fixed-wing"
          ? a.type.endsWith("_airport")
          : a.type === s.type)),
  );
}
export function withinTime(row: Row, s: Scenario, minutes: number) {
  return (
    !!row.metrics &&
    row.reasons.every((r) => r === "Time budget") &&
    duration(row.metrics, s) <= minutes + 1e-8
  );
}
export function matchesScope(row: Row, scope: string) {
  if (scope === "all") return true;
  if (scope === "within") return row.reasons.length === 0;
  if (scope === "outside") return row.reasons.length > 0;
  return row.reasons.some((reason) => {
    if (reason === "Time budget") return scope === "time";
    if (
      reason === "Fuel reserve" ||
      reason === "Reserve margin" ||
      reason === "Fuel consumption limit" ||
      reason.includes("insufficient simulated fuel")
    )
      return scope === "fuel";
    return scope === "other";
  });
}

export function orderRows(rows: Row[], order: string) {
  return [...rows].sort((l, r) => {
    let diff = 0;
    if (order === "name") diff = l.a.name.localeCompare(r.a.name);
    else if (order === "region" || order === "municipality" || order === "type")
      diff = (l.a[order] ?? "\uffff").localeCompare(r.a[order] ?? "\uffff");
    else if (order === "margin")
      diff =
        (r.metrics?.remaining ?? -Infinity) -
        (l.metrics?.remaining ?? -Infinity);
    else if (order === "popularity") diff = r.a.commentCount - l.a.commentCount;
    else if (order === "furthest") diff = r.nm - l.nm;
    else if (order === "nearest") diff = l.nm - r.nm;
    else if (
      order === "cost" ||
      order === "air" ||
      order === "engine" ||
      order === "total" ||
      order === "burned" ||
      order === "remaining"
    )
      diff =
        (l.metrics?.[order] ?? Infinity) - (r.metrics?.[order] ?? Infinity);
    return diff || l.nm - r.nm || l.a.id - r.a.id;
  });
}
// Sample theoretical destinations on the same sphere as distanceNm.
export function projected(origin: Field, deg: number, nm: number): Field {
  const rad = Math.PI / 180,
    angle = deg * rad,
    arc = (nm * 1852) / 6371008.8,
    lat = origin.lat * rad;
  const dest = Math.asin(
    Math.sin(lat) * Math.cos(arc) +
      Math.cos(lat) * Math.sin(arc) * Math.cos(angle),
  );
  const delta = Math.atan2(
    Math.sin(angle) * Math.sin(arc) * Math.cos(lat),
    Math.cos(arc) - Math.sin(lat) * Math.sin(dest),
  );
  return {
    ident: "@contour",
    lat: dest / rad,
    lon: ((origin.lon + delta / rad + 540) % 360) - 180,
  };
}
export function contour(
  s: Scenario,
  p: Profile,
  origin: Field,
  minutes: number,
) {
  const points: [number, number][] = [];
  const fields = new Map<string, Field>([[origin.ident, origin]]);
  for (let deg = 0; deg < 360; deg += 10) {
    let lo = 0,
      hi = Math.min(
        10799,
        ((minutes / 60) *
          (Math.max(p.cruiseKt, p.climbKt, p.descentKt) + s.wind)) /
          s.multiplier,
      );
    for (let i = 0; i < 15; i++) {
      const mid = (lo + hi) / 2,
        dest = projected(origin, deg, mid);
      fields.set(dest.ident, dest);
      try {
        const m = estimate(s, p, dest.ident, fields);
        if (
          duration(m, s) <= minutes &&
          (s.maxBurn === undefined || m.burned <= s.maxBurn + 1e-9) &&
          (s.maxNm === undefined || m.modeled <= s.maxNm + 1e-9) &&
          !belowReserve(m.remaining, s.reserve + (s.minMargin ?? 0)) &&
          (s.maxCost === null || m.cost <= s.maxCost)
        ) {
          lo = mid;
          continue;
        }
      } catch {
        /* An infeasible wind or depleted tank bounds this bearing. */
      }
      hi = mid;
    }
    const dest = projected(origin, deg, lo);
    points.push([dest.lat, dest.lon]);
  }
  return points;
}
