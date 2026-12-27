type Point = { lat: number; lon: number };
const radians = (degrees: number) => (degrees * Math.PI) / 180;
// IUGG mean Earth radius, converted from metres to nautical miles.
export function distanceNm(a: Point, b: Point): number {
  const h =
    Math.sin(radians(b.lat - a.lat) / 2) ** 2 +
    Math.cos(radians(a.lat)) *
      Math.cos(radians(b.lat)) *
      Math.sin(radians(b.lon - a.lon) / 2) ** 2;
  return (
    (6371008.8 / 1852) * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))))
  );
}
