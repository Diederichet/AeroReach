type Point = { lat: number; lon: number };
export const statuteMiles = (nm: number) => (nm * 1852) / 1609.344;
export function bearingTrue(a: Point, b: Point) {
  const difference = Math.abs(a.lon - b.lon) % 360;
  if (
    (a.lat === b.lat && difference === 0) ||
    Math.abs(a.lat) === 90 ||
    (a.lat === -b.lat && difference === 180)
  )
    return null;
  const lat1 = radians(a.lat),
    lat2 = radians(b.lat),
    delta = radians(b.lon - a.lon);
  return (
    ((Math.atan2(
      Math.sin(delta) * Math.cos(lat2),
      Math.cos(lat1) * Math.sin(lat2) -
        Math.sin(lat1) * Math.cos(lat2) * Math.cos(delta),
    ) *
      180) /
      Math.PI +
      360) %
    360
  );
}
const radians = (degrees: number) => (degrees * Math.PI) / 180;
// IUGG mean Earth radius, converted from metres to nautical miles.
export function distanceNm(a: Point, b: Point): number {
  if (
    a.lat === b.lat &&
    (Math.abs(a.lat) === 90 || Math.abs(a.lon - b.lon) % 360 === 0)
  )
    return 0;
  const h =
    Math.sin(radians(b.lat - a.lat) / 2) ** 2 +
    Math.cos(radians(a.lat)) *
      Math.cos(radians(b.lat)) *
      Math.sin(radians(b.lon - a.lon) / 2) ** 2;
  return (
    (6371008.8 / 1852) * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))))
  );
}
