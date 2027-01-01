import { searchAirports, type Airport } from "./models";
import { distanceNm } from "../geo/distance";

export const destinationOrders = {
  nearest: "Nearest first",
  furthest: "Furthest first",
  popularity: "Discussion volume: most comments",
  name: "Airport name: A–Z",
} as const;
export type DestinationOrder = keyof typeof destinationOrders;
const names = new Intl.Collator("en", { sensitivity: "base", numeric: true });

export function rankDestinations(
  airports: Airport[],
  origin: Airport,
  query: string,
  radiusNm: number,
  order: DestinationOrder,
) {
  const candidates = searchAirports(airports, query)
    .filter((a) => a.id !== origin.id && a.type.endsWith("_airport"))
    .map((a) => ({ a, nm: distanceNm(origin, a) }))
    .filter((row) => row.nm <= radiusNm);
  return candidates.sort((left, right) => {
    const nearer = left.nm - right.nm;
    const byId = left.a.id - right.a.id;
    switch (order) {
      case "nearest":
        return nearer || byId;
      case "furthest":
        return -nearer || byId;
      case "name":
        return names.compare(left.a.name, right.a.name) || nearer || byId;
      case "popularity":
        return right.a.commentCount - left.a.commentCount || nearer || byId;
    }
  });
}
