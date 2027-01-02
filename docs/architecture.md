# Architecture

AeroReach prepares airport data at build time and runs simulations in the browser. The only required runtime origin is a static file host. There is no server-side simulation or user account.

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
| [Storage](../src/storage/preferences.ts)                                         | Separate versioned browser keys retain departure, trip and profile snapshots, destination collections and aircraft comparisons. Storage is optional.                                                                |
| [UI](../src/ui) · [composition root](../src/App.tsx)                             | React controls session state, hash navigation, data loading/retry and dialogs. Leaflet owns projection and the viewport; Comparison and analysis charts load on demand.                                             |

## Runtime behavior

The [trip engine](../src/simulation/trip.ts) accepts an itinerary, a versioned [aircraft profile](../src/domain/profiles.ts), and an identifier-to-coordinate index. It has no dependency on React, storage, Leaflet, or the release snapshot. The [trip library](../src/storage/trips.ts) is separate from the departure preference and saves aircraft assumptions alongside each named itinerary. The [export adapter](../src/integrations/tripExport.ts) serializes the calculated ledger without recalculating display-rounded numbers.

The snapshot is fetched once per normal session and held in memory. No live CSV parsing or location permission is required. Name, city, state and code searches are case-insensitive. Lookup dialogs cap the rendered result list while querying the full inventory. Destination analysis runs in a dedicated browser worker after scenario submission. The main thread retains the completed rows for selection, table search, sorting, pagination and time-budget sensitivity. The worker caches comparison counts by aircraft until the scenario changes. Leaflet draws candidate dots on a canvas layer; selection changes update the segment and viewport without rebuilding the dots. Closed records remain inspectable through search but are not drawn as ordinary map pins. Map pins are decluttered by viewport grid; the complete dataset is never reduced by that visual decision.

Street tiles come directly from the standard OSM endpoint with visible attribution and normal HTTP caching/referrer behavior. The app does not ship, proxy, prefetch, or cache OSM tiles for offline use. Failure falls back to a checked-in Natural Earth regional context layer. That layer provides regional orientation, not street-level detail.

## Scale and release

The [Destination Intelligence assessment](destination-intelligence.md) measures schema-2 and schema-3 regional snapshots and the separately staged US candidate through the production worker and canvas map. Detail rows remain inline in the regional snapshot; no nationwide shard, new service or unmeasured index is shipped.

The present linear search and viewport filtering are appropriate for a regional snapshot. Retain the repository interface if measurement later justifies country/region partitioning or a spatial index. Archive matching source revisions before refreshing the release. The frontend and tests consume generated JSON rather than requiring live data. CI tests the compiled site under a non-root base URL before Pages publication.

## Reproducible studies

Opening Insights launches a dedicated [worker](../src/simulation/studies.worker.ts). The [study definitions](../src/simulation/studies.ts) call the same candidate selector and eligibility function as Destination Explorer. Wind gains and losses compare eligibility for each airport individually. Trip examples clone the input itinerary before editing. Loading a reach example encodes the versioned settings in the query string before the hash. Only the settings are shared, so counts can change when the snapshot or profiles change.

## Scenario analysis and saved trips

`#analysis` lazy-loads the experiment editor and chart components. A hash suffix such as `#analysis/constraints` restores a named study from [shared definitions](../src/simulation/investigations.ts). An edited experiment lives in the current page. The link opens the original assumptions. Reset restores them and submits a fresh sweep. The featured study selects 150 minutes and $120 against a baseline of 120 minutes and $100.

```mermaid
flowchart TD
  I[Insights presets] --> W[Studies worker]
  E[Baseline and range editor] --> W
  W --> S[Bounded grid and regional scan]
  S --> R[Destination Explorer evaluator]
  R --> T[Trip ledger and expenses]
  B[Break-even calculations] --> A[Aircraft comparison metrics]
  L[Two local trip snapshots] --> A
  A --> T
  W --> C[Charts and accessible tables]
  L --> X[Local comparison report]
  A --> X
```

- The worker accepts the original studies request, a regional investigation request or an explicit experiment. The editor validates grid size before dispatch. The worker repeats validation, checks the total candidate workload and caches identical input vectors for this run only. The origin and aircraft are fixed within a sweep. If the axes vary only time or spending limits, the worker evaluates the candidate inventory once without those limits, retaining failures and reserve violations. Each sample applies the same budget checks as Destination Explorer to a copy of the reasons. The cache lives for one request. A change to any flight or price input bypasses this optimization.
- Edits, cancellation and navigation terminate the obsolete worker. Each reply is associated with the submitted experiment object. A result can render only while that object still matches the current inputs. Metric selection and alternative selection reuse the returned samples.
- The [regional scan](../src/simulation/sensitivity.ts) calls the production reach evaluator. It keeps airport identifiers for set comparisons, counts municipal pairs and groups exclusions by reason. The regular grid returns summary rows, endpoint tests and baseline curves. It does not send an entire flight ledger per candidate to React.
- [Break-even calculations](../src/simulation/thresholds.ts) and [saved trip replays](../src/simulation/savedComparison.ts) involve bounded route calculations on the main thread. They reuse Aircraft Intelligence's itinerary metrics. Keeping each saved trip's billing basis avoids losing specified hours, activity costs and aircraft overrides. The application version can change independently of the compatible `trip-reach/1.1.0` engine identifier.
- Reports download locally. They include both complete trip snapshots, changed fields and the current airport metadata. Existing trip storage and comparison import formats are unchanged. The library checks comparison settings before saving or reopening. An unreadable or incompatible entry is preserved if a save would replace it. No service, account or external analysis endpoint is involved.
