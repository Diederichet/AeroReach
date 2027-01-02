import type { Airport } from "../domain/models";
import {
  overridden,
  performanceFields,
  validProfile,
  type Profile,
} from "../domain/profiles";
import { bearingTrue } from "../geo/distance";
import { municipalityKey } from "./discovery";
import {
  budgetReasons,
  candidates,
  defaults,
  evaluate,
  type Row,
  type Scenario,
} from "./reach";
import { skyhawk } from "./studies";

export const variables = {
  wind: "Wind speed (kt)",
  direction: "Wind from (° true)",
  fuel: "Starting fuel (US gal)",
  reserve: "Reserve (US gal)",
  price: "Fuel price (USD/US gal)",
  hourlyUsd: "Dry rental (USD/engine h)",
  cruiseKt: performanceFields.cruiseKt,
  cruiseGph: performanceFields.cruiseGph,
  climbFpm: performanceFields.climbFpm,
  descentFpm: performanceFields.descentFpm,
  ground: "Ground engine time (min)",
  dwell: "Destination dwell (min)",
  multiplier: "Route multiplier",
  minutes: "Travel budget (min)",
  budget: "Spending limit (USD)",
};
export type Variable = keyof typeof variables;
export const keys = Object.keys(variables) as Variable[];
export type Inputs = Record<Variable, number>;
export type Axis = { key: Variable; min: number; max: number; step: number };
export interface Experiment {
  origin: string;
  target: string;
  profile: Profile;
  values: Inputs;
  x: Axis;
  y?: Axis;
}
export const performanceKeys = [
  "cruiseKt",
  "cruiseGph",
  "climbFpm",
  "descentFpm",
] as const;
export function profileInputs(p: Profile) {
  return {
    cruiseKt: p.cruiseKt,
    cruiseGph: p.cruiseGph,
    climbFpm: p.climbFpm,
    descentFpm: p.descentFpm,
  };
}
export function experiment(profile = skyhawk): Experiment {
  return {
    origin: "KGMU",
    target: "KAHN",
    profile,
    values: {
      wind: 0,
      direction: 270,
      fuel: 24,
      reserve: 4,
      price: 6,
      hourlyUsd: 0,
      ground: 10,
      dwell: 0,
      multiplier: 1,
      minutes: 180,
      budget: 300,
      ...profileInputs(profile),
    },
    x: { key: "fuel", min: 12, max: 48, step: 6 },
  };
}
export function settings(e: Experiment, v: Inputs) {
  let p = e.profile;
  for (const key of performanceKeys)
    if (v[key] !== p[key]) p = overridden(p, key, v[key]);
  const s: Scenario = {
    ...defaults,
    origin: e.origin,
    aircraft: p.id,
    wind: v.wind,
    direction: v.direction,
    fuel: v.fuel,
    reserve: v.reserve,
    price: v.price,
    hourlyUsd: v.hourlyUsd,
    costMode: "Dry rental",
    ground: v.ground,
    arrival: 5 + v.dwell,
    multiplier: v.multiplier,
    minutes: v.minutes,
    maxCost: v.budget,
  };
  return { p, s };
}
export function invalid(v: Inputs, p: Profile) {
  const key = keys.find((k) => !Number.isFinite(v[k]) || v[k] < 0);
  if (key)
    return "Enter a finite, nonnegative value for " + variables[key] + ".";
  if (v.direction > 360) return "Wind direction exceeds 360°.";
  if (v.multiplier < 1) return "Route multiplier must be at least one.";
  if (v.fuel > p.capacity) return "Starting fuel exceeds usable capacity.";
  if (v.reserve > v.fuel) return "Reserve exceeds starting fuel.";
  if (performanceKeys.some((k) => v[k] <= 0))
    return "Flight speeds, flows and rates must be positive.";
  if (!validProfile(p)) return "Invalid profile or performance evidence.";
  if (keys.some((k) => v[k] > 1e6))
    return "Input exceeds the analysis limit of 1,000,000.";
}
export function axisValues(a: Axis) {
  if (
    !keys.includes(a.key) ||
    ![a.min, a.max, a.step].every(Number.isFinite) ||
    a.min < 0 ||
    a.max < a.min ||
    a.max > 1e6 ||
    a.step <= 0 ||
    a.min + a.step === a.min
  )
    throw Error(
      "Use a nonnegative ordered range through 1,000,000 and a positive increment.",
    );
  const count = Math.floor((a.max - a.min) / a.step + 1e-10) + 1;
  if (count > 49) throw Error("Use at most 49 values per axis.");
  const values = Array.from({ length: count }, (_, i) =>
    Math.min(a.max, Number((a.min + i * a.step).toPrecision(14))),
  );
  if (new Set(values).size !== count)
    throw Error("Increase the increment to distinguish each sample.");
  return values;
}
export function grid(e: Experiment) {
  if (e.x.key === e.y?.key) throw Error("Choose two different variables.");
  const x = axisValues(e.x),
    y = e.y ? axisValues(e.y) : [];
  if (x.length * Math.max(1, y.length) > 49)
    throw Error("Limit the grid to 49 combinations.");
  return { x, y };
}
export function inventory(airports: Airport[]) {
  return new Map(airports.map((a) => [a.ident, a]));
}
export type Fields = ReturnType<typeof inventory>;
export function population(airports: Airport[], origin: string) {
  return candidates(airports, { ...defaults, origin });
}
export const metrics = {
  count: "Qualifying airports",
  towns: "Municipalities",
  elapsed: "Elapsed time (min)",
  burn: "Fuel consumed (US gal)",
  cost: "Trip cost (USD)",
  margin: "Reserve margin (US gal)",
  distance: "Modeled distance (NM)",
  groundShare: "Ground share (%)",
};
export type Metric = keyof typeof metrics;
export type Sample = Partial<Record<Metric, number>> & {
  status: string;
  error?: string;
};
const errorSample = (error: string): Sample => ({ error, status: error });
export function scan(
  e: Experiment,
  v: Inputs,
  list: Airport[],
  fields: Fields,
  curves = false,
  budgetCache?: Map<Airport, Row>,
) {
  const origin = fields.get(e.origin),
    target = fields.get(e.target);
  if (!origin || !target || origin.ident === target.ident)
    throw Error("Choose distinct airports from the current snapshot.");
  const { s, p } = settings(e, v);
  const ids: string[] = [],
    towns = new Set<string>();
  const directions = [0, 0, 0, 0];
  const limits = { time: 0, cost: 0, reserve: 0, depleted: 0, other: 0 };
  const bins = Array.from({ length: 9 }, (_, i) => ({
    time: (v.minutes * i) / 8,
    cost: (v.budget * i) / 8,
    byTime: 0,
    byCost: 0,
  }));
  const problem = invalid(v, p);
  if (problem)
    return { sample: errorSample(problem), ids, directions, limits, bins: [] };
  const route = evaluate(s, p, origin, target, fields);
  const m = route.metrics;
  const sample: Sample = {
    status: route.reasons.join(" · ") || "Within limits",
    ...(m
      ? {
          elapsed: m.total,
          burn: m.burned,
          cost: m.cost,
          margin: m.remaining - v.reserve,
          distance: m.modeled,
          groundShare: m.total ? 100 * (1 - m.air / m.total) : undefined,
        }
      : {}),
  };
  const scenario = budgetCache
    ? { ...s, minutes: Number.MAX_VALUE, maxCost: null }
    : s;
  for (const a of list) {
    let row = budgetCache?.get(a);
    if (!row) {
      row = evaluate(scenario, p, origin, a, fields);
      budgetCache?.set(a, row);
    }
    const reasons = budgetCache ? [...row.reasons] : row.reasons;
    if (budgetCache && row.metrics) budgetReasons(row.metrics, s, reasons);
    if (reasons.length) {
      for (const reason of reasons) {
        if (reason === "Time budget") limits.time++;
        else if (reason === "Fuel cost" || reason === "Trip cost")
          limits.cost++;
        else if (reason === "Fuel reserve") limits.reserve++;
        else if (reason.includes("insufficient simulated fuel"))
          limits.depleted++;
        else limits.other++;
      }
      continue;
    }
    ids.push(a.ident);
    const town = municipalityKey(a);
    if (town) towns.add(town);
    const bearing = bearingTrue(origin, a);
    if (bearing != null) directions[Math.floor(((bearing + 45) % 360) / 90)]!++;
    if (curves)
      for (const bin of bins) {
        if (row.metrics!.total <= bin.time + 1e-8) bin.byTime++;
        if (row.metrics!.cost <= bin.cost + 1e-9) bin.byCost++;
      }
  }
  sample.count = ids.length;
  sample.towns = towns.size;
  return { sample, ids, directions, limits, bins };
}
export function sweep(e: Experiment, airports: Airport[]) {
  const { x, y } = grid(e);
  const fields = inventory(airports),
    list = population(airports, e.origin);
  if ((x.length * Math.max(y.length, 1) + 5) * list.length > 180000)
    throw Error("Reduce the grid to stay under 180,000 airport evaluations.");
  // Reuse completed and failed estimates only when no flight input varies.
  const axes = [e.x, ...(e.y ? [e.y] : [])];
  const budgetCache = axes.every(
    (a) => a.key === "minutes" || a.key === "budget",
  )
    ? new Map<Airport, Row>()
    : undefined;
  const baseline = scan(e, e.values, list, fields, true, budgetCache);
  const cache = new Map<string, Sample>();
  const key = (v: Inputs) => keys.map((k) => v[k]).join("|");
  cache.set(key(e.values), baseline.sample);
  function run(change: Partial<Inputs>) {
    const v = { ...e.values, ...change },
      id = key(v);
    const cached = cache.get(id);
    if (cached) return cached;
    const result = scan(e, v, list, fields, false, budgetCache).sample;
    cache.set(id, result);
    return result;
  }
  const cells = (y.length ? y : [undefined]).flatMap((b) =>
    x.map((a) => ({
      x: a,
      y: b,
      sample: run({ [e.x.key]: a, ...(e.y ? { [e.y.key]: b } : {}) }),
    })),
  );
  const influence = axes.map((a) => ({
    key: a.key,
    low: run({ [a.key]: a.min }),
    high: run({ [a.key]: a.max }),
  }));
  return {
    x,
    y,
    cells,
    influence,
    baseline: baseline.sample,
    bins: baseline.bins,
    directions: baseline.directions,
    limits: baseline.limits,
    total: list.length,
  };
}
export type Sweep = ReturnType<typeof sweep>;
