# Changelog

## 1.2.1 — Stability and release quality

- Linked the time and spending study from Overview and Insights. The study opens at 150 minutes and $120, includes a reset and presents the full 5 × 5 grid on a 390-pixel screen.
- Reused candidate estimates in time and spending sweeps. Other changes still trigger fresh simulations. Guarded worker replies and clarified when Explorer results reflect previously applied settings.
- Aligned municipality grouping with Destination Explorer. Case variants within a region count once. The featured baseline and alternative now report 649 and 914 municipalities. Airport counts and flight calculations are unchanged.
- Required two compatible aircraft before reporting shared and exclusive destinations. Improved empty states, currency display, validation of stored inputs and protection of damaged comparison entries.
- Updated the development test runner to resolve dependency advisories. Refreshed the [case study](docs/portfolio-case-study.md), screenshots and cost documentation. See the [release report](docs/release-1.2.1.md).

## 1.2.0 — Aircraft Intelligence and scenario analysis

- Added comparisons across two to seven profiles with fuel and reserve policies, itinerary and accessibility metrics, time and cost tradeoffs, saved comparisons and a preserved cruise-only baseline.
- Added one- and two-variable sweeps across 15 inputs, cancellable worker calculations, accessible curves, heatmaps, tornado diagrams and trip tradeoff charts.
- Added bounded break-even analysis for distance, incremental cost, fuel price, turnaround, time budget and starting fuel.
- Added side-by-side comparison of saved itineraries with changed assumptions and a local JSON report containing both trip inputs.
- Extended Insights with six reproducible regional studies and editable examples. Updated the methodology, architecture, screenshots and portfolio case study. Existing airport data, storage formats and engine compatibility are unchanged.

## 1.1.0 — Destination Intelligence

- Added synchronized discovery cards, map and table views, editable time bands, cost and reserve-margin filters and local tagged destination collections.
- Added multi-origin worker comparisons, accessible geographic and time-band summaries, a four-origin case study and a reproducible worker benchmark. Existing saved itineraries and aircraft profiles retain their storage formats.

- Preserved the southeastern inventory while adding source-level runway detail, optional same-runway filtering and an attributed metadata contract.
- Added staged snapshot validation, ID-based JSON/Markdown comparison, checked release replay and a reproducible regional-versus-US assessment.

## 1.0.0 — Trip Intelligence

- Added stop insertion, duplication, drag ordering and button alternatives. Each stop shows its modeled distance, airborne and dwell time, fuel burn and cost.
- Added editable turnaround assumptions and four deterministic trips. Presets do not book services, buy fuel or set airport fees.
- Added fuel-only, wet rental, dry rental and non-fuel operating-cost scenarios, separate cash and consumption reports, per-stop fees, reimbursements and per-traveler, destination and distance metrics.
- Added coordinate-based local timeline clocks, expense and activity breakdowns, print summaries and portable JSON scenarios. CSV remains chronological and includes one trip-cost allocation per leg.
- Added local library search, named copies, rename, confirmed deletion and modification timestamps. Older entries remain readable; unknown modification dates remain unknown.
- Preserved the audited flight arithmetic, study baselines, airport inventory, repository base path and portfolio integration.
