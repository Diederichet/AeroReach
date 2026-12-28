import { it, expect, describe } from "vitest";
import { readFileSync } from "node:fs";
import { profiles } from "../../src/domain/profiles";
import { defaultEconomics, newTrip, type Field } from "../../src/domain/trip";
import { examples, example, turnaround } from "../../src/domain/turnaround";
import { simulate } from "../../src/simulation/trip";
import { expenses } from "../../src/simulation/expenses";
import { displayTime } from "../../src/integrations/localTime";
import { tripCsv, tripJson } from "../../src/integrations/tripExport";
import { parseScenario } from "../../src/storage/trips";
const fields = new Map<string, Field>([
  ["A", { ident: "A", lat: 0, lon: 0 }],
  ["B", { ident: "B", lat: 0, lon: 0.999324788171 }],
]);
function fixture() {
  const t = newTrip("A", "B", "2026-11-01T05:45"),
    stop = t.stops[0]!;
  t.startup = 6;
  stop.minutes.landing = 0;
  stop.purchase = "quantity";
  stop.gallons = 2;
  stop.fees = { landing: 4, handling: 3, parking: 2, overnight: 1, misc: 5 };
  t.prices.B = 8;
  t.economics = { ...defaultEconomics, hourlyUsd: 100, travelers: 2, hours: 2 };
  const p = {
    ...profiles[1]!,
    heightFt: 0,
    cruiseKt: 120,
    cruiseGph: 10,
    groundGph: 0,
  };
  return { t, p, r: simulate(t, p, fields) };
}
describe("travel accounting", () => {
  it.each([
    ["Fuel only", "Engine time", 45, 31],
    ["Dry rental", "Engine time", 105, 91],
    ["Operating costs", "Airborne time", 95, 81],
    ["Wet rental", "Specified hours", 221, 221],
  ] as const)("reconciles %s on %s", (mode, basis, total, cash) => {
    const { t, r, p } = fixture();
    Object.assign(t.economics!, { mode, basis });
    t.stops[0]!.reimbursementUsd = 10;
    const c = expenses(t, r);
    expect(c.totalUsd).toBeCloseTo(total, 8);
    expect(c.cashUsd).toBeCloseTo(cash, 8);
    expect(c.perTraveler).toBeCloseTo(total / 2);
    expect(c.perDestination).toBeCloseTo(total);
    expect(c.perNm).toBeCloseTo(total / 60);
    expect(c.legs[0]!.totalUsd).toBeCloseTo(total);
    expect(Object.values(c.categories).reduce((a, b) => a + b, 0)).toBeCloseTo(
      total,
    );
    expect(c.legs[0]!.burnedGal).toBeCloseTo(5);
    const parsed = parseScenario(tripJson(t, p, r, c, "Fixture"));
    expect(parsed.trip).toEqual(t);
    expect(parsed.name).toBe("Fixture");
    const csv = tripCsv(r, c).split("\r\n").slice(1);
    expect(
      csv.reduce(
        (n, row) => n + Number(row.split(",").at(-1)!.replaceAll('"', "")),
        0,
      ),
    ).toBeCloseTo(total);
  });
  it("rejects over-reimbursement, invalid rates and incompatible imports", () => {
    const { t, r, p } = fixture();
    t.economics!.mode = "Wet rental";
    t.stops[0]!.reimbursementUsd = 17;
    expect(() => expenses(t, r)).toThrow(/reimbursement/);
    t.economics!.hourlyUsd = -5;
    expect(() => expenses(t, r)).toThrow(/hourly/);
    expect(() =>
      parseScenario(JSON.stringify({ version: 2, trip: t, profile: p })),
    ).toThrow();
    expect(() => parseScenario('{"version":847}')).toThrow(/Unsupported/);
  });
  it("handles undefined denominators without dividing by zero", () => {
    const { t, p } = fixture();
    t.stops[0]!.ident = "A";
    const c = expenses(t, simulate(t, p, fields));
    expect(c.perNm).toBeNull();
    expect(c.perDestination).toBeNull();
  });
  it("keeps all four examples reproducible and reconciles their legs", () => {
    const airports: Field[] = JSON.parse(
      readFileSync("public/data/airports.json", "utf8"),
    ).airports;
    const lookup = new Map(airports.map((a) => [a.ident, a]));
    for (const title of examples) {
      const t = example(title);
      expect(t).toEqual(example(title));
      const r = simulate(t, profiles[1]!, lookup),
        c = expenses(t, r);
      expect(c.legs.reduce((n, l) => n + l.totalUsd, 0)).toBeCloseTo(
        c.totalUsd,
      );
      expect(c.totalUsd).toBeCloseTo(r.burnCost);
      expect(r.expenditure).toBe(0);
    }
    const s = example("Lunch trip").stops[0]!;
    expect(s.minutes.visit).toBe(60);
    expect(turnaround("Custom stop", s.minutes)).toEqual(s.minutes);
    expect(turnaround("Fuel stop", s.minutes).refuel).toBe(15);
  });
  it("uses IANA rules at both US DST transitions and shows fallback explicitly", () => {
    const at = (iso: string) =>
      displayTime(Date.parse(iso), "America/New_York");
    expect(at("2026-03-08T06:59Z")).toContain("01:59:00 GMT-5");
    expect(at("2026-03-08T07:00Z")).toContain("03:00:00 GMT-4");
    expect(at("2026-11-01T05:30Z")).toContain("01:30:00 GMT-4");
    expect(at("2026-11-01T06:30Z")).toContain("01:30:00 GMT-5");
    expect(displayTime(0)).toContain("unavailable");
  });
});
