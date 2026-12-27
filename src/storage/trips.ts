import { validProfile, type Profile } from "../domain/profiles";
import { activities, type Stop, type Trip } from "../domain/trip";
type Saved = { name: string; trip: Trip; profile: Profile };
type Library = { version: 1; profiles: Profile[]; trips: Saved[] };
const key = "aeroreach.trip-library.v1";
const empty = (): Library => ({ version: 1, profiles: [], trips: [] });
function validStop(s: Stop) {
  return (
    s &&
    typeof s.ident === "string" &&
    ["none", "quantity", "full"].includes(s.purchase) &&
    Number.isFinite(s.gallons) &&
    Object.keys(activities).every((k) =>
      Number.isFinite(s.minutes?.[k as keyof typeof activities]),
    )
  );
}
function validTrip(t: Trip) {
  return (
    t &&
    typeof t.departure === "string" &&
    typeof t.startUtc === "string" &&
    typeof t.roundTrip === "boolean" &&
    t.prices &&
    typeof t.prices === "object" &&
    Object.values(t.prices).every(Number.isFinite) &&
    Array.isArray(t.stops) &&
    t.stops.every(validStop) &&
    validStop(t.returnStop) &&
    [
      t.startingGal,
      t.reserveGal,
      t.preflight,
      t.startup,
      t.final,
      t.windKt,
      t.windFrom,
      t.multiplier,
    ].every(Number.isFinite)
  );
}
export function readLibrary(): Library {
  const raw = localStorage.getItem(key);
  if (!raw) return empty();
  const data = JSON.parse(raw) as Library;
  if (
    data?.version !== 1 ||
    !Array.isArray(data.profiles) ||
    !data.profiles.every(validProfile) ||
    !Array.isArray(data.trips) ||
    !data.trips.every(
      (s) =>
        typeof s.name === "string" &&
        validTrip(s.trip) &&
        validProfile(s.profile),
    )
  )
    throw new Error("Unreadable trip library.");
  return data;
}
export function saveItem(item: Profile | Saved) {
  if ("trip" in item && !validTrip(item.trip))
    throw new Error("Complete all itinerary inputs before saving.");
  const data = readLibrary();
  if ("trip" in item)
    data.trips = [...data.trips.filter((s) => s.name !== item.name), item];
  else data.profiles = [...data.profiles.filter((p) => p.id !== item.id), item];
  localStorage.setItem(key, JSON.stringify(data));
  return data;
}
