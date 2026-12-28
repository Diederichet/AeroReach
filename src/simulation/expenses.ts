import {
  billingBases,
  costModes,
  defaultEconomics,
  feeLabels,
  itinerary,
  type Trip,
} from "../domain/trip";
import type { Result } from "./trip";
function amount(n: number, label: string) {
  if (!Number.isFinite(n) || n < 0)
    throw new Error("Enter a finite nonnegative " + label + ".");
  return n;
}
export function expenses(trip: Trip, r: Result) {
  const e = trip.economics ?? defaultEconomics;
  if (!costModes.includes(e.mode) || !billingBases.includes(e.basis))
    throw new Error("Choose a supported cost model and billing basis.");
  if (!Number.isSafeInteger(e.travelers) || e.travelers < 1)
    throw new Error("Enter at least one traveler (whole number).");
  amount(e.hours, "number of billable hours");
  amount(e.hourlyUsd, "hourly rate");
  const wet = e.mode === "Wet rental",
    fuelOnly = e.mode === "Fuel only",
    stops = itinerary(trip);
  const legs = r.legs.map(() => ({
    engineMin: 0,
    burnedGal: 0,
    burnUsd: 0,
    purchaseUsd: 0,
    totalUsd: 0,
  }));
  for (const event of r.events) {
    const leg = legs[event.leg - 1]!;
    leg.engineMin += event.kind === "off" ? 0 : event.minutes;
    leg.burnedGal += event.burnedGal;
    leg.burnUsd += event.burnCostUsd;
    leg.purchaseUsd += event.purchaseCostUsd;
  }
  const categories = {
    aircraft: 0,
    fuel: 0,
    landing: 0,
    handling: 0,
    parking: 0,
    overnight: 0,
    misc: 0,
  };
  let cashUsd = 0,
    reimbursedUsd = 0,
    billedHours = 0;
  for (const [i, leg] of legs.entries()) {
    const stop = stops[i]!,
      hours = fuelOnly
        ? 0
        : e.basis === "Engine time"
          ? leg.engineMin / 60
          : e.basis === "Airborne time"
            ? r.legs[i]!.airMin / 60
            : e.hours *
              (r.engineMin ? leg.engineMin / r.engineMin : 1 / legs.length);
    const rateCost = hours * e.hourlyUsd;
    const reimbursement = wet
      ? amount(stop.reimbursementUsd ?? 0, "fuel reimbursement")
      : 0;
    if (reimbursement > leg.purchaseUsd + 1e-9)
      throw new Error(
        "Leg " +
          (i + 1) +
          ": reimbursement cannot exceed fuel purchased at this stop.",
      );
    const netPurchase = Math.max(0, leg.purchaseUsd - reimbursement);
    const fuel = wet ? netPurchase : leg.burnUsd;
    billedHours += hours;
    categories.aircraft += rateCost;
    categories.fuel += fuel;
    reimbursedUsd += reimbursement;
    let fees = 0;
    for (const key of Object.keys(feeLabels) as (keyof typeof feeLabels)[]) {
      const value = amount(stop.fees?.[key] ?? 0, feeLabels[key] + " fee");
      fees += value;
      categories[key] += value;
    }
    leg.totalUsd = rateCost + fees + fuel;
    cashUsd += rateCost + fees + netPurchase;
  }
  const totalUsd = amount(
    Object.values(categories).reduce((a, b) => a + b, 0),
    "trip cost",
  );
  amount(cashUsd, "cash total");
  const nm = r.legs.reduce((s, l) => s + l.modeledNm, 0),
    destinations = new Set(
      stops.map((s) => s.ident).filter((id) => id !== trip.departure),
    ).size;
  return {
    legs,
    categories,
    totalUsd,
    cashUsd,
    billedHours,
    reimbursedUsd,
    perNm: nm ? totalUsd / nm : null,
    perTraveler: totalUsd / e.travelers,
    perDestination: destinations ? totalUsd / destinations : null,
  };
}
export type ExpenseReport = ReturnType<typeof expenses>;
