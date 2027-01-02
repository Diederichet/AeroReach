import type { Airport } from "./models";
import type { Preset } from "./turnaround";
export const feeLabels = {
  landing: "Landing",
  handling: "Ramp and handling",
  parking: "Parking",
  overnight: "Overnight",
  misc: "Miscellaneous",
} as const;
export type Fees = Partial<Record<keyof typeof feeLabels, number>>;
export const costModes = [
  "Fuel only",
  "Wet rental",
  "Dry rental",
  "Operating costs",
] as const;
export const billingBases = [
  "Engine time",
  "Airborne time",
  "Specified hours",
] as const;
export interface Economics {
  mode: (typeof costModes)[number];
  basis: (typeof billingBases)[number];
  hourlyUsd: number;
  hours: number;
  travelers: number;
}
export const defaultEconomics: Economics = {
  mode: "Fuel only",
  basis: "Engine time",
  hourlyUsd: 0,
  hours: 0,
  travelers: 1,
};
export type Field = Pick<Airport, "ident" | "lat" | "lon">;
export const activities = {
  landing: "Landing and taxi",
  shutdown: "Shutdown",
  checkin: "FBO check-in",
  refuel: "Refueling",
  parking: "Parking",
  visit: "Meals or sightseeing",
  delay: "Additional delays",
  startup: "Startup, taxi and run-up",
};
export type Stop = {
  fees?: Fees;
  reimbursementUsd?: number;
  preset?: Preset;
  ident: string;
  purchase: "none" | "quantity" | "full";
  gallons: number;
  minutes: Record<keyof typeof activities, number>;
};
export const newStop = (ident: string): Stop => ({
  ident,
  purchase: "none",
  gallons: 0,
  minutes: {
    landing: 4,
    shutdown: 2,
    checkin: 0,
    refuel: 0,
    parking: 0,
    visit: 0,
    delay: 0,
    startup: 5,
  },
});
export interface Trip {
  economics?: Economics;
  departure: string;
  stops: Stop[];
  roundTrip: boolean;
  returnStop: Stop;
  startUtc: string;
  startingGal: number;
  reserveGal: number;
  multiplier: number;
  windKt: number;
  windFrom: number;
  preflight: number;
  startup: number;
  final: number;
  prices: Record<string, number>;
}
export function startMillis(utc: string) {
  const ms = Date.parse(utc + "Z");
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 16) === utc
    ? ms
    : NaN;
}
export function newTrip(from: string, to: string, startUtc: string): Trip {
  return {
    departure: from,
    stops: [newStop(to)],
    roundTrip: false,
    returnStop: newStop(from),
    startUtc,
    startingGal: 20,
    reserveGal: 4,
    multiplier: 1,
    windKt: 0,
    windFrom: 0,
    preflight: 15,
    startup: 5,
    final: 5,
    prices: { [from]: 6, [to]: 6 },
  };
}
export const itinerary = (t: Trip) =>
  t.roundTrip ? [...t.stops, { ...t.returnStop, ident: t.departure }] : t.stops;
