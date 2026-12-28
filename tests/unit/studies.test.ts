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
});
