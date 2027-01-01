# Architecture

AeroReach separates the **build-time data plane** from the **browser application**. The only required runtime origin is a static file host. There is no server-side simulation or user account.

```text
OurAirports CSVs → pandas validation / regional filter / runway and comment aggregation
                     → one versioned JSON snapshot (records + release metadata)
                     → static repository adapter → React workspace
                                                     ├─ airport detail / map
                                                     ├─ great-circle geometry
                                                     │    ├─ cruise baseline → legacy explorer / comparison
                                                     │    └─ trip engine → trip ledger / destination analysis worker
                                                     └─ local departure, aircraft and itinerary storage
```

| Boundary                                                                         | Role                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Pipeline](../pipeline/build.py)                                                 | Reads live, pinned, or local CSVs; validates identifiers, required values and coordinates; scopes airports; groups runway records by airport_ref; publishes by atomic replacement only after successful validation. |
| [Domain](../src/domain/models.ts)                                                | Airport, snapshot and aircraft contracts, search, region labels and departure fallback. No React or browser dependency.                                                                                             |
| [Geometry](../src/geo/distance.ts) · [simulation](../src/simulation/estimate.ts) | Pure functions with explicit units. Geographic reach is computed separately from aircraft assumptions.                                                                                                              |
| [Integrations](../src/integrations/catalog.ts)                                   | Abortable static repository contract and OSM tile provider configuration. Snapshot metadata and records share a file so releases cannot accidentally mix during loading.                                            |
| [Storage](../src/storage/preferences.ts)                                         | Optional versioned local-storage key; stores departure ident only. Storage failure is nonfatal.                                                                                                                     |
| [UI](../src/ui) · [composition root](../src/App.tsx)                             | React controls session state, hash navigation, data loading/retry and dialogs. Leaflet owns projection and the viewport; Recharts loads on demand for the comparison view.                                          |

## Runtime behavior

The [trip engine](../src/simulation/trip.ts) accepts an itinerary, a versioned [aircraft profile](../src/domain/profiles.ts), and an identifier-to-coordinate index. It has no dependency on React, storage, Leaflet, or the release snapshot. The [trip library](../src/storage/trips.ts) is separate from the departure preference and saves aircraft assumptions alongside each named itinerary. The [export adapter](../src/integrations/tripExport.ts) serializes the calculated ledger without recalculating display-rounded numbers.

The snapshot is fetched once per normal session and held in memory. No live CSV parsing or location permission is required. Name, city, state and code searches are case-insensitive. Lookup dialogs cap the rendered result list while querying the full inventory. Destination analysis runs in a dedicated browser worker after scenario submission. The main thread retains the completed rows for selection, table search, sorting, pagination and time-budget sensitivity. The worker caches comparison counts by aircraft until the scenario changes. Leaflet draws candidate dots on a canvas layer; selection changes update the segment and viewport without rebuilding the dots. Closed records remain inspectable through search but are not drawn as ordinary map pins. Map pins are decluttered by viewport grid; the complete dataset is never reduced by that visual decision.

Street tiles come directly from the standard OSM endpoint with visible attribution and normal HTTP caching/referrer behavior. The app does not ship, proxy, prefetch, or cache OSM tiles for offline use. Failure falls back to a checked-in Natural Earth regional context layer. That layer provides regional orientation, not street-level detail.

## Scale and release

The [Destination Intelligence assessment](destination-intelligence.md) measures schema-2 and schema-3 regional snapshots and the separately staged US candidate through the production worker and canvas map. Detail rows remain inline in the regional snapshot; no nationwide shard, new service or unmeasured index is shipped.

The present linear search and viewport filtering are appropriate for a regional snapshot. Retain the repository interface if measurement later justifies country/region partitioning or a spatial index. Archive matching source revisions before refreshing the release. The frontend and tests consume generated JSON rather than requiring live data. CI tests the compiled site under a non-root base URL before Pages publication.

## Reproducible studies

Opening Insights launches a dedicated [worker](../src/simulation/studies.worker.ts). The [study definitions](../src/simulation/studies.ts) call the same candidate selector and eligibility function as Destination Explorer. Wind gains and losses compare eligibility for each airport individually. Trip examples clone the input itinerary before editing. Loading a reach example encodes the versioned settings in the query string before the hash. Only the settings are shared, so counts can change when the snapshot or profiles change.
