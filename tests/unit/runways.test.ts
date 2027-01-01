import { expect, it, vi } from "vitest";
import { staticRepository } from "../../src/integrations/catalog";
import { defaults, evaluate, validSettings } from "../../src/simulation/reach";
import { profiles } from "../../src/domain/profiles";
import type { Airport, Runway } from "../../src/domain/models";
import { readFileSync } from "node:fs";
const airports: Airport[] = JSON.parse(
  readFileSync("public/data/airports.json", "utf8"),
).airports;
const a = airports.find((a) => a.ident === "KGMU")!;
it("loads legacy records without fabricating detail and rejects incompatible or incomplete snapshots", async () => {
  const { runways, ...legacy } = a;
  expect(runways?.length).toBeGreaterThan(0);
  const load = (schemaVersion: number) => {
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      json: async () => ({
        meta: { schemaVersion, count: 1 },
        airports: [legacy],
      }),
    }));
    return staticRepository.load(new AbortController().signal);
  };
  try {
    expect((await load(2)).airports[0]?.runways).toBeUndefined();
    await expect(load(3)).rejects.toThrow(/Unsupported/);
    await expect(load(4)).rejects.toThrow(/Unsupported/);
  } finally {
    vi.unstubAllGlobals();
  }
});
const runway: Runway = {
  id: 1,
  leIdent: null,
  heIdent: null,
  lengthFt: 5000,
  widthFt: null,
  surface: "Grass",
  lighted: null,
  closed: false,
};
const b: Airport = {
  ...a,
  id: 999999,
  ident: "TEST",
  longestFt: 5000,
  surfaces: ["Grass", "Asphalt"],
  runways: [runway, { ...runway, id: 2, surface: "Asphalt", lengthFt: 1000 }],
};
const s = { ...defaults, minFt: 4500, surface: "Asphalt" };
const test = (airport: Airport, strict = true) =>
  evaluate(
    { ...s, sameRunway: strict },
    profiles[1]!,
    a,
    airport,
    new Map([
      [a.ident, a],
      [airport.ident, airport],
    ]),
  ).reasons;
it("distinguishes airport-level matches from a single reported runway", () => {
  expect(test(b, false)).toEqual([]);
  expect(test(b).join()).toMatch(/single/);
  for (const closed of [true, null, false])
    expect(
      test({ ...b, runways: [{ ...runway, surface: "Asphalt", closed }] })
        .length,
    ).toBe(closed === false ? 0 : 1);
  expect(
    test({ ...b, runways: [{ ...runway, lengthFt: null, surface: "Asphalt" }] })
      .length,
  ).toBe(1);
});
it("does not invent details from legacy aggregates or metadata for unknown services", () => {
  expect(test({ ...b, runways: undefined }).join()).toMatch(/unavailable/);
  expect(a.metadata?.hours).toBeUndefined();
  expect(validSettings(defaults)).toBe(true);
});
