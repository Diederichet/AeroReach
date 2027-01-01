# Airport snapshot · schema 3

The root contains `meta` and an `airports` array sorted by OurAirports ident. Source metadata is shared by every record rather than repeated. Coordinates are decimal degrees; lengths and elevations are feet.

| Field                  | Source or transformation                                                                  | Missing representation                                                             |
| ---------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| id                     | OurAirports numeric airport primary key                                                   | Required, unique                                                                   |
| ident                  | Original source identifier; not necessarily ICAO                                          | Required, unique                                                                   |
| icao, gps, iata, local | icao_code, gps_code, iata_code, local_code respectively; no cross-filling                 | null                                                                               |
| name, type             | Facility name and source classification, including closed                                 | Required                                                                           |
| lat, lon               | latitude_deg, longitude_deg within [-90,90] and [-180,180]                                | Required, finite                                                                   |
| elevationFt            | Source elevation_ft; zero and negative elevations are valid                               | null                                                                               |
| municipality           | Source municipality, not a reverse geocode                                                | null                                                                               |
| country, region        | iso_country and iso_region; source codes retained for expansion                           | Required                                                                           |
| commentCount           | Number of published OurAirports comment records with airportRef equal to this airport ID. | 0 means no matching comments, not no visitors or flights.                          |
| runwayCount            | Count of matching runway rows explicitly marked closed = 0                                | 0 means no qualifying **records**                                                  |
| longestFt              | Maximum reported length_ft among those rows                                               | null if no qualifying length                                                       |
| surfaces               | Sorted unique nonblank surface strings from those rows                                    | [] means no reported surface                                                       |
| lighted                | true if any qualifying runway reports 1; false if at least one qualifies and all report 0 | null if no qualifying runway, or incomplete reporting with no positive observation |

No per-airport values for fuel availability, public access, operating hours or suitability are collected. These are explicitly listed as uncollected in release metadata and shown as unknown in airport details.

Schema 3 additionally requires `runways`, sorted by numeric source runway ID. Rows include closed and closure-unknown records. Each record carries numeric `id`, nullable source end identifiers `leIdent`/`heIdent`, nullable integer `lengthFt`/`widthFt`, nullable `surface` text and nullable boolean `lighted`/`closed`. End identifiers are strings (preserve leading zeroes). An empty array means no matching records, not that no runway exists. A schema-2 snapshot can still be viewed; absence of individual detail means unavailable. Only `closed === false` participates in aggregate or same-runway filtering.

Optional `metadata` keys are `publicUse`, `fuelTypes`, `fbo`, `website`, `transport`, `hours`, `landingFees` and `parkingFees`. Each reported entry has a textual `value`, `sourceName`, `sourceUrl`, `license`, ISO `retrieved` date and optionally an ISO `asOf` date. Fee values must identify currency and basis; hours must identify time basis. Retrieval is not a guarantee of freshness. Absence means unknown. No supplemental provider was integrated or service values populated in this release. Do not treat OurAirports classifications, comments, runway observations or unverified links as evidence of services. Metadata does not populate scenario fees.

| Metadata                                            | Meaning                                                                                     |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| schemaVersion, source, retrieved                    | Integer contract version; OurAirports; UTC date the input CSVs were retrieved (YYYY-MM-DD). |
| inputs                                              | Source URLs and SHA-256 hashes of the exact CSV bytes.                                      |
| regions, count                                      | Configured region codes (empty means global); number of emitted airport records.            |
| byRegion, byType                                    | Counts by actual source region and type.                                                    |
| inputAirportRows, inputRunwayRows, inputCommentRows | Global source row counts before filtering.                                                  |
| matchedCommentRows                                  | Number of comment records linked to the selected airports.                                  |
| matchedRunwayRows                                   | Runways matching selected airport IDs, before closure filtering.                            |
| missingElevation, withoutReportedLength             | Emitted airports missing an elevation or qualifying runway length.                          |
| notCollected                                        | Attributes deliberately outside the source contract.                                        |

UI identifiers prefer reported ICAO then source ident for display; original fields remain visible in the detail dialog. Changing that label never changes the join key.

## Browser trip library (independent of the airport snapshot)

Version 2 stores `profiles` and named `trips` under `aeroreach.trip-library.v2`. Each trip includes its aircraft snapshot, not just a profile ID. Version 1 remains readable at its original key. In the aircraft contract, `climbFpm` and `descentFpm` are separate positive magnitudes in feet per minute; legacy snapshots receive 500 for both. `evidence` uses the same keys as the numeric performance fields. Each entry identifies its status, aircraft variant, conditions, source URL, revision and one-based PDF page where known. Missing citation details are null, not inferred.

In trip results, `takeoffMs` and `arrivalMs` are UTC epoch milliseconds at the boundaries of airborne time. Leg `dwellMin` is engine-off time at that destination. Leg `endGal` is the US gallons remaining before the following leg's startup. See the [audit and reconciliation](methodology.md#trip-intelligence-audit-and-study-baseline) for examples.

The optional `economics` object stores the cost model, hourly USD rate, billing basis, specified hours and traveler count. Missing economics means fuel-only, one traveler, no hourly charge. Stops may carry a turnaround preset name, numeric fee amounts (USD), and a wet-rental fuel reimbursement (USD); their individual activity minutes remain authoritative. Saved entries have optional ISO modification timestamps; older entries are not assigned invented dates.

Portable scenario JSON v2 contains a name, trip and profile snapshot. The results export also includes the calculated ledger and expense report. Import validates and recalculates instead of trusting exported totals. Compatible v1 exports remain readable. CSV records UTC events; the final event of each leg carries its trip-cost allocation so the column can be summed without counting that charge twice.

The independent [time-zone index](../public/data/timezones.json) maps latitude/longitude pairs to IANA zone identifiers. Its metadata records the source, package version, date, airport coverage, boundary input hashes and inventory hash. Rebuild with `node pipeline/timezones.mjs`; supply an output filename to replay to a second location. No airport record or original inventory checksum is modified.
