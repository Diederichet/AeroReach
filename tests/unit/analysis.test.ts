import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { type Snapshot } from "../../src/domain/models";
import { profiles, overridden } from "../../src/domain/profiles";
import { defaultEconomics } from "../../src/domain/trip";
import { bearingTrue } from "../../src/geo/distance";
import { simulate } from "../../src/simulation/trip";
import { expenses } from "../../src/simulation/expenses";
import { explorerTrip, projected, defaults } from "../../src/simulation/reach";
import {
  axisValues,
  experiment,
  grid,
  inventory,
  keys,
  settings,
  sweep,
} from "../../src/simulation/sensitivity";
import { thresholds, distanceThreshold } from "../../src/simulation/thresholds";
import { preset, investigations } from "../../src/simulation/investigations";
import { compareSaved } from "../../src/simulation/savedComparison";
const data: Snapshot = JSON.parse(
  readFileSync("public/data/airports.json", "utf8"),
);
const airports = data.airports.filter((a) =>
  ["KGMU", "KAHN", "KAVL", "KCAE"].includes(a.ident),
);
const fields = inventory(airports);
const reference = { profile: profiles[2]!, rate: 0, save: 10 };
it("bounds independent axes before allocating flight calculations", () => {
  const e = experiment();
  expect(axisValues({ ...e.x, min: 0, max: 0.3, step: 0.1 })).toEqual([
    0, 0.1, 0.2, 0.3,
  ]);
  for (const step of [0, -1, NaN, Infinity, 1e-12])
    expect(() => axisValues({ ...e.x, step })).toThrow();
  expect(() => grid({ ...e, y: e.x })).toThrow(/different/);
  expect(() =>
    grid({ ...e, y: { key: "wind", min: 0, max: 7, step: 1 } }),
  ).toThrow(/49/);
});
it("holds fixed inputs across all variables and reconciles every route with production", () => {
  for (const key of keys) {
    const e = experiment();
    e.values.wind = 12;
    e.x = { key, min: e.values[key], max: e.values[key] + 1, step: 1 };
    const { baseline, cells } = sweep(e, airports);
    expect(cells[0]?.sample).toEqual(baseline);
    const v = { ...e.values, [key]: e.values[key] + 1 };
    const { s, p } = settings(e, v);
    const t = explorerTrip(s, e.target),
      r = simulate(t, p, fields),
      cost = expenses(t, r);
    expect(cells[1]?.sample).toMatchObject({
      elapsed: r.elapsedMin,
      burn: r.burnedGal,
      margin: r.reserveMarginGal,
      distance: r.legs[0]!.modeledNm,
      cost: cost.totalUsd,
    });
  }
});
it("keeps incompatible cells separate from valid zero counts", () => {
  const e = experiment();
  e.x = { key: "fuel", min: 20, max: 60, step: 40 };
  e.y = { key: "budget", min: 0, max: 200, step: 200 };
  const result = sweep(e, airports);
  expect(result.cells[0]?.sample.count).toBe(0);
  expect(result.cells[1]?.sample.error).toMatch(/capacity/);
  expect(result.cells[1]?.sample.count).toBeUndefined();
  expect(result.cells[2]?.sample.count).toBeGreaterThan(0);
  expect(result.bins.at(-1)?.byTime).toEqual(result.baseline.count);
  expect(result.bins.at(-1)?.byCost).toEqual(result.baseline.count);
  expect(result.influence[0]?.high.error).toMatch(/capacity/);
});
it("checks time, price endpoints, cost and reserve thresholds by replay", () => {
  const e = experiment(),
    t = thresholds(e, fields, reference);
  const { s, p } = settings(e, e.values);
  const flight = explorerTrip(s, e.target);
  const r = simulate(flight, p, fields),
    b = simulate(flight, reference.profile, fields);
  expect(t.minimum).toBe(r.elapsedMin);
  expect(t.dwell).toBeCloseTo(s.minutes - r.elapsedMin);
  expect(t.required).toBeCloseTo(r.burnedGal + s.reserve);
  expect(t.parity).toBe(0);
  expect(t.incremental).toBeCloseTo(
    ((b.burnCost - r.burnCost) * 60) / (r.elapsedMin - b.elapsedMin),
  );
  const origin = fields.get(e.origin)!;
  const point = projected(
    origin,
    bearingTrue(origin, fields.get(e.target)!)!,
    t.distance as number,
  );
  const route = explorerTrip(s, point.ident),
    coords = new Map([
      [origin.ident, origin],
      [point.ident, point],
    ]);
  expect(
    simulate(route, p, coords).elapsedMin -
      simulate(route, reference.profile, coords).elapsedMin,
  ).toBeCloseTo(10, 6);
  expect(distanceThreshold(e, fields, reference.profile, 600)).toMatch(
    /No crossing/,
  );
  expect(thresholds(e, fields, { ...reference, profile: p }).parity).toMatch(
    /throughout/,
  );
  e.values.hourlyUsd = 10;
  const parity = thresholds(e, fields, reference).parity;
  expect(typeof parity).toBe("number");
  const priced = explorerTrip(
    { ...s, price: parity as number, hourlyUsd: 10 },
    e.target,
  );
  expect(expenses(priced, simulate(priced, p, fields)).totalUsd).toBeCloseTo(
    simulate(priced, reference.profile, fields).burnCost,
    7,
  );
  e.values.budget = 0;
  expect(thresholds(e, fields, reference).minimum).toMatch(/Spending/);
});
it("finds an early time crossing even if the advantage later shrinks", () => {
  const e = experiment();
  e.values.fuel = 45;
  // The alternative reaches cruise first. Its cruise is slower than
  // the baseline transitions, then faster than the baseline cruise.
  e.profile = overridden(
    overridden(e.profile, "climbKt", 130),
    "descentKt",
    130,
  );
  const other = overridden(
    overridden(
      overridden(
        overridden(reference.profile, "climbKt", 200),
        "descentKt",
        200,
      ),
      "cruiseKt",
      115,
    ),
    "heightFt",
    1200,
  );
  const crossing = distanceThreshold(e, fields, other, 2);
  expect(typeof crossing).toBe("number");
  expect(crossing as number).toBeCloseTo(2 / (60 / 130 - 60 / 200), 5);
  const origin = fields.get(e.origin)!;
  const point = projected(origin, 90, 26);
  const t = explorerTrip({ ...defaults, fuel: 45 }, point.ident);
  const coords = new Map([
    [origin.ident, origin],
    [point.ident, point],
  ]);
  expect(
    simulate(t, e.profile, coords).elapsedMin -
      simulate(t, other, coords).elapsedMin,
  ).toBeLessThan(2);
});
it("replays the saved billing basis, captures activities and retains both inputs", () => {
  const p = experiment().profile,
    trip = explorerTrip(defaults, "KAHN");
  const a = { name: "A", profile: p, trip },
    b = structuredClone(a);
  b.trip.economics = {
    ...defaultEconomics,
    mode: "Dry rental",
    basis: "Specified hours",
    hours: 2,
    hourlyUsd: 100,
  };
  b.trip.stops[0]!.minutes.visit = 20;
  const report = compareSaved(a, b, fields);
  expect(report.differences?.extra).toBeCloseTo(200);
  expect(report.differences?.saved).toBeCloseTo(-20);
  expect(report.changes.some((r) => r.label.includes("Meals"))).toBe(true);
  expect(report.inputs).toEqual([a, b]);
  b.trip.departure = "missing";
  expect(compareSaved(a, b, fields).right.error).toMatch(/unavailable/);
});
it("reproduces six studies and the original regional baseline", () => {
  const studies = investigations(data.airports);
  expect(studies).toHaveLength(6);
  expect(studies[0]?.rows[1]?.[1]).toBe(1349);
  expect(studies[5]?.rows).toEqual([
    ["KGMU", 1349],
    ["KAHN", 1345],
    ["Shared", 1133],
    ["KGMU only", 216],
    ["KAHN only", 212],
  ]);
  const result = sweep(preset("constraints"), data.airports);
  expect(result.baseline.count).toBe(973);
  expect(result.cells[12]?.sample).toEqual(result.baseline);
  expect([17, 13, 18].map((i) => result.cells[i]?.sample.count)).toEqual([
    973, 1010, 1349,
  ]);
  expect(studies[0]?.rows.map((r) => r[1])).toEqual([1032, 1349, 1655]);
  expect(studies[1]?.rows.map((r) => r[1].toFixed(1))).toEqual([
    "27.1",
    "52.7",
    "65.0",
  ]);
  expect(studies[2]?.rows.map((r) => r[1])).toEqual([
    254, 247, 410, 485, 280, 254, 405, 272,
  ]);
  expect(studies[4]?.rows.map((r) => r[1])).toEqual([
    222,
    564,
    962,
    1349,
    1738,
    ...Array(6).fill(1851),
  ]);
}, 20000);

