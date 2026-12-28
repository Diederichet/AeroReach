import type { Airport } from "../domain/models";
import { profiles } from "../domain/profiles";
import { newStop, type Trip } from "../domain/trip";
import { candidates, defaults, evaluate, explorerTrip } from "./reach";
import { simulate } from "./trip";

export const skyhawk = profiles.find((p) => p.id === "172S")!;
export const archer = profiles.find((p) => p.id === "PA-28-181")!;
export const westWind = { ...defaults, wind: 25, direction: 270 };
export const direct = explorerTrip(defaults, "KAHN");
function circuit(visit: number) {
  const t = explorerTrip({ ...defaults, round: true, dwell: visit }, "KCAE");
  const athens = newStop("KAHN");
  athens.minutes = { ...t.stops[0]!.minutes };
  t.stops.push(athens);
  t.prices.KAHN = defaults.price;
  t.startingGal = 36;
  return t;
}
export const quick = circuit(10),
  leisurely = circuit(40);
export function studies(airports: Airport[]) {
  const fields = new Map(airports.map((a) => [a.ident, a]));
  for (const code of ["KGMU", "KCAE", "KAHN"])
    if (!fields.has(code)) throw Error("Missing study airport");
  const origin = fields.get(defaults.origin)!;
  const list = candidates(airports, defaults);
  let calm = 0,
    other = 0,
    lost = 0,
    gained = 0;
  for (const a of list) {
    const fits = (s: typeof defaults, p = skyhawk) =>
      !evaluate(s, p, origin, a, fields).reasons.length;
    const base = fits(defaults),
      wind = fits(westWind);
    if (base) calm++;
    if (fits(defaults, archer)) other++;
    if (base && !wind) lost++;
    if (!base && wind) gained++;
  }
  function summary(t: Trip, p = skyhawk) {
    const r = simulate(t, p, fields);
    return {
      minutes: r.elapsedMin,
      cost: r.burnCost,
      ground: 100 * (1 - r.airMin / r.elapsedMin),
    };
  }
  return {
    total: list.length,
    calm,
    other,
    lost,
    gained,
    cessna: summary(direct),
    piper: summary(direct, archer),
    short: summary(quick),
    long: summary(leisurely),
    windTrip: summary(explorerTrip(westWind, "KAHN")),
  };
}
