import { validTrip } from "./trips";
import { validProfile } from "../domain/profiles";
import { costModes } from "../domain/trip";
import { engine, finite, type Comparison } from "../simulation/intelligence";
import type { Snapshot } from "../domain/models";

const prefix = "aeroreach.comparison.v1.";
export function listComparisons() {
  return Object.keys(localStorage)
    .filter((k) => k.startsWith(prefix))
    .map((k) => k.slice(prefix.length))
    .sort();
}
export function saveComparison(name: string, c: Comparison) {
  if (!name.trim()) throw Error("Enter a comparison name.");
  const key = prefix + name.trim();
  const existing = localStorage.getItem(key);
  if (existing !== null) {
    try {
      parseComparison(existing, c.snapshot);
    } catch {
      throw Error(
        "The existing comparison is unreadable or incompatible. Use a different name to preserve it.",
      );
    }
  }
  if (!validComparison(c))
    throw Error("Complete the comparison settings before saving.");
  localStorage.setItem(key, JSON.stringify(c));
}
export function openComparison(name: string, meta: Snapshot["meta"]) {
  return parseComparison(localStorage.getItem(prefix + name) ?? "", meta);
}
export function parseComparison(
  raw: string,
  meta: Snapshot["meta"],
): Comparison {
  const c: Comparison = JSON.parse(raw);
  if (c?.schema !== 1 || c.engine !== engine)
    throw Error("Unsupported comparison or engine version.");
  if (JSON.stringify(c.snapshot) !== JSON.stringify(meta))
    throw Error("This comparison requires its original airport snapshot.");
  if (!validComparison(c)) throw Error("Invalid comparison settings.");
  return c;
}
export function validComparison(c: Comparison) {
  return (
    ["Time only", "Spending only", "Both budgets"].includes(c.limit) &&
    validTrip(c.trip) &&
    ["Itinerary", "Accessibility", "Assumptions"].includes(c.mode) &&
    ["Equal quantity", "Equal percentage", "Full tanks", "Individual"].includes(
      c.policy,
    ) &&
    ["Quantity", "Cruise minutes"].includes(c.reservePolicy) &&
    [c.quantity, c.percent, c.reserve, c.minutes, c.budget, c.travelers].every(
      finite,
    ) &&
    c.percent <= 100 &&
    Number.isSafeInteger(c.travelers) &&
    c.travelers >= 1 &&
    Array.isArray(c.entries) &&
    c.entries.length >= 2 &&
    c.entries.length <= 7 &&
    Number.isInteger(c.baseline) &&
    !!c.entries[c.baseline] &&
    c.entries.every(
      (e) =>
        e &&
        validProfile(e.profile) &&
        costModes.includes(e.costMode) &&
        (e.rate === null || finite(e.rate)) &&
        [e.wind, e.direction, e.multiplier, e.fuel].every(finite) &&
        e.direction <= 360 &&
        e.multiplier >= 1,
    )
  );
}
