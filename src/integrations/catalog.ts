import type { Snapshot } from "../domain/models";
export interface AirportRepository {
  load(signal: AbortSignal): Promise<Snapshot>;
}
export const staticRepository: AirportRepository = {
  async load(signal) {
    const response = await fetch(
      import.meta.env.BASE_URL + "data/airports.json",
      { signal },
    );
    if (!response.ok) throw new Error("Airport snapshot unavailable");
    const data: Snapshot = await response.json();
    if (
      ![2, 3].includes(data.meta?.schemaVersion) ||
      !Array.isArray(data.airports) ||
      !data.airports.length ||
      data.meta.count !== data.airports.length ||
      (data.meta.schemaVersion === 3 &&
        data.airports.some((a) => !Array.isArray(a.runways)))
    )
      throw new Error("Unsupported airport snapshot");
    return data;
  },
};
export const streetTiles = {
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
};
