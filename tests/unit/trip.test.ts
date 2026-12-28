import { describe, it, expect } from "vitest";
import { profiles, validProfile } from "../../src/domain/profiles";
import { newTrip, newStop } from "../../src/domain/trip";
import { simulate, groundSpeed } from "../../src/simulation/trip";
import { tripCsv, tripJson } from "../../src/integrations/tripExport";
import { distanceNm, bearingTrue, statuteMiles } from "../../src/geo/distance";
// On the equator this longitude subtends exactly 60 NM on the model sphere.
const degree = (((60 * 1852) / 6371008.8) * 180) / Math.PI;
const a = { ident: "A", lat: 0, lon: 0 },
  b = { ident: "B", lat: 0, lon: degree },
  fields = new Map([
    ["A", a],
    ["B", b],
  ]);
const profile = {
  ...profiles[1]!,
  heightFt: 0,
  cruiseKt: 120,
  cruiseGph: 10,
  groundGph: 3,
  capacity: 30,
};
function scenario() {
  const t = newTrip("A", "B", "2026-11-01T05:45");
  t.startup = 0;
  t.preflight = 0;
  t.final = 0;
  const s = t.stops[0]!;
  s.minutes.landing = 0;
  s.minutes.shutdown = 0;
  s.minutes.startup = 0;
  return t;
}
describe("trip arithmetic", () => {
  it("uses spherical nautical miles, initial true bearing and statute miles", () => {
    expect(distanceNm(a, b)).toBeCloseTo(60, 10);
    expect(bearingTrue(a, b)).toBe(90);
    expect(bearingTrue(b, a)).toBe(270);
    expect(statuteMiles(1)).toBeCloseTo(1.150779, 6);
  });
  it("has seven distinct versioned profiles", () => {
    expect(new Set(profiles.map((p) => p.id)).size).toBe(7);
    expect(profiles.every(validProfile)).toBe(true);
  });
  it("resolves wind from true north, including crosswind infeasibility", () => {
    expect(groundSpeed(100, 20, 90, 90)).toBe(80);
    expect(groundSpeed(100, 20, 270, 90)).toBe(120);
    expect(groundSpeed(100, 60, 0, 90)).toBeCloseTo(80);
    expect(groundSpeed(100, 101, 0, 90)).toBeNull();
    expect(groundSpeed(100, 101, 90, 90)).toBeNull();
    const t = scenario();
    t.windKt = 125;
    expect(() => simulate(t, profile, fields)).toThrow(/wind/);
  });
  it("models a half-hour crossing through a DST change in UTC", () => {
    const r = simulate(scenario(), profile, fields);
    expect(r.elapsedMin).toBeCloseTo(30);
    expect(r.burnedGal).toBeCloseTo(5);
    expect(r.burnCost).toBeCloseTo(30);
    expect(r.remainingGal).toBeCloseTo(15);
    expect(new Date(r.endMs).toISOString()).toBe("2026-11-01T06:15:00.000Z");
    expect(r.expenditure).toBe(0);
  });
  it("books purchases without erasing arrival reserve warnings", () => {
    const t = scenario();
    t.roundTrip = true;
    t.returnStop = { ...structuredClone(t.stops[0]!), ident: "A" };
    t.startingGal = 9;
    t.reserveGal = 5;
    t.prices.B = 8;
    const stop = t.stops[0]!;
    stop.purchase = "quantity";
    stop.gallons = 6;
    stop.minutes.visit = 40;
    const r = simulate(t, profile, fields);
    expect(r.warnings.join(" ")).toMatch(/Leg 1.*reserve/);
    expect(r.legs[0]!.arrivalGal).toBeCloseTo(4);
    expect(r.legs[1]!.startGal).toBeCloseTo(10);
    expect(r.remainingGal).toBeCloseTo(5);
    expect(r.burnedGal).toBeCloseTo(10);
    expect(r.burnCost).toBeCloseTo(30 + (5 * (4 * 6 + 6 * 8)) / 10);
    expect(r.expenditure).toBe(48);
    expect(r.elapsedMin).toBeCloseTo(100);
  });
  it("distinguishes equality, over-capacity purchases and depletion", () => {
    const t = scenario();
    t.startingGal = 9;
    t.stops[0]!.purchase = "full";
    expect(simulate(t, profile, fields).warnings).toEqual([]);
    expect(simulate(t, profile, fields).remainingGal).toBeCloseTo(30);
    t.stops[0]!.purchase = "quantity";
    t.stops[0]!.gallons = 40;
    expect(simulate(t, profile, fields).warnings.join(" ")).toMatch(
      /tank space/,
    );
    t.startingGal = 4;
    expect(() => simulate(t, profile, fields)).toThrow(/insufficient/);
  });
  it("scales short phases without double-counting; zero distance needs no wind correction", () => {
    const t = scenario(),
      p = { ...profile, heightFt: 15000, climbKt: 90, descentKt: 110 };
    const r = simulate(t, p, fields);
    expect(r.airMin).toBeCloseTo(36);
    expect(r.events.reduce((s, e) => s + e.distanceNm, 0)).toBeCloseTo(60);
    expect(r.warnings[0]).toMatch(/short/);
    t.stops = [newStop("A")];
    t.windKt = 999;
    expect(simulate(t, p, fields).airMin).toBe(0);
    expect(simulate(t, p, fields).legs[0]!.bearing).toBeNull();
  });
  it("separates preparation, taxi, air and final processing; applies multiplier", () => {
    const t = scenario();
    t.multiplier = 1.5;
    t.preflight = 12;
    t.final = 5;
    t.startup = 6;
    t.stops[0]!.minutes.landing = 4;
    const r = simulate(t, profile, fields);
    expect(r.airMin).toBeCloseTo(45);
    expect(r.engineMin).toBeCloseTo(55);
    expect(r.elapsedMin).toBeCloseTo(72);
    expect(r.burnedGal).toBeCloseTo(8);
  });
  it("rejects missing airport, missing price, invalid date, invalid durations and speeds", () => {
    const t = scenario();
    expect(() => simulate(t, profile, new Map())).toThrow(/unavailable/);
    expect(() => simulate({ ...t, prices: {} }, profile, fields)).toThrow(
      /price/,
    );
    expect(() =>
      simulate({ ...t, startUtc: "2025-02-30T12:00" }, profile, fields),
    ).toThrow(/date/);
    expect(() => simulate(t, { ...profile, cruiseKt: 0 }, fields)).toThrow(
      /aircraft/,
    );
    t.stops[0]!.minutes.visit = NaN;
    expect(() => simulate(t, profile, fields)).toThrow(/finite/);
  });
  it("subtracts both transitions before pricing cruise", () => {
    // Six minutes each at 80 and 100 kt: 8 + 10 NM, leaving 42 NM / 120 kt.
    const p = {
      ...profile,
      heightFt: 3000,
      climbKt: 80,
      climbGph: 12,
      descentKt: 100,
      descentGph: 6,
    };
    const r = simulate(scenario(), p, fields),
      air = r.events.filter((e) => e.kind === "air");
    expect(air.map((e) => e.label)).toEqual(["Climb", "Cruise", "Descent"]);
    for (const [i, expected] of [8, 42, 10].entries())
      expect(air[i]!.distanceNm).toBeCloseTo(expected);
    expect(r.airMin).toBeCloseTo(33);
    expect(r.burnedGal).toBeCloseTo(1.2 + 3.5 + 0.6);
  });
  it("does not buy fuel to cover landing taxi and does not burn engine-off time", () => {
    const t = scenario();
    t.startingGal = 5.2;
    t.stops[0]!.purchase = "full";
    t.stops[0]!.minutes.landing = 6;
    expect(() => simulate(t, profile, fields)).toThrow(
      /Landing and taxi.*insufficient/,
    );
    t.startingGal = 10;
    t.stops[0]!.minutes.refuel = 12;
    t.stops[0]!.minutes.visit = 60;
    const r = simulate(t, profile, fields);
    expect(r.groundMin).toBe(6);
    expect(r.offMin).toBe(72);
    expect(r.legs[0]!.beforePurchaseGal).toBeCloseTo(4.7);
    expect(r.legs[0]!.endGal).toBeCloseTo(30);
    expect(r.expenditure).toBeCloseTo((30 - 4.7) * 6);
    expect(r.events.reduce((n, e) => n + e.purchaseCostUsd, 0)).toBeCloseTo(
      r.expenditure,
    );
  });
  it("checks the reserve after landing taxi even when touchdown fuel meets it", () => {
    const t = scenario();
    t.startingGal = 10;
    t.reserveGal = 5;
    const stop = t.stops[0]!;
    stop.minutes.landing = 10;
    stop.purchase = "full";
    const r = simulate(t, profile, fields);
    const leg = r.legs[0]!;
    // 5 gal airborne, then 10 min at 3 gal/h = 0.5 gal before purchase.
    expect(leg.arrivalGal).toBeCloseTo(5);
    expect(leg.beforePurchaseGal).toBeCloseTo(4.5);
    expect(leg.purchasedGal).toBeCloseTo(25.5);
    expect(r.expenditure).toBeCloseTo(153);
    expect(r.reserveMarginGal).toBeCloseTo(25);
    expect(r.warnings.join(" ")).toMatch(
      /Leg 1.*reserve before refueling at B/,
    );
  });
  it("exports precise event rows and a self-contained versioned scenario", () => {
    const t = scenario(),
      r = simulate(t, profile, fields);
    expect(JSON.parse(tripJson(t, profile, r))).toEqual({
      version: 1,
      trip: t,
      profile,
      result: r,
    });
    const csv = tripCsv(r);
    expect(csv.split("\r\n")).toHaveLength(r.events.length + 1);
    expect(csv).toContain('"Cruise"');
    expect(csv).toContain('"remainingUSGal"');
  });
});
