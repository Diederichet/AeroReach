import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { studies } from "../../src/simulation/studies";
it("isolates engine-off dwell and distinguishes directional changes", () => {
  const r = studies(
    JSON.parse(readFileSync("public/data/airports.json", "utf8")).airports,
  );
  expect([r.total, r.calm, r.other, r.gained, r.lost]).toEqual([
    2791, 1349, 1196, 97, 188,
  ]);
  expect(r.short.cost).toBeCloseTo(r.long.cost, 8);
  expect(r.long.minutes - r.short.minutes).toBeCloseTo(60);
  expect(r.windTrip.minutes).toBeGreaterThan(r.cessna.minutes);
  expect(r.gained).toBeGreaterThan(0);
  expect(r.lost).toBeGreaterThan(0);
  expect(r.calm).toBeGreaterThan(r.other);
  // Captured on 837cb2e, before the Trip Intelligence audit. Minutes, USD, ground %.
  const baseline = {
    cessna: [55.394237683105466, 38.95481391560362, 27.078628800548053],
    piper: [55.14733127034505, 42.14733126936051, 27.199865624414443],
    short: [200.67857799886067, 138.91072019848514, 27.407011026785398],
    long: [260.6785779988607, 138.91072019848514, 44.115631166687784],
    windTrip: [63.15974218139648, 45.94376796406145, 23.749305302775902],
  } as const;
  for (const key of Object.keys(baseline) as (keyof typeof baseline)[]) {
    const [minutes, cost, ground] = baseline[key];
    expect(r[key].minutes).toBeCloseTo(minutes, 7);
    expect(r[key].cost).toBeCloseTo(cost, 8);
    expect(r[key].ground).toBeCloseTo(ground, 7);
  }
});
