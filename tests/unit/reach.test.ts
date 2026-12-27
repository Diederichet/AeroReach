import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { type Snapshot } from "../../src/domain/models";
import { profiles } from "../../src/domain/profiles";
import { distanceNm } from "../../src/geo/distance";
import { simulate } from "../../src/simulation/trip";
import {
  defaults,
  projected,
  evaluate,
  candidates,
  contour,
  orderRows,
  withinTime,
  explorerTrip,
  validSettings,
} from "../../src/simulation/reach";
const data: Snapshot = JSON.parse(
  readFileSync("public/data/airports.json", "utf8"),
);
const origin = {
  ...data.airports[0]!,
  ident: "A",
  lat: 0,
  lon: 0,
  type: "small_airport",
};
const east = {
  ...origin,
  ...projected(origin, 90, 60),
  id: 2,
  ident: "B",
  surfaces: ["ASP"],
  longestFt: 2000,
};
const west = {
  ...east,
  ...projected(origin, 270, 60),
  id: 3,
  ident: "C",
  type: "heliport",
  longestFt: null,
};
const fields = new Map([origin, east, west].map((a) => [a.ident, a]));
const p = { ...profiles[1]!, heightFt: 0, cruiseKt: 120, cruiseGph: 10 };
const base = { ...defaults, origin: "A", fuel: 20, ground: 0, arrival: 0 };
describe("destination scenarios", () => {
  it("gives opposite one-way times and recalculates the return wind", () => {
    const s = { ...base, wind: 20, direction: 90 };
    const outbound = evaluate(s, p, origin, east, fields);
    expect(outbound.metrics!.air).toBeCloseTo(36);
    expect(evaluate(s, p, origin, west, fields).metrics!.air).toBeCloseTo(
      (60 * 60) / 140,
    );
    const round = evaluate({ ...s, round: true }, p, origin, east, fields);
    expect(round.metrics!.air).toBeCloseTo(36 + 3600 / 140);
    expect(round.metrics!.burned).toBeCloseTo((0.6 + 60 / 140) * 10);
    expect(round.metrics!.total).toBeCloseTo(round.metrics!.air + 30);
  });
  it("includes exact time, cost and reserve boundaries and retains independent reasons", () => {
    const s = { ...base, fuel: 9, reserve: 4, minutes: 30, maxCost: 30 };
    expect(evaluate(s, p, origin, east, fields).reasons).toEqual([]);
    const r = evaluate(
      { ...s, minutes: 29, reserve: 4.01, maxCost: 29.99 },
      p,
      origin,
      east,
      fields,
    );
    expect(r.reasons.sort()).toEqual([
      "Fuel cost",
      "Fuel reserve",
      "Time budget",
    ]);
    expect(
      evaluate({ ...s, fuel: 4 }, p, origin, east, fields).reasons.join(),
    ).toMatch(/insufficient simulated fuel/);
  });
  it("uses the transferred itinerary for all three clocks and carries fuel on return", () => {
    const s = { ...base, round: true, ground: 10, arrival: 5, dwell: 20 };
    const trip = explorerTrip(s, "B"),
      r = simulate(trip, p, fields);
    expect(r.purchasedGal).toBe(0);
    expect(r.engineMin).toBeCloseTo(80);
    expect(r.elapsedMin).toBeCloseTo(105);
    for (const [basis, min] of [
      ["elapsedMin", 105],
      ["engineMin", 80],
      ["airMin", 60],
    ] as const) {
      const row = evaluate(
        { ...s, basis, minutes: min },
        p,
        origin,
        east,
        fields,
      );
      expect(row.reasons).toEqual([]);
      expect(row.metrics!.remaining).toBeCloseTo(r.remainingGal);
      expect(withinTime(row, { ...s, basis }, min - 1)).toBe(false);
      expect(withinTime(row, { ...s, basis }, min + 1)).toBe(true);
    }
  });
  it("limits the universe to supplied records and treats unknown runway data explicitly", () => {
    expect(candidates([origin, east, west], base)).toEqual([east]);
    expect(candidates([origin, west], { ...base, type: "heliport" })).toEqual([
      west,
    ]);
    const s = { ...base, minFt: 2001, surface: "TURF" };
    expect(evaluate(s, p, origin, east, fields).reasons).toEqual([
      "Runway length",
      "Runway surface",
    ]);
    expect(evaluate(s, p, origin, west, fields).reasons).toContain(
      "Runway length unknown",
    );
    expect(candidates([origin], base)).toEqual([]);
  });
  it("orders before pagination with deterministic ties", () => {
    const rows = [west, east].map((a) => evaluate(base, p, origin, a, fields));
    expect(orderRows(rows, "nearest")[0]?.a.id).toBe(east.id);
    rows[0]!.metrics!.cost = 1;
    expect(orderRows(rows, "cost")[0]?.a.id).toBe(west.id);
  });
  it("computes asymmetric contours independent of the inventory", () => {
    const s = { ...base, wind: 20, direction: 90, fuel: 50, reserve: 0 };
    const band = contour(s, p, origin, 60);
    const nm = (i: number) =>
      distanceNm(origin, { lat: band[i]![0], lon: band[i]![1] });
    expect(nm(9)).toBeCloseTo(100, 1);
    expect(nm(27)).toBeCloseTo(140, 1);
    expect(validSettings({ ...s, direction: 365 })).toBe(false);
  });
});
