import type { Aircraft } from "../domain/models";
export function estimate(nm: number, profile: Aircraft, usdPerGallon: number) {
  if (
    ![nm, profile.knots, profile.gph, usdPerGallon].every(Number.isFinite) ||
    nm < 0 ||
    profile.knots <= 0 ||
    profile.gph <= 0 ||
    usdPerGallon < 0
  )
    throw new RangeError("Invalid scenario input");
  const hours = nm / profile.knots,
    gallons = hours * profile.gph;
  return { hours, gallons, cost: gallons * usdPerGallon };
}
