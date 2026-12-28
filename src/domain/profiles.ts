export const performanceFields = {
  climbFpm: "Modeled climb rate (ft/min)",
  descentFpm: "Modeled descent rate (ft/min)",
  cruiseKt: "Cruise TAS (kt)",
  cruiseGph: "Cruise burn (US gal/h)",
  climbKt: "Climb TAS (kt)",
  climbGph: "Climb burn (US gal/h)",
  descentKt: "Descent TAS (kt)",
  descentGph: "Descent burn (US gal/h)",
  capacity: "Usable capacity (US gal)",
  groundGph: "Ground burn (US gal/h)",
  heightFt: "Cruise height above modeled field (ft)",
};
export type PerformanceField = keyof typeof performanceFields;
export const fieldKeys = Object.keys(performanceFields) as PerformanceField[];
export interface Evidence {
  status:
    | "Manufacturer documentation"
    | "Performance table"
    | "Provisional assumption"
    | "User override";
  variant: string;
  conditions: string;
  url: string | null;
  revision: string | null;
  page: number | null;
}
export type Profile = Record<PerformanceField, number> & {
  version: 2;
  evidence: Record<PerformanceField, Evidence>;
  id: string;
  baseId: string;
  manufacturer: string;
  model: string;
  variant: string;
  source: string;
  cruiseReference?: string;
  verification: string;
  assumptions: string;
  notes: string;
};
function profile(
  manufacturer: string,
  model: string,
  variant: string,
  performance: Record<
    Exclude<PerformanceField, "heightFt" | "climbFpm" | "descentFpm">,
    number
  >,
  source: string,
  verified = false,
  cruiseChart?: { url: string; conditions: string },
): Profile {
  const evidence = {} as Profile["evidence"];
  const variantName = [manufacturer, model, variant].join(" ");
  const capacityEditions: Record<string, string> = {
    "152": "1978 model handbook; revision not identified",
    "PA-28-181": "VB-1611, issued July 12, 1995; page revision not identified",
    "PA-28R-201":
      "VB-870, issued December 21, 1976; page revision not identified",
  };
  for (const field of fieldKeys) {
    const chart =
      field === "cruiseKt" || field === "cruiseGph" ? cruiseChart : undefined;
    const url =
      chart?.url ?? (field === "capacity" && verified ? source : null);
    const page = url?.match(/#page=(\d+)/);
    evidence[field] = {
      status: chart
        ? "Performance table"
        : url
          ? "Manufacturer documentation"
          : "Provisional assumption",
      variant: variantName,
      conditions:
        chart?.conditions ??
        (url
          ? "Published usable volume for the indicated tank configuration."
          : "Constant educational scenario input; not a verified performance point."),
      url,
      revision:
        chart && model === "182T"
          ? "Revision 1, 20 December 2007"
          : field === "capacity" && url
            ? (capacityEditions[model] ?? null)
            : null,
      page: page ? Number(page[1]) : null,
    };
  }
  return {
    version: 2,
    evidence,
    climbFpm: 500,
    descentFpm: 500,
    id: model,
    baseId: model,
    manufacturer,
    model,
    variant,
    ...performance,
    heightFt: 3000,
    source,
    cruiseReference: cruiseChart?.url,
    verification: cruiseChart
      ? "Capacity and one cruise chart point sourced; remaining performance inputs provisional."
      : verified
        ? "Usable capacity sourced; all other values provisional."
        : "Provisional simulation values; reference identifies model only.",
    assumptions:
      (cruiseChart
        ? cruiseChart.conditions +
          " Held constant even when scenario height changes. "
        : "") +
      "Constant phase speeds and fuel flows; level reference fields. Modeled height is not terrain clearance.",
    notes:
      "No weight, temperature, mixture, power-setting or serial-number corrections.",
  };
}
export const profiles = [
  profile(
    "Cessna",
    "152",
    "1978 standard tanks",
    {
      cruiseKt: 100,
      cruiseGph: 6,
      climbKt: 70,
      climbGph: 8,
      descentKt: 95,
      descentGph: 5,
      capacity: 24.5,
      groundGph: 1.5,
    },
    "https://aeroclubcastellon.com/wp-content/uploads/2024/03/1978-Pilots-Operating-Handbook-Cessna-152.pdf#page=21",
    true,
  ),
  profile(
    "Cessna",
    "172S",
    "Skyhawk",
    {
      cruiseKt: 114,
      cruiseGph: 9,
      climbKt: 80,
      climbGph: 12,
      descentKt: 105,
      descentGph: 7,
      capacity: 53,
      groundGph: 2,
    },
    "https://cessna.txtav.com/en/piston/cessna-skyhawk",
    true,
    {
      url: "https://static1.squarespace.com/static/64c6ade7a8ff677c507906eb/t/65fc58f1c5ebc46d60471762/1711036662930/172S%2BPOH.pdf#page=131",
      conditions:
        "Cruise chart point: 6,000 ft pressure altitude, standard temperature, 2,500 RPM, 65% BHP.",
    },
  ),
  profile(
    "Cessna",
    "182T",
    "Skylane",
    {
      cruiseKt: 135,
      cruiseGph: 12.5,
      climbKt: 90,
      climbGph: 18,
      descentKt: 125,
      descentGph: 10,
      capacity: 87,
      groundGph: 3,
    },
    "https://cessna.txtav.com/en/piston/cessna-skylane",
    true,
    {
      url: "https://www.aeroelectric.com/Reference_Docs/Cessna/cessna-poh/Cessna_182_C182T_2007_NavIII-G1000%2BGFC700_POH-PIM_fromCessna.pdf#page=174",
      conditions:
        "Cruise chart point: 4,000 ft pressure altitude, standard temperature, 2,400 RPM, 22 inHg, 72% MCP.",
    },
  ),
  profile(
    "Piper",
    "PA-28-140",
    "Cherokee",
    {
      cruiseKt: 100,
      cruiseGph: 8,
      climbKt: 75,
      climbGph: 10,
      descentKt: 95,
      descentGph: 6,
      capacity: 48,
      groundGph: 2,
    },
    "https://data.ntsb.gov/Docket/Document/docBLOB?FileExtension=pdf&FileName=753-586+Service+Manual-Rel.pdf&ID=19254847#page=56",
  ),
  profile(
    "Piper",
    "PA-28-181",
    "Archer III",
    {
      cruiseKt: 115,
      cruiseGph: 10,
      climbKt: 80,
      climbGph: 13,
      descentKt: 105,
      descentGph: 7,
      capacity: 48,
      groundGph: 2,
    },
    "https://prcfi.com/wp-content/uploads/2025/01/Piper-Archer-III-PA-28-181-POH.pdf#page=153",
    true,
  ),
  profile(
    "Piper",
    "PA-28R-201",
    "Arrow III",
    {
      cruiseKt: 130,
      cruiseGph: 11,
      climbKt: 90,
      climbGph: 14,
      descentKt: 120,
      descentGph: 8,
      capacity: 72,
      groundGph: 2,
    },
    "https://www.hanscomaeroclub.com/wp-content/uploads/2024/04/Piper-Arrow-III-Pilots-Operating-Handbook.pdf#page=33",
    true,
  ),
  profile(
    "Cirrus",
    "SR22",
    "2025 G7 normally aspirated",
    {
      cruiseKt: 165,
      cruiseGph: 17,
      climbKt: 105,
      climbGph: 23,
      descentKt: 145,
      descentGph: 12,
      capacity: 92,
      groundGph: 3,
    },
    "https://cirrusaircraft.com/wp-content/uploads/2024/01/International_SR22_PriceList_2025_G7.pdf#page=4",
  ),
];
export function overridden(
  p: Profile,
  key: PerformanceField,
  value: number,
): Profile {
  return {
    ...p,
    [key]: value,
    evidence: {
      ...p.evidence,
      [key]: {
        status: "User override",
        variant: [p.manufacturer, p.model, p.variant].join(" "),
        conditions: "Entered scenario value, not independently verified.",
        revision: null,
        page: null,
        url: null,
      },
    },
  };
}
export function validProfile(p: Profile) {
  return (
    p?.version === 2 &&
    [
      p.id,
      p.baseId,
      p.model,
      p.manufacturer,
      p.variant,
      p.source,
      p.verification,
      p.assumptions,
      p.notes,
    ].every((x) => typeof x === "string" && x.trim()) &&
    /^https?:\/\//.test(p.source) &&
    (p.cruiseReference === undefined ||
      (typeof p.cruiseReference === "string" &&
        /^https?:\/\//.test(p.cruiseReference))) &&
    fieldKeys.every((key) => {
      const n = p[key],
        evidence = p.evidence?.[key];
      return (
        evidence &&
        [
          "User override",
          "Provisional assumption",
          "Manufacturer documentation",
          "Performance table",
        ].includes(evidence.status) &&
        typeof evidence.variant === "string" &&
        typeof evidence.conditions === "string" &&
        (evidence.revision === null || typeof evidence.revision === "string") &&
        (evidence.page === null || Number.isInteger(evidence.page)) &&
        (evidence.url === null ||
          (typeof evidence.url === "string" &&
            /^https?:\/\//.test(evidence.url))) &&
        Number.isFinite(n) &&
        (key === "heightFt" || key === "groundGph" ? n >= 0 : n > 0)
      );
    })
  );
}
