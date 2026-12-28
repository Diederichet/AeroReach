import { newStop, newTrip, type Stop } from "./trip";
export const presets = [
  "Brief airport stop",
  "Fuel stop",
  "Lunch stop",
  "Sightseeing stop",
  "Overnight stop",
  "Custom stop",
] as const;
export type Preset = (typeof presets)[number];
export function turnaround(
  preset: Preset,
  current: Stop["minutes"],
): Stop["minutes"] {
  if (preset === "Custom stop") return { ...current };
  const minutes = { ...newStop("").minutes };
  switch (preset) {
    case "Fuel stop":
      minutes.refuel = 15;
      break;
    case "Lunch stop":
      minutes.checkin = 5;
      minutes.visit = 60;
      break;
    case "Sightseeing stop":
      minutes.parking = 5;
      minutes.visit = 180;
      break;
    case "Overnight stop":
      minutes.checkin = 10;
      minutes.parking = 720;
      break;
  }
  return minutes;
}
export const examples = [
  "Short local flight",
  "Lunch trip",
  "Multi-stop circuit",
  "Overnight itinerary",
] as const;
export function example(name: (typeof examples)[number]) {
  const t = newTrip(
    "KGMU",
    name === "Short local flight" ? "KLQK" : "KAHN",
    "2026-11-01T02:00",
  );
  t.startingGal = 40;
  t.roundTrip = name !== "Short local flight";
  if (name === "Multi-stop circuit") {
    t.stops.push(newStop("KCAE"));
    t.prices.KCAE = 6;
  }
  const first = t.stops[0]!;
  first.preset =
    name === "Lunch trip"
      ? "Lunch stop"
      : name === "Overnight itinerary"
        ? "Overnight stop"
        : "Brief airport stop";
  first.minutes = turnaround(first.preset, first.minutes);
  return t;
}
