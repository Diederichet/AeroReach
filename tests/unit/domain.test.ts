import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  aircraft,
  chooseDeparture,
  searchAirports,
  type Snapshot,
} from "../../src/domain/models";
import { distanceNm } from "../../src/geo/distance";
import { estimate } from "../../src/simulation/estimate";
const data: Snapshot = JSON.parse(
  readFileSync("public/data/airports.json", "utf8"),
);
describe("bundled catalog", () => {
  it("is internally consistent", () => {
    const rows = data.airports;
    expect(rows.length).toBeGreaterThan(0);
    expect(data.meta.count).toBe(rows.length);
    expect(new Set(rows.map((a) => a.id)).size).toBe(rows.length);
    expect(new Set(rows.map((a) => a.ident)).size).toBe(rows.length);
    expect(
      rows.every(
        (a) =>
          Number.isInteger(a.id) &&
          a.name &&
          a.ident &&
          Number.isFinite(a.lat) &&
          Math.abs(a.lat) <= 90 &&
          Math.abs(a.lon) <= 180 &&
          a.runwayCount >= 0 &&
          [true, false, null].includes(a.lighted),
      ),
    ).toBe(true);
    for (const [region, n] of Object.entries(data.meta.byRegion))
      expect(rows.filter((a) => a.region === region)).toHaveLength(n);
  });
  it.each(["KLQK", "KGMU", "KGYH", "KAND", "KCEU", "KSPA"])(
    "includes regional departure %s",
    (ident) =>
      expect(
        searchAirports(data.airports, ident).some((a) => a.ident === ident),
      ).toBe(true),
  );
  it.each(["gmu", "greenville downtown", "greenville south carolina", "US-SC"])(
    "searches %s",
    (q) =>
      expect(
        searchAirports(data.airports, q).some((a) => a.ident === "KGMU"),
      ).toBe(true),
  );
  it("restores valid preferences and falls back when scope changes", () => {
    expect(chooseDeparture(data.airports, "KGYH")?.ident).toBe("KGYH");
    expect(chooseDeparture(data.airports, "missing")?.ident).toBe("KLQK");
    expect(chooseDeparture(data.airports.slice(0, 1), null)).toBe(
      data.airports[0],
    );
  });
});
describe("distance and cruise arithmetic", () => {
  it("handles identity, symmetry, poles and the antimeridian", () => {
    const a = { lat: 0, lon: 179.5 },
      b = { lat: 0, lon: -179.5 };
    expect(distanceNm(a, a)).toBe(0);
    expect(distanceNm(a, b)).toBeCloseTo(60.04, 1);
    expect(distanceNm(b, a)).toBe(distanceNm(a, b));
    expect(distanceNm({ lat: 90, lon: 0 }, { lat: -90, lon: 0 })).toBeCloseTo(
      10807,
      0,
    );
  });
  it("keeps units and zero-distance calculations exact", () => {
    expect(estimate(250, aircraft[1]!, 6)).toEqual({
      hours: 2,
      gallons: 18,
      cost: 108,
    });
    expect(estimate(0, aircraft[0]!, 0)).toEqual({
      hours: 0,
      gallons: 0,
      cost: 0,
    });
  });
  it.each([-1, NaN, Infinity])("rejects invalid fuel price %s", (price) =>
    expect(() => estimate(25, aircraft[0]!, price)).toThrow(RangeError),
  );
});
