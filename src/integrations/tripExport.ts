import type { Profile } from "../domain/profiles";
import type { Trip } from "../domain/trip";
import type { Result } from "../simulation/trip";
export const tripJson = (trip: Trip, profile: Profile, result: Result) =>
  JSON.stringify({ version: 1, trip, profile, result }, null, 2);
export function tripCsv(result: Result) {
  const records = result.events.map((e) => ({
    leg: e.leg,
    from: result.legs[e.leg - 1]!.from,
    to: result.legs[e.leg - 1]!.to,
    activity: e.label,
    startUTC: new Date(e.startMs).toISOString(),
    endUTC: new Date(e.endMs).toISOString(),
    minutes: e.minutes,
    distanceNM: e.distanceNm,
    burnedUSGal: e.burnedGal,
    purchasedUSGal: e.purchasedGal,
    remainingUSGal: e.remainingGal,
    consumptionUSD: e.burnCostUsd,
    purchaseUSD: e.purchaseCostUsd,
  }));
  const cell = (value: unknown) =>
    '"' + String(value).replaceAll('"', '""') + '"';
  return [Object.keys(records[0]!), ...records.map(Object.values)]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
}
export function downloadTrip(body: string, format: "csv" | "json") {
  const url = URL.createObjectURL(
    new Blob([body], {
      type: format === "csv" ? "text/csv" : "application/json",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "aeroreach-trip." + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