it("reconciles all 25 time and cost cells against independent flights and distinct municipality pairs", () => {
  const e = preset("constraints");
  const fields = inventory(data.airports);
  const origin = fields.get(e.origin)!;
  const result = sweep(e, data.airports);
  const inventoryRows = data.airports.filter(
    (a) => a.ident !== e.origin && a.type.endsWith("_airport"),
  );
  const { p, s } = settings(e, e.values);
  const records = inventoryRows.flatMap((a) => {
    const t = explorerTrip(s, a.ident);
    try {
      const r = simulate(t, p, fields);
      if (r.remainingGal < e.values.reserve) return [];
      return [
        {
          minutes: r.elapsedMin,
          cost: expenses(t, r).totalUsd,
          town: a.municipality?.trim()
            ? JSON.stringify([a.region, a.municipality.trim().toUpperCase()])
            : null,
        },
      ];
    } catch {
      return [];
    }
  });
  expect(origin.ident).toBe("KGMU");
  for (const cell of result.cells) {
    const hits = records.filter(
      (r) => r.minutes <= cell.x && r.cost <= cell.y!,
    );
    expect(cell.sample.count).toEqual(hits.length);
    expect(cell.sample.towns).toEqual(
      new Set(hits.map((r) => r.town).filter(Boolean)).size,
    );
  }
  expect(result.baseline.towns).toBe(649);
  expect(result.cells[18]?.sample.towns).toBe(914);
  expect(
    result.cells[18]!.sample.count! - result.cells[13]!.sample.count!,
  ).toBe(339);
});

it("does not reuse a budget result across different flight assumptions", () => {
  const e = preset("constraints");
  e.x = { key: "fuel", min: 6, max: 26, step: 10 };
  e.y = { key: "minutes", min: 0, max: 180, step: 90 };
  const { cells } = sweep(e, airports);
  for (const cell of cells) {
    const other = experiment();
    other.values = { ...e.values, fuel: cell.x, minutes: cell.y! };
    expect(cell.sample).toEqual(sweep(other, airports).baseline);
  }
});
