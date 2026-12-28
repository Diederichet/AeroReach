export function displayTime(ms: number, zone?: string) {
  const timeZone = zone ?? "UTC";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZoneName: "shortOffset",
  }).format(ms);
  return parts + " · " + (zone ?? "UTC (local zone unavailable)");
}
