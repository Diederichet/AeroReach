import { afterEach, expect, it, vi } from "vitest";
import type { Airport } from "../../src/domain/models";
import { profiles } from "../../src/domain/profiles";
import {
  bandOf,
  compareOrigins,
  filterAirports,
  groups,
  parseBands,
  standardBands,
} from "../../src/simulation/discovery";
import {
  defaults,
  evaluate,
  explorerTrip,
  type Row,
} from "../../src/simulation/reach";
import { expenses } from "../../src/simulation/expenses";
import { simulate } from "../../src/simulation/trip";
import {
  editCollections,
  readCollections,
  tagList,
} from "../../src/storage/collections";
const airport = (
  ident: string,
  id: number,
  lon: number,
  region = "US-SC",
): Airport => ({
  id,
  ident,
  lon,
  lat: 0,
  region,
  country: "US",
  name: ident,
  municipality: "Town",
  icao: null,
  iata: null,
  gps: null,
  local: null,
  elevationFt: null,
  type: "small_airport",
  runwayCount: 0,
  longestFt: null,
  surfaces: [],
  lighted: null,
  commentCount: 0,
});
const airports = [
    airport("A", 1, 0),
    airport("D", 2, 2),
    airport("X", 3, 0.4),
    airport("Y", 4, 1),
    airport("Z", 5, 1.6, "US-GA"),
  ],
  p = { ...profiles[1]!, cruiseKt: 120, heightFt: 0, cruiseGph: 10 },
  s = {
    ...defaults,
    origin: "A",
    minutes: 35,
    fuel: 20,
    ground: 0,
    arrival: 0,
    hourlyUsd: 60,
  };
const all = { region: "", municipality: "", query: "", saved: null };
it("uses one universe and deterministic intersections, unique sets, medians and cumulative counts", () => {
  const r = compareOrigins(airports, s, p, ["A", "D"], all, [15, 35, 60]);
  expect(r.denominator).toBe(3);
  expect(r.shared).toEqual(["Y"]);
  expect(r.partial).toEqual([]);
  expect(r.summaries.map((v) => v.unique)).toEqual([["X"], ["Z"]]);
  expect(r.summaries[0]!.cumulative).toEqual([1, 2, 3]);
  expect(r.summaries[0]!.municipalities).toBe(1);
  expect(r.summaries[1]!.municipalities).toBe(2);
  // One degree is about 60.04 NM: the two qualifying outbound legs average 42.03 NM.
  expect(r.summaries[0]!.time).toBeCloseTo(21.01, 1);
  expect(r.summaries[0]!.cost).toBeCloseTo(42.03, 1);
  expect(r.summaries[0]!.percent).toBeCloseTo(200 / 3);
  expect(
    compareOrigins(
      [...airports].reverse(),
      s,
      p,
      ["A", "D"],
      all,
      [15, 35, 60],
    ),
  ).toEqual(r);
  const empty = compareOrigins(
    airports,
    s,
    p,
    ["D", "A"],
    { ...all, saved: [] },
    [30],
  );
  expect(empty.denominator).toBe(0);
  expect(empty.summaries[0]!.percent).toBeNull();
  expect(empty.summaries[0]!.time).toBeNull();
  const three = compareOrigins(airports, s, p, ["A", "D", "X"], all, [30]);
  expect(three.denominator).toBe(2);
  expect(three.shared).toEqual(["Y"]);
});
it("keeps group identities regional and leaves missing municipalities ungrouped", () => {
  const filtered = filterAirports(airports, {
    region: "US-SC",
    municipality: "Town",
    saved: [1, 3, 5],
    query: "X",
  });
  expect(filtered.map((a) => a.id)).toEqual([3]);
  const rows: Row[] = [
    ...airports,
    ...[6, 7].map((id) => ({ ...airports[0]!, id, municipality: null })),
  ].map((a) => ({ a, nm: 0, reasons: [] }));
  expect(groups(rows).map((g) => g.length)).toEqual([4, 1, 1, 1]);
});
it("assigns exact boundaries to the next band and rejects malformed edits", () => {
  expect(
    [0, 29.99, 30, 60, 90, 120, 180, 220].map((v) => bandOf(v, standardBands)),
  ).toEqual([0, 0, 1, 2, 3, 4, 5, 5]);
  expect(parseBands("20, 55")).toEqual([20, 55]);
  for (const x of ["30,", "60,30", "0", "xx", "30,30"])
    expect(() => parseBands(x)).toThrow();
});
it("preserves operating cost in transferred trips and explains additional margin and cost exclusions", () => {
  const fields = new Map(airports.map((a) => [a.ident, a]));
  const row = evaluate(
    { ...s, minMargin: 15, maxCost: 1 },
    p,
    airports[0]!,
    airports[3]!,
    fields,
  );
  expect(row.reasons).toEqual(["Reserve margin", "Trip cost"]);
  const trip = explorerTrip(s, "Y");
  expect(expenses(trip, simulate(trip, p, fields)).totalUsd).toBe(
    row.metrics!.cost,
  );
});
afterEach(() => vi.unstubAllGlobals());
it("reports distance and consumption exclusions independently, including on a round trip", () => {
  const fields = new Map(airports.map((a) => [a.ident, a]));
  const row = evaluate(
    { ...s, round: true, minutes: 180, maxNm: 100, maxBurn: 8 },
    p,
    airports[0]!,
    airports[3]!,
    fields,
  );
  expect(row.reasons).toEqual([
    "Modeled distance limit",
    "Fuel consumption limit",
  ]);
  expect(row.metrics!.modeled).toBeCloseTo(120.08, 1);
});
it("persists manual bookmarks separately, rejects duplicate names and preserves corrupt storage", () => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  });
  editCollections((cs) =>
    cs[0]!.entries.push({
      airportId: 3,
      ident: "X",
      notes: "Ask about transport",
      tags: tagList("lunch,lunch, coastal "),
    }),
  );
  expect(readCollections().collections[0]!.entries[0]!.tags).toEqual([
    "lunch",
    "coastal",
  ]);
  expect(() =>
    editCollections((cs) => cs.push({ ...cs[0]!, id: "second" })),
  ).toThrow(/unused/);
  const key = [...data.keys()][0]!;
  data.set(key, "bad");
  expect(() => editCollections((cs) => cs.pop())).toThrow();
  expect(data.get(key)).toBe("bad");
});
