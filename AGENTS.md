# AeroReach development conventions

## Scope and boundaries

Keep the application static and educational. Do not add a server, hosted database, account system, paid API, operational navigation features, or implied suitability decisions. Describe a planned feature in the roadmap rather than adding a control that does nothing.

Use strict TypeScript and React for presentation. Keep models and search in `src/domain`, spherical geometry in `src/geo`, cruise arithmetic in `src/simulation`, optional browser persistence in `src/storage`, and I/O adapters in `src/integrations`. Domain calculations must not import UI, Leaflet, pandas or browser APIs. Ingestion stays in `pipeline`. Keep UI labels explicit about units and currency.

## Data changes

- Change geography in the regions configuration, not in selection or simulation logic. Unknown region codes must continue to display/search by code. Handle an unavailable saved departure or the default departure.
- Join runway airport_ref to airport id, never adjacent rows, names or guessed ICAO codes. Missing fields are not zero or false. A runway must be explicitly non-closed before it contributes to aggregates.
- Retain provenance, retrieval date, input hashes, counts and schema version. Update models, dictionary and tests together on schema changes. Never silently replace a release dataset with a fixture.
- Refresh snapshot lock and snapshot together; replay to a second output and compare hashes. Commit the processed JSON, not raw CSVs, build products, credentials or virtual environments.
- Keep OSM attribution visible, browser caching/referrers intact and requests limited to interactive display. No tile scraping, prefetch, bulk download or offline tile packaging. The offline atlas is independent public-domain vector data.

## Tests and releases

Capture the existing interactive-study results before changing profile defaults or simulation arithmetic. Reconcile time, distance, fuel and USD against individual ledger entries using independent hand-calculated fixtures. Charge intermediate startup to the departing leg, and check arrival reserves before purchases. Keep evidence specific to the field and variant; preserve historical itinerary snapshots when migrating storage.

Run the README quality gates before release. Test geometry/engine changes in Vitest, ingestion changes with Python unittest and interactive workflows on desktop and mobile in Playwright. E2E tests must not need a third-party tile service. Tests tied to the southeastern release inventory should be updated intentionally if the release scope changes.

Use native buttons, links, selects and dialogs; preserve visible focus, text alternatives to the map, mobile navigation and table alternatives to charts. Test production output under a repository base path, not only the Vite dev server. Keep docs and the visible safety statement current. Never claim a deployment was published without verification.
