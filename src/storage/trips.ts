import {
  validProfile,
  profiles,
  fieldKeys,
  overridden,
  type Profile,
} from "../domain/profiles";
import {
  activities,
  startMillis,
  billingBases,
  costModes,
  feeLabels,
  type Stop,
  type Trip,
} from "../domain/trip";
import { presets } from "../domain/turnaround";
export type Saved = {
  name: string;
  trip: Trip;
  profile: Profile;
  modified?: string;
};
type Library = {
  version: 2;
  profiles: Profile[];
  trips: Saved[];
  warning: string;
};
const key = "aeroreach.trip-library.v2",
  legacyKey = "aeroreach.trip-library.v1";
const empty = (): Library => ({
  version: 2,
  profiles: [],
  trips: [],
  warning: "",
});
export function libraryBackup() {
  return JSON.stringify(
    {
      [key]: localStorage.getItem(key),
      [legacyKey]: localStorage.getItem(legacyKey),
    },
    null,
    2,
  );
}
function upgrade(raw: unknown, version: number): Profile | null {
  if (!raw || typeof raw !== "object") return null;
  if (version === 2)
    return validProfile(raw as Profile) ? (raw as Profile) : null;
  if (!("version" in raw) || raw.version !== 1) return null;
  const old = raw as Omit<
    Profile,
    "version" | "climbFpm" | "descentFpm" | "evidence"
  > & { version: 1 };
  const base = profiles.find((p) => p.id === old.baseId);
  let next: Profile = {
    ...old,
    version: 2,
    climbFpm: 500,
    descentFpm: 500,
    evidence: { ...(base ?? profiles[0]!).evidence },
  };
  for (const k of fieldKeys) {
    if (k === "climbFpm" || k === "descentFpm") {
      next.evidence[k] = {
        ...next.evidence[k],
        variant: [old.manufacturer, old.model, old.variant].join(" "),
        conditions: "Legacy simulator used a fixed 500 ft/min.",
      };
      continue;
    }
    if (!base || base[k] !== next[k] || old.id !== base.id) {
      next = overridden(next, k, next[k]);
      next.evidence[k].conditions =
        "Value retained from the saved scenario; the legacy format did not record field edit history.";
      next.verification =
        "Legacy scenario snapshot. See individual fields for evidence; saved inputs are not verified performance figures.";
    }
  }
  return validProfile(next) ? next : null;
}
function validStop(s: Stop) {
  return (
    s &&
    typeof s.ident === "string" &&
    (s.preset === undefined || presets.includes(s.preset)) &&
    (s.fees === undefined ||
      (s.fees !== null &&
        typeof s.fees === "object" &&
        !Array.isArray(s.fees) &&
        Object.entries(s.fees).every(
          ([k, v]) =>
            Object.hasOwn(feeLabels, k) && Number.isFinite(v) && v >= 0,
        ))) &&
    (s.reimbursementUsd === undefined ||
      (Number.isFinite(s.reimbursementUsd) && s.reimbursementUsd >= 0)) &&
    ["none", "quantity", "full"].includes(s.purchase) &&
    Number.isFinite(s.gallons) &&
    s.gallons >= 0 &&
    Object.keys(activities).every(
      (k) =>
        Number.isFinite(s.minutes?.[k as keyof typeof activities]) &&
        s.minutes[k as keyof typeof activities] >= 0,
    )
  );
}
export function validTrip(t: Trip) {
  return (
    t &&
    (t.economics === undefined ||
      (t.economics &&
        costModes.includes(t.economics.mode) &&
        billingBases.includes(t.economics.basis) &&
        Number.isSafeInteger(t.economics.travelers) &&
        t.economics.travelers >= 1 &&
        [t.economics.hours, t.economics.hourlyUsd].every(
          (v) => Number.isFinite(v) && v >= 0,
        ))) &&
    typeof t.departure === "string" &&
    typeof t.startUtc === "string" &&
    Number.isFinite(startMillis(t.startUtc)) &&
    typeof t.roundTrip === "boolean" &&
    t.prices &&
    typeof t.prices === "object" &&
    !Array.isArray(t.prices) &&
    Object.values(t.prices).every((v) => Number.isFinite(v) && v >= 0) &&
    Array.isArray(t.stops) &&
    t.stops.length > 0 &&
    t.stops.every(validStop) &&
    t.windFrom <= 360 &&
    t.multiplier >= 1 &&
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
    ].every((v) => Number.isFinite(v) && v >= 0)
  );
}
export function readLibrary(): Library {
  const current = localStorage.getItem(key),
    raw = current ?? localStorage.getItem(legacyKey);
  if (raw === null) return empty();
  const version = current === null ? 1 : 2;
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error(
      "Trip library is not valid JSON. Export its raw backup before repairing browser storage.",
    );
  }
  if (
    data?.version !== version ||
    !Array.isArray(data.profiles) ||
    !Array.isArray(data.trips)
  )
    throw new Error(
      "Unsupported or damaged trip library. Export its raw backup; no records have been changed.",
    );
  const library = empty();
  for (const entry of data.profiles) {
    const p = upgrade(entry, version);
    if (p) library.profiles.push(p);
  }
  for (const entry of data.trips) {
    const p = upgrade(entry?.profile, version);
    if (p && typeof entry.name === "string" && validTrip(entry.trip))
      library.trips.push({
        name: entry.name,
        profile: p,
        trip: entry.trip,
        modified:
          typeof entry.modified === "string" &&
          Number.isFinite(Date.parse(entry.modified))
            ? entry.modified
            : undefined,
      });
  }
  const skipped =
    data.profiles.length +
    data.trips.length -
    library.trips.length -
    library.profiles.length;
  if (skipped)
    library.warning =
      skipped +
      " unreadable record(s). Valid records remain available. Saving is paused; export the raw backup before repairing storage.";
  return library;
}
export function saveItem(item: Profile | Saved) {
  if ("trip" in item && !validTrip(item.trip))
    throw new Error("Complete all itinerary inputs before saving.");
  const data = readLibrary();
  if (data.warning) throw new Error(data.warning);
  if (!validProfile("trip" in item ? item.profile : item))
    throw new Error("Correct the aircraft fields before saving.");
  if ("trip" in item)
    data.trips = [
      ...data.trips.filter((s) => s.name !== item.name),
      { ...item, modified: new Date().toISOString() },
    ];
  else data.profiles = [...data.profiles.filter((p) => p.id !== item.id), item];
  return persist(data);
}
function persist(data: Library) {
  localStorage.setItem(
    key,
    JSON.stringify({
      version: data.version,
      profiles: data.profiles,
      trips: data.trips,
    }),
  );
  return data;
}
export function changeSaved(name: string, nextName: string | null) {
  const data = readLibrary();
  if (data.warning) throw new Error(data.warning);
  const item = data.trips.find((s) => s.name === name);
  if (!item) throw new Error("Load a saved itinerary first.");
  if (nextName !== null) {
    const next = nextName.trim();
    if (!next || data.trips.some((s) => s !== item && s.name === next))
      throw new Error("Choose an unused itinerary name.");
    item.name = next;
    item.modified = new Date().toISOString();
  } else data.trips = data.trips.filter((s) => s !== item);
  return persist(data);
}
export function unusedName(base: string) {
  const names = new Set(readLibrary().trips.map((s) => s.name));
  let n = 1,
    name = base;
  while (names.has(name)) name = base + " (" + ++n + ")";
  return name;
}
export function parseScenario(raw: string): Saved {
  let d;
  try {
    d = JSON.parse(raw);
  } catch {
    throw new Error("Choose a valid AeroReach JSON scenario.");
  }
  if (!d || ![1, 2].includes(d.version))
    throw new Error(
      "Unsupported scenario version; the library was not changed.",
    );
  const p = upgrade(d.profile, d.profile?.version);
  if (!p || !validTrip(d.trip))
    throw new Error(
      "Invalid aircraft or itinerary fields; nothing was imported.",
    );
  return {
    name:
      typeof d.name === "string" && d.name.trim()
        ? d.name.trim()
        : "Imported trip",
    trip: d.trip,
    profile: p,
  };
}
