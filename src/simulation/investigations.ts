import type { Airport } from "../domain/models";
import { compareSets } from "./intelligence";
import {
  experiment,
  inventory,
  population,
  scan,
  type Experiment,
  type Variable,
} from "./sensitivity";

export const questions = {
  speed: "What does more cruise speed buy?",
  turnaround: "How much of a short trip happens on the ground?",
  wind: "Where does wind shift access?",
  constraints: "Which limits exclude destinations?",
  plateau: "When does extra fuel stop adding airports?",
  origin: "How much does the departure matter?",
};
export type Study = keyof typeof questions;
export function preset(key: string): Experiment {
  const e = experiment();
  const axis = (key: Variable, min: number, max: number, step: number) =>
    (e.x = { key, min, max, step });
  switch (key) {
    case "speed":
      axis("cruiseKt", 94, 134, 10);
      break;
    case "turnaround":
      axis("dwell", 0, 60, 15);
      break;
    case "wind":
      e.values.wind = 25;
      axis("wind", 0, 25, 5);
      e.y = { key: "direction", min: 0, max: 270, step: 90 };
      break;
    case "constraints":
      e.values.minutes = 120;
      e.values.budget = 100;
      axis("minutes", 60, 180, 30);
      e.y = { key: "budget", min: 60, max: 140, step: 20 };
      break;
    case "plateau":
      axis("fuel", 12, 52, 4);
      break;
    case "origin":
    case "athens":
      e.target = "KAVL";
      if (key === "athens") e.origin = "KAHN";
      axis("minutes", 60, 180, 30);
      break;
  }
  return e;
}
export interface StudyResult {
  key: Study;
  method: string;
  rows: [string, number][];
  unit: string;
  meaning: string;
  limit: string;
}
export function investigations(airports: Airport[]): StudyResult[] {
  const fields = inventory(airports);
  const cache = new Map<string, ReturnType<typeof scan>>();
  function run(e: Experiment, change: Partial<Experiment["values"]> = {}) {
    const values = { ...e.values, ...change };
    const key = JSON.stringify([e.origin, e.target, values]);
    const result =
      cache.get(key) ?? scan(e, values, population(airports, e.origin), fields);
    cache.set(key, result);
    return result;
  }
  for (const code of ["KGMU", "KAHN", "KAVL"])
    if (!fields.has(code))
      throw Error("The regional studies require " + code + ".");
  const base = preset("speed"),
    speeds = [94, 114, 134],
    counts = speeds.map((cruiseKt) => run(base, { cruiseKt }).ids.length);
  const dwell = [0, 30, 60],
    stops = dwell.map((dwell) => run(base, { dwell }).sample);
  const calm = run(base),
    wind = run(preset("wind"));
  const tight = preset("constraints"),
    { limits: constraints, ids: admitted } = run(tight),
    extraTime = run(tight, { minutes: 150 }).ids.length,
    extraMoney = run(tight, { budget: 120 }).ids.length,
    both = run(tight, { minutes: 150, budget: 120 }).ids.length;
  const fuels = Array.from({ length: 11 }, (_, i) => 12 + 4 * i);
  const reach = fuels.map((fuel) => run(base, { fuel }).ids.length);
  const plateau = reach.findIndex((count) => count === reach.at(-1));
  const fromA = run(preset("origin")),
    fromB = run(preset("athens"));
  const diff = compareSets(fromB.ids, fromA.ids);
  return [
    {
      key: "speed",
      method:
        "Change cruise speed alone. Divide the count by the three hours and by the $300 available.",
      unit: "airports",
      rows: speeds.map((v, i) => [v + " kt", counts[i]!]),
      meaning: `At 94 and 134 kt, access changes from ${(counts[0]! / 3).toFixed(1)} to ${(counts[2]! / 3).toFixed(1)} airports per budget hour and from ${(counts[0]! / 300).toFixed(2)} to ${(counts[2]! / 300).toFixed(2)} per budget dollar. Faster cruise stretches the same fuel allocation.`,
      limit:
        "These ratios use budget ceilings. Actual costs vary by destination. The speed experiment holds hourly burn fixed.",
    },
    {
      key: "turnaround",
      method:
        "Add engine-off time at Athens Ben Epps (KAHN). Divide total minutes outside the air by elapsed minutes.",
      unit: "% on ground",
      rows: dwell.map((v, i) => [v + " min dwell", stops[i]!.groundShare!]),
      meaning: `Elapsed time grows from ${stops[0]!.elapsed!.toFixed(1)} to ${stops[2]!.elapsed!.toFixed(1)} minutes. Reducing the visit recovers time while burn stays at ${stops[0]!.burn!.toFixed(2)} US gal.`,
      limit:
        "The additional activity is engine-off. Taxi queues have a different fuel effect.",
    },
    {
      key: "wind",
      method:
        "Group qualifying airports into 90° sectors around cardinal bearings. Compare calm air with 25 kt from the west.",
      unit: "airports",
      rows: ["North", "East", "South", "West"].flatMap(
        (label, i) =>
          [
            [label + " · calm", calm.directions[i]!],
            [label + " · wind", wind.directions[i]!],
          ] as [string, number][],
      ),
      meaning: `The east sector gains ${wind.directions[1]! - calm.directions[1]!} airports while the west loses ${calm.directions[3]! - wind.directions[3]!}. Compare both sectors before relying on the regional total.`,
      limit:
        "The same wind applies along every track. Sector counts depend on inventory density.",
    },
    {
      key: "constraints",
      method:
        "Tighten the limits to 120 minutes and $100. Count every reported exclusion reason across the same inventory.",
      unit: "records",
      rows: [
        ["Time", constraints.time],
        ["Spending", constraints.cost],
        ["Reserve", constraints.reserve],
        ["Fuel exhausted", constraints.depleted],
        ["Other failures", constraints.other],
      ],
      meaning: `${admitted.length} airports qualify. Adding $20 alone brings the count to ${extraMoney}. Adding 30 minutes alone brings it to ${extraTime.toLocaleString("en-US")}. Together the limits admit ${both.toLocaleString("en-US")}. A count of exclusions alone cannot tell you how many destinations one change will recover.`,
      limit:
        "Reasons overlap. Fuel depletion halts simulation before remaining checks.",
    },
    {
      key: "plateau",
      method:
        "Increase starting fuel from 12 to 52 US gal in four-gallon steps. Find the first sample matching the final count.",
      unit: "airports",
      rows: fuels.map((v, i) => [v + " US gal", reach[i]!]),
      meaning:
        plateau === fuels.length - 1
          ? "Access was still growing at the last sample."
          : `From ${fuels[plateau]} US gal through the last sample, the count holds at ${reach[plateau]!.toLocaleString("en-US")}. More fuel cannot extend the time allowance.`,
      limit:
        "This identifies a sampled plateau. The model excludes fuel weight, payload and balance.",
    },
    {
      key: "origin",
      method:
        "Repeat the same limits from Greenville Downtown and Athens Ben Epps. Compare airport identifiers with each origin excluded from its own run.",
      unit: "airports",
      rows: [
        ["KGMU", fromA.ids.length],
        ["KAHN", fromB.ids.length],
        ["Shared", diff.shared.length],
        ["KGMU only", diff.lost.length],
        ["KAHN only", diff.added.length],
      ],
      meaning: `Moving to Athens adds ${diff.added.length} options and loses ${diff.lost.length}. Check the overlap when a specific destination matters.`,
      limit:
        "Coverage ends at the regional snapshot boundary. The comparison includes no ground transfer to either airport.",
    },
  ];
}
