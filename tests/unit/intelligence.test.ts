import { expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import type { Snapshot } from "../../src/domain/models";
import {
  comparison,
  analyze,
  normalized,
  differences,
  delta,
  compareSets,
  efficient,
  access,
} from "../../src/simulation/intelligence";
import { newTrip, defaultEconomics } from "../../src/domain/trip";
import { simulate } from "../../src/simulation/trip";
import { expenses } from "../../src/simulation/expenses";
import {
  evaluate,
  defaults,
  candidates,
  contour,
} from "../../src/simulation/reach";
import { experiment, sweep } from "../../src/simulation/sensitivity";
import { parseComparison, saveComparison } from "../../src/storage/comparisons";
const data: Snapshot = JSON.parse(
  readFileSync("public/data/airports.json", "utf8"),
);
const airports = data.airports.filter((a) =>
  ["KGMU", "KAVL", "KAHN", "KATL"].includes(a.ident),
);
const fields = new Map(airports.map((a) => [a.ident, a]));
const setup = () =>
  comparison(newTrip("KGMU", "KAHN", "2025-01-01T12:00"), data.meta);
it("normalizes fuel without clipping and converts reserve endurance per aircraft", () => {
  const c = setup();
  const [a, b] = c.entries;
  expect(normalized(c, a!).startingGal).toBe(normalized(c, b!).startingGal);
  c.policy = "Equal percentage";
  c.percent = 75;
  c.reservePolicy = "Cruise minutes";
  c.reserve = 30;
  for (const e of c.entries)
    expect(normalized(c, e)).toEqual({
      startingGal: e.profile.capacity * 0.75,
      reserveGal: e.profile.cruiseGph / 2,
    });
  c.policy = "Full tanks";
  expect(normalized(c, a!).startingGal).toBe(a!.profile.capacity);
  c.policy = "Individual";
  b!.fuel = 53;
  expect(analyze(c, airports)[1]?.error).toMatch(/capacity/);
  c.policy = "Equal quantity";
  for (const quantity of [Infinity, NaN, -1, 90])
    expect(() => normalized({ ...c, quantity }, a!)).toThrow();
});
it("reconciles every trip matrix value with the trip and expense ledgers", () => {
  const c = setup();
  c.travelers = 2;
  c.trip.stops[0]!.purchase = "quantity";
  c.trip.stops[0]!.gallons = 2;
  for (const e of c.entries) {
    e.costMode = "Dry rental";
    e.rate = 85;
  }
  const rows = analyze(c, airports);
  for (const [i, e] of c.entries.entries()) {
    const t = {
      ...c.trip,
      ...normalized(c, e),
      economics: {
        ...defaultEconomics,
        mode: e.costMode,
        hourlyUsd: 85,
        travelers: 2,
      },
    };
    const r = simulate(t, e.profile, fields),
      x = expenses(t, r);
    expect(rows[i]?.trip).toEqual({
      direct: r.legs[0]!.directNm,
      modeled: r.legs[0]!.modeledNm,
      air: r.airMin,
      engine: r.engineMin,
      time: r.elapsedMin,
      burn: r.burnedGal,
      remaining: r.remainingGal,
      margin: r.reserveMarginGal,
      value: r.burnCost,
      expenditure: r.expenditure,
      cost: x.totalUsd,
      perNm: x.perNm,
      perTraveler: x.perTraveler,
      eligible: true,
      warnings: r.warnings,
    });
  }
  const [a, b] = rows.map((r) => r.trip!);
  const d = differences(b!, a!);
  expect(d.saved).toBe(a!.time - b!.time);
  expect(d.extra).toBe(b!.cost! - a!.cost!);
  expect(d.incremental).toBeCloseTo((d.extra! * 60) / d.saved!);
  expect(differences(a!, b!).incremental).toBeNull();
});
it("handles missing rates, reserve breaches, zero denominators and Pareto ties", () => {
  const c = setup(),
    e = c.entries[0]!;
  e.costMode = "Dry rental";
  e.rate = null;
  const missing = analyze(c, airports)[0]!.trip!;
  expect(missing.cost).toBeNull();
  const a = { ...missing, time: 20, cost: 100 },
    b = { ...a, cost: 101 },
    fast = { ...a, time: 10, cost: 105 };
  expect(
    [a, b, fast, missing, { ...a, eligible: false }].map((r) =>
      efficient(r, [a, b, fast, missing]),
    ),
  ).toEqual([true, false, true, false, false]);
  expect(efficient(a, [{ ...a }])).toBe(true);
  expect(differences(b, a).incremental).toBeNull();
  expect(delta(2, 0)).toEqual({ absolute: 2, percent: null });
  expect(delta(3, 4).percent).toBe(-25);
  c.reserve = c.quantity;
  expect(analyze(c, airports)[0]?.trip?.eligible).toBe(false);
  c.trip.stops[0]!.ident = c.trip.departure;
  e.costMode = "Fuel only";
  expect(analyze(c, airports)[0]?.trip?.perNm).toBeNull();
});
it("reproduces reach eligibility, counts, contours and budget curves with wet billing", () => {
  const c = setup();
  const e = c.entries[0]!;
  e.rate = 120;
  e.costMode = "Wet rental";
  c.minutes = 95;
  c.budget = 150;
  const s = {
    ...defaults,
    origin: c.trip.departure,
    minutes: c.minutes,
    maxCost: c.budget,
    hourlyUsd: 120,
    costMode: e.costMode,
    fuel: c.quantity,
    reserve: c.reserve,
  };
  const origin = fields.get(s.origin)!;
  const run = (minutes: number, maxCost: number) =>
    candidates(airports, s)
      .map((a) =>
        evaluate({ ...s, minutes, maxCost }, e.profile, origin, a, fields),
      )
      .filter((row) => !row.reasons.length);
  const selected = run(c.minutes, c.budget),
    r = access(c, e, airports, fields);
  expect(r.ids).toEqual(selected.map((row) => row.a.ident));
  expect(r.states).toBe(new Set(selected.map((row) => row.a.region)).size);
  expect(r.municipalities).toBe(
    new Set(selected.map((row) => row.a.region + row.a.municipality)).size,
  );
  expect(r.max).toBe(Math.max(...selected.map((row) => row.metrics!.modeled)));
  expect(r.points).toEqual(contour(s, e.profile, origin, s.minutes));
  for (const [i, f] of [0, 0.25, 0.5, 0.75, 1].entries()) {
    expect(r.timeCurve[i]).toBe(run(f * c.minutes, c.budget).length);
    expect(r.costCurve[i]).toBe(run(c.minutes, f * c.budget).length);
  }
  expect(compareSets(["B", "C"], ["A", "B"])).toEqual({
    shared: ["B"],
    added: ["C"],
    lost: ["A"],
  });
});
it("reopens full snapshots and holds aircraft fixed in assumption comparisons", () => {
  const c = setup();
  c.mode = "Assumptions";
  const first = analyze(c, airports);
  expect(first[0]?.trip).toEqual(first[1]?.trip);
  c.entries[1]!.wind = 20;
  expect(analyze(c, airports)[1]?.trip?.time).not.toBe(first[0]?.trip?.time);
  expect(parseComparison(JSON.stringify(c), data.meta)).toEqual(c);
  expect(() =>
    parseComparison(JSON.stringify({ ...c, engine: "future" }), data.meta),
  ).toThrow();
});

it("keeps a single budget independent of the unused limit and isolates sensitivity assumptions", () => {
  const c = setup(),
    e = c.entries[0]!;
  c.mode = "Accessibility";
  c.limit = "Spending only";
  c.minutes = 0;
  c.budget = 500;
  c.trip.windKt = 20;
  const funded = access(c, e, airports, fields);
  expect(funded.ids.length).toBeGreaterThan(0);
  const calm = { ...c, trip: { ...c.trip, windKt: 0 } };
  expect(funded.calm).toBe(access(calm, e, airports, fields).ids.length);
  expect(funded.full).toBe(
    access({ ...c, policy: "Full tanks" }, e, airports, fields).ids.length,
  );
  c.limit = "Time only";
  c.budget = 0;
  c.minutes = 180;
  e.costMode = "Dry rental";
  e.rate = null;
  const timed = access(c, e, airports, fields);
  expect(timed.ids.length).toBeGreaterThan(0);
  expect(timed.costCurve.every((n) => n === null)).toBe(true);
  c.limit = "Both budgets";
  expect(analyze(c, airports)[0]?.error).toMatch(/hourly rate/);
});

it("rejects incomplete serialized trip inputs and preserves explicit zero prices", () => {
  const c = setup();
  c.trip.prices.KGMU = 0;
  expect(parseComparison(JSON.stringify(c), data.meta)).toEqual(c);
  for (const patch of [
    { stops: [] },
    { prices: [] },
    { windFrom: 361 },
    { multiplier: 0.5 },
    { preflight: -1 },
    { prices: { KGMU: -1 } },
    { startUtc: "2026-02-30T12:00" },
  ]) {
    expect(() =>
      parseComparison(
        JSON.stringify({ ...c, trip: { ...c.trip, ...patch } }),
        data.meta,
      ),
    ).toThrow(/settings/);
  }
  expect(() =>
    parseComparison(
      JSON.stringify({ ...c, entries: [null, c.entries[1]] }),
      data.meta,
    ),
  ).toThrow(/settings/);
});

it("keeps an incompatible saved comparison intact on same-name saves", () => {
  const original = JSON.stringify({ ...setup(), engine: "future" });
  const setItem = vi.fn();
  vi.stubGlobal("localStorage", { getItem: () => original, setItem });
  try {
    expect(() => saveComparison("Work", setup())).toThrow(/different name/);
    expect(setItem).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("groups case variants only within one region across both comparison modes", () => {
  const c = setup();
  const sample = airports.map((a, i) => ({
    ...a,
    region: i === 3 ? "US-GA" : "US-SC",
    municipality: i % 2 ? "LaGrange" : " lagrange ",
  }));
  const dest = sample.filter((a) => a.ident !== "KGMU");
  dest[0]!.region = dest[1]!.region = "US-GA";
  dest[0]!.municipality = "LaGrange";
  dest[1]!.municipality = " lagrange ";
  dest[2]!.region = "US-SC";
  c.mode = "Accessibility";
  c.quantity = 40;
  const r = analyze(c, sample)[0]!.access!;
  expect(r.ids).toHaveLength(3);
  expect(r.municipalities).toBe(2);
  const e = experiment();
  e.values.fuel = 40;
  expect(sweep(e, sample).baseline.towns).toBe(2);
});
