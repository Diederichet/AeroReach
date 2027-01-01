export interface Runway {
  id: number;
  leIdent: string | null;
  heIdent: string | null;
  lengthFt: number | null;
  widthFt: number | null;
  surface: string | null;
  lighted: boolean | null;
  closed: boolean | null;
}
export const metadataLabels = {
  publicUse: "Public-use status",
  fuelTypes: "Fuel types",
  fbo: "FBO information",
  website: "Official airport website",
  transport: "Ground transportation",
  hours: "Operating hours",
  landingFees: "Landing fees",
  parkingFees: "Parking fees",
};
export type AirportMetadata = Partial<
  Record<
    keyof typeof metadataLabels,
    {
      value: string;
      sourceName: string;
      sourceUrl: string;
      license: string;
      retrieved: string;
      asOf?: string;
    }
  >
>;
export interface Airport {
  runways?: Runway[];
  metadata?: AirportMetadata;
  id: number;
  ident: string;
  icao: string | null;
  gps: string | null;
  iata: string | null;
  local: string | null;
  name: string;
  lat: number;
  lon: number;
  elevationFt: number | null;
  municipality: string | null;
  region: string;
  country: string;
  type: string;
  runwayCount: number;
  commentCount: number;
  longestFt: number | null;
  surfaces: string[];
  lighted: boolean | null;
}
export interface Snapshot {
  meta: {
    schemaVersion: number;
    source: string;
    retrieved: string;
    count: number;
    byRegion: Record<string, number>;
    byType: Record<string, number>;
    inputs: { url: string; sha256: string }[];
  };
  airports: Airport[];
}
export interface Aircraft {
  id: string;
  name: string;
  category: string;
  knots: number;
  gph: number;
}
export const aircraft: Aircraft[] = [
  {
    id: "trainer",
    name: "Two-seat trainer",
    category: "Light single",
    knots: 100,
    gph: 6,
  },
  {
    id: "tourer",
    name: "Four-seat tourer",
    category: "Touring single",
    knots: 125,
    gph: 9,
  },
  {
    id: "cruiser",
    name: "Fast cruiser",
    category: "High-performance single",
    knots: 165,
    gph: 14,
  },
];
export const regionNames: Record<string, string> = {
  "US-SC": "South Carolina",
  "US-NC": "North Carolina",
  "US-GA": "Georgia",
  "US-TN": "Tennessee",
  "US-VA": "Virginia",
  "US-AL": "Alabama",
  "US-FL": "Florida",
  "US-KY": "Kentucky",
  "US-WV": "West Virginia",
  "US-MS": "Mississippi",
};
export const regionName = (code: string) => regionNames[code] ?? code;
export const primaryCode = (a: Airport) => a.icao ?? a.ident;
export const typeName = (type: string) => type.replaceAll("_", " ");
export function searchAirports(airports: Airport[], query: string) {
  const tokens = query.toLowerCase().trim().split(/\s+/);
  return airports.filter((a) => {
    const text = [
      a.ident,
      a.icao,
      a.iata,
      a.gps,
      a.local,
      a.name,
      a.municipality,
      a.region,
      regionName(a.region),
    ]
      .join(" ")
      .toLowerCase();
    return tokens.every((t) => text.includes(t));
  });
}
export function chooseDeparture(airports: Airport[], saved: string | null) {
  return (
    airports.find((a) => a.ident === saved) ??
    airports.find((a) => a.ident === "KLQK") ??
    airports[0]
  );
}
