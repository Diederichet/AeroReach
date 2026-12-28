import { activities, itinerary, type Field, type Trip } from "../domain/trip";
import {
  validProfile,
  fieldKeys,
  performanceFields,
  type Profile,
} from "../domain/profiles";
import { distanceNm, bearingTrue } from "../geo/distance";
export function belowReserve(fuel: number, reserve: number) {
  // The forward projection and inverse distance can disagree at an exact
  // boundary. Cap the allowance at a billionth of a gallon and scale it
  // down for tiny quantities, so an empty tank cannot fund positive burn.
  return reserve - fuel > 1e-9 * Math.min(1, reserve);
}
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
  const ratio = cross / tas;
  const gs =
    tas * Math.sqrt((1 - ratio) * (1 + ratio)) - wind * Math.cos(angle);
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
  takeoffMs: number;
  dwellMin: number;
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
  if (!validProfile(p)) {
    const key = fieldKeys.find(
      (k) =>
        !Number.isFinite(p?.[k]) ||
        (k === "heightFt" || k === "groundGph" ? p[k] < 0 : p[k] <= 0),
    );
    if (key)
      throw new Error(
        "Edit aircraft profile: check " + performanceFields[key] + ".",
      );
    throw new Error(
      "Check aircraft identity and evidence, or select a bundled aircraft profile.",
    );
  }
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
      throw new Error(
        "Airport or coordinates unavailable: " +
          id +
          ". Select a replacement airport in the itinerary.",
      );
    return a;
  }
  function price(id: string) {
    const value = t.prices?.[id];
    nonnegative(value, "fuel price at " + id);
    return value;
  }
  let origin = field(t.departure);
  let fuel = t.startingGal,
    unitCost = price(t.departure),
    clock = startMs,
    elapsedMin = 0,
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
    const required = (minutes / 60) * gph;
    if (!Number.isFinite(required) || belowReserve(fuel, required))
      throw new Error(
        "Leg " +
          leg +
          " · " +
          label +
          ": insufficient simulated fuel before the next purchase.",
      );
    const burned = Math.min(required, fuel);
    fuel = fuel - burned + bought;
    burnCost += burned * unitCost;
    elapsedMin += minutes;
    const endMs = startMs + elapsedMin * 60000;
    if (
      !Number.isFinite(new Date(endMs).getTime()) ||
      !Number.isFinite(burnCost) ||
      !Number.isFinite(expenditure)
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
  const stops = itinerary(t);
  for (const [index, stop] of stops.entries()) {
    leg = index + 1;
    if (!stop || !stop.minutes)
      throw new Error(
        "Complete the airport and activity inputs for leg " + leg + ".",
      );
    const target = field(stop.ident),
      startGal = fuel,
      directNm = distanceNm(origin, target),
      modeledNm = directNm * t.multiplier,
      bearing = directNm ? bearingTrue(origin, target) : null;
    if (directNm && bearing === null)
      throw new Error(
        "Leg " +
          leg +
          ": undefined initial true bearing. Choose another departure or split the segment.",
      );
    price(stop.ident);
    if (index === 0) {
      event("Preflight preparation", t.preflight, "off");
      event("Initial startup and taxi", t.startup, "ground", p.groundGph);
    } else {
      const startup = stops[index - 1]!.minutes.startup;
      if (startup) event(activities.startup, startup, "ground", p.groundGph);
    }
    const takeoff = clock;
    const airborneStart = elapsedMin;
    if (bearing !== null) {
      const speed = (tas: number) => {
        const g = groundSpeed(tas, t.windKt, t.windFrom, bearing);
        if (g === null)
          throw new Error(
            "Leg " + leg + ": wind prevents positive along-track groundspeed.",
          );
        return g;
      };
      const up = p.heightFt / p.climbFpm / 60,
        down = p.heightFt / p.descentFpm / 60;
      const climb = up ? speed(p.climbKt) : 0,
        descent = down ? speed(p.descentKt) : 0;
      const nominalNm = climb * up + descent * down;
      if (!Number.isFinite(nominalNm) || !Number.isFinite(modeledNm))
        throw new Error("Leg " + leg + ": distance exceeds model limits.");
      const scale = nominalNm ? Math.min(1, modeledNm / nominalNm) : 1;
      if (nominalNm > modeledNm)
        warnings.push(
          "Leg " + leg + ": short segment; climb and descent scaled to fit.",
        );
      event("Climb", up * scale * 60, "air", p.climbGph, climb * up * scale);
      const cruiseNm = Math.max(0, modeledNm - nominalNm);
      if (cruiseNm)
        event(
          "Cruise",
          (cruiseNm / speed(p.cruiseKt)) * 60,
          "air",
          p.cruiseGph,
          cruiseNm,
        );
      event(
        "Descent",
        down * scale * 60,
        "air",
        p.descentGph,
        descent * down * scale,
      );
    }
    const arrivalMs = clock,
      arrivalGal = fuel;
    const airMin = elapsedMin - airborneStart;
    let purchasedGal = 0,
      dwellMin = 0;
    let beforePurchaseGal = arrivalGal;
    for (const key of Object.keys(activities) as (keyof typeof activities)[]) {
      const minutes = stop.minutes?.[key];
      nonnegative(minutes, activities[key]);
      if (key === "startup") continue; // The next leg owns its outbound engine start.
      if (key !== "landing") dwellMin += minutes;
      if (key === "refuel") {
        beforePurchaseGal = fuel;
        if (belowReserve(fuel, t.reserveGal))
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
          const fraction = purchasedGal / (fuel + purchasedGal);
          unitCost =
            unitCost * (fuel / (fuel + purchasedGal)) +
            price(target.ident) * fraction;
          expenditure += cost;
        }
        if (minutes || purchasedGal)
          event(activities[key], minutes, "off", 0, 0, purchasedGal, cost);
      } else if (minutes) {
        const running = key === "landing";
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
      airMin,
      takeoffMs: takeoff,
      dwellMin,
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
    elapsedMin,
    dwellMin: legs.reduce((sum, l) => sum + l.dwellMin, 0),
    endMs: clock,
    remainingGal: fuel,
    reserveMarginGal: fuel - t.reserveGal,
    burnCost,
    expenditure,
    burnedGal: events.reduce((n, e) => n + e.burnedGal, 0),
  };
}
export type Result = ReturnType<typeof simulate>;
