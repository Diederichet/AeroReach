import type { Airport, Snapshot } from "../domain/models";
import { profiles, type Profile } from "../domain/profiles";
import { defaultEconomics, type Trip, type Economics } from "../domain/trip";
import { municipalityKey } from "./discovery";
import { expenses } from "./expenses";
import { simulate, belowReserve } from "./trip";
import {
  candidates,
  defaults,
  evaluate,
  contour,
  type Scenario,
} from "./reach";

export type Mode = "Itinerary" | "Accessibility" | "Assumptions";
export type FuelPolicy =
  "Equal quantity" | "Equal percentage" | "Full tanks" | "Individual";
export interface Entry {
  profile: Profile;
  fuel: number;
  wind: number;
  direction: number;
  multiplier: number;
  costMode: Economics["mode"];
  rate: number | null;
}
export interface Comparison {
  schema: 1;
  engine: string;
  snapshot: Snapshot["meta"];
  trip: Trip;
  mode: Mode;
  entries: Entry[];
  baseline: number;
  policy: FuelPolicy;
  quantity: number;
  percent: number;
  limit: "Time only" | "Spending only" | "Both budgets";
  reservePolicy: "Quantity" | "Cruise minutes";
  reserve: number;
  minutes: number;
  budget: number;
  travelers: number;
}
export const engine = "trip-reach/1.1.0";
export function entry(profile: Profile, trip: Trip): Entry {
  const economics = trip.economics ?? defaultEconomics;
  return {
    profile,
    fuel: trip.startingGal,
    wind: trip.windKt,
    direction: trip.windFrom,
    multiplier: trip.multiplier,
    costMode: economics.mode,
    rate: economics.mode === "Fuel only" ? null : economics.hourlyUsd,
  };
}
export function comparison(trip: Trip, snapshot: Snapshot["meta"]): Comparison {
  return {
    schema: 1,
    engine,
    snapshot,
    trip,
    mode: "Itinerary",
    entries: [profiles[1]!, profiles.find((p) => p.id === "PA-28-181")!].map(
      (p) => entry(p, trip),
    ),
    baseline: 0,
    limit: "Both budgets",
    policy: "Equal quantity",
    quantity: trip.startingGal,
    percent: 50,
    reservePolicy: "Quantity",
    reserve: trip.reserveGal,
    minutes: 180,
    budget: 300,
    travelers: trip.economics?.travelers ?? 1,
  };
}
export const finite = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;
export function normalized(c: Comparison, e: Entry) {
  const p = e.profile;
  if (
    c.policy === "Equal percentage" &&
    (!finite(c.percent) || c.percent > 100)
  )
    throw Error("Enter a tank fill between 0 and 100%.");
  if (e.costMode !== "Fuel only" && e.rate !== null && !finite(e.rate))
    throw Error("Enter a nonnegative hourly rate or leave it blank.");
  const startingGal =
    c.policy === "Individual"
      ? e.fuel
      : c.policy === "Full tanks"
        ? p.capacity
        : c.policy === "Equal percentage"
          ? (p.capacity * c.percent) / 100
          : c.quantity;
  const reserveGal =
    c.reservePolicy === "Quantity" ? c.reserve : (p.cruiseGph * c.reserve) / 60;
  if (!finite(startingGal) || startingGal > p.capacity)
    throw Error("Starting fuel outside usable capacity.");
  if (!finite(reserveGal) || reserveGal > startingGal)
    throw Error("Starting fuel cannot cover the reserve.");
  return { startingGal, reserveGal };
}
export function tripMetrics(
  c: Comparison,
  e: Entry,
  fields: ReadonlyMap<string, Airport>,
) {
  const t = {
    ...c.trip,
    ...normalized(c, e),
    ...(c.mode === "Assumptions"
      ? { windKt: e.wind, windFrom: e.direction, multiplier: e.multiplier }
      : {}),
    economics: {
      ...defaultEconomics,
      mode: e.costMode,
      hourlyUsd: e.rate ?? 0,
      travelers: c.travelers,
    },
  };
  return itineraryMetrics(
    t,
    e.profile,
    fields,
    e.costMode === "Fuel only" || finite(e.rate),
  );
}
export function itineraryMetrics(
  t: Trip,
  profile: Profile,
  fields: Parameters<typeof simulate>[2],
  complete = true,
) {
  const r = simulate(t, profile, fields);
  const eligible = r.legs.every(
    (l) => !belowReserve(l.beforePurchaseGal, t.reserveGal),
  );
  const cost = complete ? expenses(t, r) : null;
  return {
    direct: r.legs.reduce((sum, l) => sum + l.directNm, 0),
    modeled: r.legs.reduce((sum, l) => sum + l.modeledNm, 0),
    air: r.airMin,
    engine: r.engineMin,
    time: r.elapsedMin,
    burn: r.burnedGal,
    remaining: r.remainingGal,
    margin: r.reserveMarginGal,
    value: r.burnCost,
    expenditure: r.expenditure,
    cost: cost?.totalUsd ?? null,
    perNm: cost?.perNm ?? null,
    perTraveler: cost?.perTraveler ?? null,
    eligible,
    warnings: r.warnings,
  };
}
export type Metrics = ReturnType<typeof tripMetrics>;
export function differences(row: Metrics, base?: Metrics) {
  const saved = base?.eligible && row.eligible ? base.time - row.time : null;
  const extra =
    saved !== null && row.cost !== null && base?.cost != null
      ? row.cost - base.cost
      : null;
  return {
    saved,
    extra,
    incremental:
      saved !== null && saved > 0 && extra !== null
        ? (extra * 60) / saved
        : null,
  };
}
export function efficient(row: Metrics, rows: Metrics[]) {
  return (
    row.eligible &&
    row.cost !== null &&
    !rows.some(
      (o) =>
        o.eligible &&
        o.cost !== null &&
        o.cost <= row.cost! &&
        o.time <= row.time &&
        (o.cost < row.cost! || o.time < row.time),
    )
  );
}
export function access(
  c: Comparison,
  e: Entry,
  airports: Airport[],
  fields: Map<string, Airport>,
) {
  const { startingGal, reserveGal } = normalized(c, e);
  const missingRate = e.costMode !== "Fuel only" && !finite(e.rate);
  if (c.limit !== "Time only" && missingRate)
    throw Error("Enter an hourly rate to compare spending.");
  const s: Scenario = {
    ...defaults,
    origin: c.trip.departure,
    aircraft: e.profile.id,
    fuel: startingGal,
    reserve: reserveGal,
    minutes: c.limit === "Spending only" ? Number.MAX_VALUE : c.minutes,
    maxCost: c.limit === "Time only" ? null : c.budget,
    wind: c.trip.windKt,
    direction: c.trip.windFrom,
    multiplier: c.trip.multiplier,
    price: c.trip.prices[c.trip.departure]!,
    hourlyUsd: e.rate ?? 0,
    costMode: e.costMode,
  };
  if (
    !finite(s.minutes) ||
    (s.maxCost !== null && !finite(s.maxCost)) ||
    !finite(s.price)
  )
    throw Error("Enter valid budgets and departure fuel price.");
  const origin = fields.get(s.origin);
  if (!origin) throw Error("Departure missing from snapshot.");
  const universe = candidates(airports, s);
  const unrestricted = { ...s, minutes: Number.MAX_VALUE, maxCost: null };
  const rows = universe
    .map((a) => evaluate(unrestricted, e.profile, origin, a, fields))
    .filter((r) => r.metrics && !r.reasons.length);
  const within = (t: number, b: number) =>
    rows.filter(
      (r) => r.metrics!.total <= t + 1e-8 && r.metrics!.cost <= b + 1e-9,
    );
  const spending = s.maxCost ?? Infinity;
  const selected = within(s.minutes, spending);
  const fractions = [0, 0.25, 0.5, 0.75, 1];
  const recount = (change: Partial<Scenario>) => {
    const alternative = { ...s, ...change };
    return universe.reduce(
      (n, a) =>
        n +
        Number(
          !evaluate(alternative, e.profile, origin, a, fields).reasons.length,
        ),
      0,
    );
  };
  return {
    calm: s.wind ? recount({ wind: 0 }) : selected.length,
    full:
      startingGal !== e.profile.capacity
        ? recount({ fuel: e.profile.capacity })
        : selected.length,
    ids: selected.map((r) => r.a.ident),
    municipalities: new Set(selected.flatMap((r) => municipalityKey(r.a) ?? []))
      .size,
    states: new Set(selected.map((r) => r.a.region)).size,
    max: selected.length
      ? selected.reduce((v, r) => Math.max(v, r.metrics!.modeled), 0)
      : null,
    timeCurve: fractions.map((f) => within(f * c.minutes, spending).length),
    costCurve: fractions.map((f) =>
      missingRate ? null : within(s.minutes, f * c.budget).length,
    ),
    origin: [origin.lat, origin.lon] as [number, number],
    points: contour(s, e.profile, origin, s.minutes),
  };
}
export function compareSets(ids: string[], baseline: string[]) {
  const other = new Set(baseline),
    current = new Set(ids);
  return {
    shared: ids.filter((id) => other.has(id)),
    added: ids.filter((id) => !other.has(id)),
    lost: baseline.filter((id) => !current.has(id)),
  };
}
export function delta(value: number, baseline: number) {
  return {
    absolute: value - baseline,
    percent: baseline ? ((value - baseline) * 100) / baseline : null,
  };
}
export function analyze(c: Comparison, airports: Airport[]): Results {
  const fields = new Map(airports.map((a) => [a.ident, a]));
  return c.entries.map((input, i) => {
    const e =
      c.mode === "Assumptions"
        ? { ...input, profile: c.entries[0]!.profile }
        : input;
    const label = e.profile.model + " · " + (i + 1);
    try {
      return {
        label,
        fuel: normalized(c, e),
        ...(c.mode === "Accessibility"
          ? { access: access(c, e, airports, fields) }
          : { trip: tripMetrics(c, e, fields) }),
      };
    } catch (error) {
      return {
        label,
        error: error instanceof Error ? error.message : "Unavailable",
      };
    }
  });
}
export type Results = {
  label: string;
  fuel?: ReturnType<typeof normalized>;
  error?: string;
  trip?: Metrics;
  access?: ReturnType<typeof access>;
}[];
