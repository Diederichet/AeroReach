import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { find } from "geo-tz/all";
import process from "node:process";
import { createRequire } from "node:module";
import { resolve, dirname } from "node:path";
const input = readFileSync("public/data/airports.json");
const airports = JSON.parse(input).airports;
const zones = {};
let resolvedRows = 0;
for (const { lat, lon } of airports) {
  const ids = find(lat, lon);
  if (ids.length === 1) {
    zones[lat + "," + lon] = ids[0];
    resolvedRows++;
  }
}
const data = {
  version: 1,
  source: "timezone-boundary-builder via geo-tz/all 8.1.4",
  sourceUrl: "https://github.com/evansiroky/timezone-boundary-builder",
  license: "ODbL 1.0",
  retrieved: "2026-12-28",
  airportRows: airports.length,
  resolvedRows,
  boundaryInputs: Object.fromEntries(
    ["timezones.geojson.index.json", "timezones.geojson.geo.dat"].map(
      (file) => {
        const dir = dirname(
          createRequire(import.meta.url).resolve("geo-tz/all"),
        );
        return [
          file,
          createHash("sha256")
            .update(readFileSync(resolve(dir, "../data", file)))
            .digest("hex"),
        ];
      },
    ),
  ),
  inputSha256: createHash("sha256").update(input).digest("hex"),
  zones,
};
writeFileSync(
  process.argv[2] ?? "public/data/timezones.json",
  JSON.stringify(data) + "\n",
);
