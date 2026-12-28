import { afterEach, describe, it, expect, vi } from "vitest";
import { profiles, fieldKeys, overridden } from "../../src/domain/profiles";
import { newTrip } from "../../src/domain/trip";
import { simulate, belowReserve } from "../../src/simulation/trip";
import { distanceNm, bearingTrue } from "../../src/geo/distance";
import { readLibrary, saveItem, libraryBackup } from "../../src/storage/trips";
// Longitude of an independently specified 60 NM equatorial arc, rounded to 12 places.
const a = { ident: "A", lat: 0, lon: 0 },
  b = { ident: "B", lat: 0, lon: 0.999324788168 };
const fields = new Map([
  ["A", a],
  ["B", b],
]);
const aircraft = {
  ...profiles[1]!,
  cruiseKt: 120,
  cruiseGph: 10,
  groundGph: 3,
  heightFt: 0,
};
function circuit() {
  const t = newTrip("A", "B", "2026-06-01T12:00");
  Object.assign(t, {
    startingGal: 12,
    roundTrip: true,
    reserveGal: 7,
    preflight: 10,
    startup: 6,
    final: 8,
  });
  const stop = t.stops[0]!;
  stop.minutes.startup = 10;
  stop.minutes.visit = 17;
  stop.minutes.refuel = 6;
  stop.purchase = "quantity";
  stop.gallons = 3.5;
  t.prices.B = 10;
  return t;
}
describe("independent ledger audit", () => {
  it("tolerates sub-nanogallon roundoff without granting a tiny positive reserve to an empty tank", () => {
    expect(belowReserve(4 - 1e-13, 4)).toBe(false);
    expect(belowReserve(0, 1e-13)).toBe(true);
  });
  it("balances two legs, blended inventory, UTC milestones and outbound startup", () => {
    const t = circuit(),
      r = simulate(t, aircraft, fields);
    const [out, back] = r.legs;
    expect(out!.endGal).toBeCloseTo(10, 6);
    expect(back!.startGal).toBeCloseTo(10, 6);
    expect(
      r.events.find((e) => e.label === "Startup, taxi and run-up")?.leg,
    ).toBe(2);
    expect(r.airMin).toBeCloseTo(60, 5);
    expect(r.engineMin).toBeCloseTo(84, 5);
    expect(r.elapsedMin).toBeCloseTo(129, 5);
    expect(r.dwellMin).toBe(27);
    expect(
      (back!.takeoffMs - Date.parse("2026-06-01T13:25Z")) / 60000,
    ).toBeCloseTo(0, 5);
    expect(r.remainingGal).toBeCloseTo(4.3, 6);
    expect(r.burnCost).toBeCloseTo(75.18, 5);
    expect(r.expenditure).toBe(35);
    expect(r.burnedGal).toBeCloseTo(11.2, 5);
    expect(r.warnings).toHaveLength(2);
    let balance = t.startingGal;
    let end = Date.parse(t.startUtc + "Z");
    for (const e of r.events) {
      expect(e.startMs).toBe(end);
      end = e.endMs;
      balance += e.purchasedGal - e.burnedGal;
      expect(e.remainingGal).toBeCloseTo(balance, 10);
    }
    for (const [i, l] of r.legs.entries()) {
      const events = r.events.filter((e) => e.leg === i + 1);
      expect(events.reduce((s, e) => s + e.distanceNm, 0)).toBeCloseTo(
        l.modeledNm,
        9,
      );
    }
    expect(r.events.reduce((s, e) => s + e.minutes, 0)).toBeCloseTo(
      r.elapsedMin,
      9,
    );
    expect(r.events.reduce((s, e) => s + e.burnCostUsd, 0)).toBeCloseTo(
      r.burnCost,
      9,
    );
    expect(r.events.reduce((s, e) => s + e.purchaseCostUsd, 0)).toBe(
      r.expenditure,
    );
    expect(r.burnCost + 4.3 * 7.4).toBeCloseTo(12 * 6 + 35, 5);
  });
  it.each([3000, 9000])(
    "scales asymmetric transitions at %i ft",
    (heightFt) => {
      const t = circuit();
      t.roundTrip = false;
      t.startingGal = 40;
      const r = simulate(
        t,
        {
          ...aircraft,
          heightFt,
          climbFpm: 1000,
          descentFpm: 500,
          climbKt: 80,
          descentKt: 100,
        },
        fields,
      );
      // At 3000 ft: 3 min climb (4 NM), 6 min descent (10 NM), 46 NM cruise.
      // At 9000 ft: 9 min climb (12 NM), 18 min descent (30 NM), 18 NM cruise.
      expect(r.airMin).toBeCloseTo(heightFt === 3000 ? 32 : 36, 5);
      const short = simulate(
        t,
        {
          ...aircraft,
          heightFt: 15000,
          climbFpm: 1000,
          descentFpm: 500,
          climbKt: 80,
          descentKt: 100,
        },
        fields,
      );
      expect(
        short.events.find((e) => e.label === "Climb")!.minutes,
      ).toBeCloseTo((15 * 60) / 70, 5);
      expect(short.events.find((e) => e.label === "Cruise")).toBeUndefined();
    },
  );
  it("handles coordinate aliases, antipodal ambiguity and extreme input", () => {
    const dateline = { ...a, lon: 180 };
    expect(distanceNm(dateline, { ...a, lon: -180 })).toBe(0);
    expect(bearingTrue(a, dateline)).toBeNull();
    expect(() =>
      simulate(
        circuit(),
        aircraft,
        new Map([
          ["A", a],
          ["B", dateline],
        ]),
      ),
    ).toThrow(/bearing/);
    expect(() =>
      simulate(circuit(), { ...aircraft, climbFpm: 0 }, fields),
    ).toThrow(/aircraft/);
    expect(() =>
      simulate({ ...circuit(), final: Number.MAX_VALUE }, aircraft, fields),
    ).toThrow(/calendar/);
  });
});
describe("profile evidence and browser library migration", () => {
  afterEach(() => vi.unstubAllGlobals());
  const oldKey = "aeroreach.trip-library.v1",
    key = "aeroreach.trip-library.v2";
  function storage() {
    const entries = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => entries.get(k) ?? null,
      setItem: (k: string, v: string) => entries.set(k, v),
    });
    return entries;
  }
  it("preserves legacy originals and independent saved snapshots", () => {
    const entries = storage(),
      legacy = { ...profiles[1], version: 1, id: "custom", cruiseKt: 119 };
    const raw = JSON.stringify({
      version: 1,
      profiles: [legacy],
      trips: [
        {
          name: "Circuit",
          trip: circuit(),
          profile: { ...legacy, cruiseKt: 111 },
        },
      ],
    });
    entries.set(oldKey, raw);
    const lib = readLibrary();
    expect(lib.profiles[0]!.climbFpm).toBe(500);
    expect(lib.profiles[0]!.descentFpm).toBe(500);
    expect(lib.trips[0]!.profile.cruiseKt).toBe(111);
    expect(lib.profiles[0]!.evidence.cruiseKt.status).toBe("User override");
    saveItem(overridden(lib.profiles[0]!, "cruiseKt", 130));
    expect(entries.get(oldKey)).toBe(raw);
    expect(readLibrary().trips[0]!.profile.cruiseKt).toBe(111);
  });
  it("recovers intact siblings without overwriting damaged or future storage", () => {
    const entries = storage();
    for (const raw of ["", "{", JSON.stringify({ version: 99 })]) {
      entries.set(key, raw);
      expect(() => saveItem(aircraft)).toThrow();
      expect(entries.get(key)).toBe(raw);
    }
    const raw = JSON.stringify({
      version: 2,
      profiles: [null, aircraft],
      trips: [],
    });
    entries.set(key, raw);
    expect(readLibrary().profiles).toHaveLength(1);
    expect(readLibrary().warning).toContain("1 unreadable");
    expect(() => saveItem(aircraft)).toThrow(/backup/);
    expect(JSON.parse(libraryBackup())[key]).toBe(raw);
  });
  it("covers every field and changes only the edited field's evidence", () => {
    for (const p of profiles)
      expect(Object.keys(p.evidence).sort()).toEqual([...fieldKeys].sort());
    const p = profiles[1]!,
      q = overridden(p, "climbFpm", 750);
    expect(q.evidence.climbFpm.status).toBe("User override");
    expect(q.evidence.cruiseKt).toEqual(p.evidence.cruiseKt);
    expect(p.climbFpm).toBe(500);
  });
});
