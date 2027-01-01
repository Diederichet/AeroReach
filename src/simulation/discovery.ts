import { searchAirports, type Airport } from "../domain/models";
import type { Profile } from "../domain/profiles";
import {
  candidates,
  evaluate,
  duration,
  withinTime,
  type Row,
  type Scenario,
} from "./reach";

export const standardBands = [30, 60, 90, 120, 180];
export function parseBands(text: string) {
  const values = text.split(",").map((v) => (v.trim() ? Number(v) : NaN));
  if (
    !values.every(
      (n, i) => Number.isFinite(n) && n > 0 && (i === 0 || n > values[i - 1]!),
    )
  )
    throw Error(
      "Enter increasing positive minute boundaries, separated by commas.",
    );
  return values;
}
export function bandOf(minutes: number, edges: number[]) {
  const index = edges.findIndex((edge) => minutes < edge);
  return index < 0 ? edges.length : index;
}
export function bandLabel(index: number, edges: number[]) {
  return index === 0
    ? "Under " + edges[0] + " min"
    : index === edges.length
      ? edges[index - 1] + " min and up"
      : edges[index - 1] + " to under " + edges[index] + " min";
}
export interface DiscoveryFilter {
  query: string;
  region: string;
  municipality: string;
  saved: number[] | null;
}
export function filterAirports(airports: Airport[], f: DiscoveryFilter) {
  const saved = f.saved === null ? null : new Set(f.saved);
  const subset = airports.filter(
    (a) =>
      (!f.region || a.region === f.region) &&
      (!f.municipality || a.municipality === f.municipality) &&
      (!saved || saved.has(a.id)),
  );
  return f.query.trim() ? searchAirports(subset, f.query) : subset;
}
const municipalityKey = (a: Airport) =>
  JSON.stringify([a.region, a.municipality?.trim().toLocaleLowerCase("en")]);
export function groups(rows: Row[]) {
  const result = new Map<string, Row[]>();
  for (const row of rows) {
    const key = row.a.municipality
      ? municipalityKey(row.a)
      : "unknown:" + row.a.id;
    const group = result.get(key);
    if (group) group.push(row);
    else result.set(key, [row]);
  }
  return [...result.values()];
}
function median(values: number[]) {
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  return (
    (values[Math.floor((values.length - 1) / 2)]! +
      values[Math.floor(values.length / 2)]!) /
    2
  );
}
export function compareOrigins(
  airports: Airport[],
  s: Scenario,
  p: Profile,
  origins: string[],
  filters: DiscoveryFilter,
  edges: number[],
) {
  const ids = [...new Set(origins)],
    fields = new Map(airports.map((a) => [a.ident, a]));
  if (ids.length < 2 || ids.some((id) => !fields.has(id)))
    throw Error("Select at least two distinct airports in the snapshot.");
  const universe = filterAirports(
    candidates(airports, { ...s, origin: ids[0]! }),
    filters,
  ).filter((a) => !ids.includes(a.ident));
  const budgets = [...new Set([...edges, s.minutes])].sort((a, b) => a - b);
  const frequency = new Map<string, number>();
  const summaries = ids.map((id) => {
    const origin = fields.get(id)!,
      settings = { ...s, origin: id };
    const rows = universe.map((a) => evaluate(settings, p, origin, a, fields));
    const hits = rows.filter((r) => !r.reasons.length);
    const identifiers = hits.map((r) => r.a.ident).sort();
    for (const code of identifiers)
      frequency.set(code, (frequency.get(code) ?? 0) + 1);
    return {
      id,
      count: hits.length,
      percent: universe.length ? (100 * hits.length) / universe.length : null,
      municipalities: new Set(
        hits.filter((r) => r.a.municipality).map((r) => municipalityKey(r.a)),
      ).size,
      states: [...new Set(hits.map((r) => r.a.region))].sort(),
      maximum: hits.reduce<number | null>(
        (max, r) => Math.max(max ?? 0, r.metrics!.modeled),
        null,
      ),
      time: median(hits.map((r) => duration(r.metrics!, s))),
      cost: median(hits.map((r) => r.metrics!.cost)),
      identifiers,
      cumulative: budgets.map(
        (b) => rows.filter((r) => withinTime(r, settings, b)).length,
      ),
    };
  });
  return {
    denominator: universe.length,
    budgets,
    partial: [...frequency]
      .filter(([, n]) => n > 1 && n < ids.length)
      .map(([code]) => code)
      .sort(),
    shared: [...frequency]
      .filter(([, n]) => n === ids.length)
      .map(([code]) => code)
      .sort(),
    summaries: summaries.map(({ identifiers, ...rest }) => ({
      ...rest,
      unique: identifiers.filter((code) => frequency.get(code) === 1),
    })),
  };
}
export type Comparison = ReturnType<typeof compareOrigins>;
