import {
  candidates,
  contour,
  evaluate,
  type Row,
  type Scenario,
} from "./reach";
import type { Airport } from "../domain/models";
import type { Profile } from "../domain/profiles";
export interface Request {
  airports: Airport[];
  scenario: Scenario;
  profile: Profile;
}
export interface Analysis {
  rows: Row[];

  windCount: number;
  windKt: number;
  bands: { minutes: number; points: [number, number][] }[];
  ms: number;
}
self.onmessage = ({ data }: { data: Request }) => {
  const { scenario: s, airports, profile } = data;
  const start = performance.now(),
    fields = new Map(airports.map((a) => [a.ident, a])),
    origin = fields.get(s.origin)!;
  const list = candidates(airports, s);
  const rows = list.map((a) => evaluate(s, profile, origin, a, fields));
  function count(scenario: Scenario, p: Profile) {
    return list.reduce(
      (n, a) =>
        n + Number(!evaluate(scenario, p, origin, a, fields).reasons.length),
      0,
    );
  }
  const windKt = s.wind ? 0 : 10;
  const windCount = count({ ...s, wind: windKt }, profile);
  const bands = [...new Set([60, 120, 180, s.customMinutes])].map(
    (minutes) => ({ minutes, points: contour(s, profile, origin, minutes) }),
  );
  self.postMessage({
    rows,

    windCount,
    windKt,
    bands,
    ms: performance.now() - start,
  } satisfies Analysis);
  const comparisons = new Map<string, number | null>();
  self.onmessage = ({ data: other }: { data: Profile }) => {
    if (!comparisons.has(other.id)) {
      comparisons.set(
        other.id,
        Math.max(s.fuel, s.reserve) > other.capacity ? null : count(s, other),
      );
    }
    self.postMessage({ id: other.id, count: comparisons.get(other.id) });
  };
};
