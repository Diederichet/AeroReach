import type { Airport } from "./models";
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
