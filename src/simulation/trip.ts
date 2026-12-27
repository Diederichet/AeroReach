import { activities, itinerary, type Field, type Trip } from "../domain/trip";
import { validProfile, type Profile } from "../domain/profiles";
import { distanceNm, bearingTrue } from "../geo/distance";
export function groundSpeed(
  tas: number,
  wind: number,
  from: number,
  track: number,
) {
  if (![tas, wind, from, track].every(Number.isFinite) || tas <= 0 || wind < 0)
    return null;
  const angle = ((from - track) * Math.PI) / 180,
    cross = wind * Math.sin(angle);
  if (Math.abs(cross) > tas) return null;
  const gs = Math.sqrt(tas * tas - cross * cross) - wind * Math.cos(angle);
  return Number.isFinite(gs) && gs > 1e-9 ? gs : null;
}
type Kind = "air" | "ground" | "off";
interface Event {
  leg: number;
  label: string;
  kind: Kind;
  startMs: number;
  endMs: number;
  minutes: number;
  distanceNm: number;
  burnedGal: number;
  burnCostUsd: number;
  purchaseCostUsd: number;
  purchasedGal: number;
  remainingGal: number;
}
interface Leg {
  from: string;
  to: string;
  directNm: number;
  modeledNm: number;
  bearing: number | null;
  startGal: number;
  arrivalGal: number;
  beforePurchaseGal: number;
  endGal: number;
  purchasedGal: number;
  arrivalMs: number;
  airMin: number;
}
function nonnegative(
  value: number | undefined,
  label: string,
): asserts value is number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0)
    throw new Error("Enter a nonnegative finite value for " + label + ".");
}
export function simulate(
  t: Trip,
  p: Profile,
  fields: ReadonlyMap<string, Field>,
) {
  if (!validProfile(p))
    throw new Error(
      "Check aircraft identity, speeds, capacity and fuel rates.",
    );
  for (const key of [
    "startingGal",
    "reserveGal",
    "windKt",
    "windFrom",
    "preflight",
    "startup",
    "final",
  ] as const)
    nonnegative(t[key], key);
  if (!Number.isFinite(t.multiplier) || t.multiplier < 1)
    throw new Error("Route multiplier must be at least 1.");
  if (t.windFrom > 360)
    throw new Error("Wind direction must be 0–360 degrees true.");
  if (Math.max(t.startingGal, t.reserveGal) > p.capacity)
    throw new Error("Starting fuel and reserve cannot exceed usable capacity.");
  if (!Array.isArray(t.stops) || !t.stops.length)
    throw new Error("Add a destination.");
  const startMs = Date.parse(t.startUtc + "Z");
  if (
    !Number.isFinite(startMs) ||
    new Date(startMs).toISOString().slice(0, 16) !== t.startUtc
  )
    throw new Error("Enter a valid UTC departure date and time.");
  function field(id: string) {
    const a = fields.get(id);
    if (
      !a ||
      !Number.isFinite(a.lat) ||
      !Number.isFinite(a.lon) ||
      Math.abs(a.lat) > 90 ||
      Math.abs(a.lon) > 180
    )
      throw new Error("Airport or coordinates unavailable: " + id);
    return a;
  }
  function price(id: string) {
    const value = t.prices?.[id];
    nonnegative(value, "fuel price at " + id);
    return value;
  }
  let fuel = t.startingGal,
    unitCost = price(t.departure),
    clock = startMs,
    leg = 1,
    burnCost = 0,
    expenditure = 0;
  const events: Event[] = [],
    legs: Leg[] = [],
    warnings: string[] = [];
  function event(
    label: string,
    minutes: number,
    kind: Kind,
    gph = 0,
    distance = 0,
    bought = 0,
    purchaseCostUsd = 0,
  ) {
    const burned = (minutes / 60) * gph;
    if (burned > fuel + 1e-9)
      throw new Error(
        "Leg " +
          leg +
          " · " +
          label +
          ": insufficient simulated fuel before the next purchase.",
      );
    fuel = Math.max(0, fuel - burned) + bought;
    burnCost += burned * unitCost;
    const endMs = clock + minutes * 60000;
    if (
      !Number.isFinite(new Date(endMs).getTime()) ||
      !Number.isFinite(burnCost + expenditure)
    )
      throw new Error("Scenario exceeds numeric or calendar limits.");
    events.push({
      leg,
      label,
      kind,
      startMs: clock,
      endMs,
      minutes,
      distanceNm: distance,
      burnedGal: burned,
      burnCostUsd: burned * unitCost,
      purchaseCostUsd,
      purchasedGal: bought,
      remainingGal: fuel,
    });
    clock = endMs;
  }
  let origin = field(t.departure);
  const stops = itinerary(t);
  for (const [index, stop] of stops.entries()) {
    leg = index + 1;
    price(stop.ident);
    const target = field(stop.ident),
      startGal = fuel,
      directNm = distanceNm(origin, target),
      modeledNm = directNm * t.multiplier,
      bearing = directNm ? bearingTrue(origin, target) : null;
    if (index === 0) {
      event("Preflight preparation", t.preflight, "off");
      event("Initial startup and taxi", t.startup, "ground", p.groundGph);
    }
    const takeoff = clock;
    if (bearing !== null) {
      const speed = (tas: number) => {
        const g = groundSpeed(tas, t.windKt, t.windFrom, bearing);
        if (g === null)
          throw new Error(
            "Leg " + leg + ": wind prevents positive along-track groundspeed.",
          );
        return g;
      };
      const nominalHours = p.heightFt / 500 / 60;
      const climb = nominalHours ? speed(p.climbKt) : 0,
        descent = nominalHours ? speed(p.descentKt) : 0;
      const nominalNm = (climb + descent) * nominalHours;
      if (!Number.isFinite(nominalNm) || !Number.isFinite(modeledNm))
        throw new Error("Leg " + leg + ": distance exceeds model limits.");
      const hours =
        nominalHours * (nominalNm ? Math.min(1, modeledNm / nominalNm) : 0);
      if (nominalNm > modeledNm)
        warnings.push(
          "Leg " + leg + ": short segment; climb and descent scaled to fit.",
        );
      event("Climb", hours * 60, "air", p.climbGph, climb * hours);
      const cruiseNm = Math.max(0, modeledNm - nominalNm);
      if (cruiseNm)
        event(
          "Cruise",
          (cruiseNm / speed(p.cruiseKt)) * 60,
          "air",
          p.cruiseGph,
          cruiseNm,
        );
      event("Descent", hours * 60, "air", p.descentGph, descent * hours);
    }
    const arrivalMs = clock,
      arrivalGal = fuel;
    let purchasedGal = 0;
    let beforePurchaseGal = arrivalGal;
    for (const key of Object.keys(activities) as (keyof typeof activities)[]) {
      const minutes = stop.minutes?.[key];
      nonnegative(minutes, activities[key]);
      if (key === "refuel") {
        beforePurchaseGal = fuel;
        if (fuel + 1e-9 < t.reserveGal)
          warnings.push(
            "Leg " +
              leg +
              ": below assumed reserve before refueling at " +
              target.ident +
              ".",
          );
        if (stop.purchase === "quantity")
          nonnegative(stop.gallons, "purchase quantity");
        if (!["full", "quantity", "none"].includes(stop.purchase))
          throw new Error("Unknown refueling option.");
        const space = Math.max(0, p.capacity - fuel),
          requested =
            stop.purchase === "full"
              ? space
              : stop.purchase === "quantity"
                ? stop.gallons
                : 0;
        purchasedGal = Math.min(space, requested);
        if (requested > space)
          warnings.push(
            "Leg " + leg + ": purchase limited to available tank space.",
          );
        const cost = purchasedGal * price(target.ident);
        if (purchasedGal) {
          unitCost = (fuel * unitCost + cost) / (fuel + purchasedGal);
          expenditure += cost;
        }
        if (minutes || purchasedGal)
          event(activities[key], minutes, "off", 0, 0, purchasedGal, cost);
      } else if (minutes && !(key === "startup" && leg === stops.length)) {
        const running = key === "landing" || key === "startup";
        event(
          activities[key],
          minutes,
          running ? "ground" : "off",
          running ? p.groundGph : 0,
        );
      }
    }
    legs.push({
      from: origin.ident,
      to: target.ident,
      directNm,
      modeledNm,
      bearing,
      startGal,
      arrivalGal,
      beforePurchaseGal,
      endGal: fuel,
      purchasedGal,
      arrivalMs,
      airMin: (arrivalMs - takeoff) / 60000,
    });
    origin = target;
  }
  event("Final arrival processing", t.final, "off");
  const time = (kind: Kind) =>
    events.reduce((n, e) => n + (e.kind === kind ? e.minutes : 0), 0);
  const airMin = time("air"),
    groundMin = time("ground");
  const fuelByPhase = {
    climbGal: 0,
    cruiseGal: 0,
    descentGal: 0,
    groundGal: 0,
  };
  for (const e of events) {
    if (e.kind === "ground") fuelByPhase.groundGal += e.burnedGal;
    else if (e.label === "Climb") fuelByPhase.climbGal += e.burnedGal;
    else if (e.label === "Cruise") fuelByPhase.cruiseGal += e.burnedGal;
    else if (e.label === "Descent") fuelByPhase.descentGal += e.burnedGal;
  }
  return {
    legs,
    events,
    warnings,
    fuelByPhase,
    purchasedGal: legs.reduce((total, l) => total + l.purchasedGal, 0),
    airMin,
    groundMin,
    offMin: time("off"),
    engineMin: airMin + groundMin,
    elapsedMin: (clock - startMs) / 60000,
    endMs: clock,
    remainingGal: fuel,
    reserveMarginGal: fuel - t.reserveGal,
    burnCost,
    expenditure,
    burnedGal: events.reduce((n, e) => n + e.burnedGal, 0),
  };
}
export type Result = ReturnType<typeof simulate>;
