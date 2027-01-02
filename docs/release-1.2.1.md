# AeroReach 1.2.1 release report

Local stabilization of [1.2.0](https://github.com/Diederichet/aeroreach/commit/f8d5ae68eb643003f5413105981d14448d9dabfa). The regional inventory, static Pages host, storage schema and flight equations are unchanged.

## Findings and fixes

- **Reproduction.** The featured study opened on the last grid cell, 180 minutes and $140. Overview and Insights now lead to the 150-minute, $120 alternative against 120 minutes and $100. Reset restores the assumptions. The heatmap fits the tested 390-pixel viewport and announces both coordinates and the output.
- **Counting.** The aircraft and sensitivity views treated case variants as different municipalities. Grouping by normalized name and region reduces the featured municipality counts from 650 and 915 to 649 and 914. All 25 airport counts and route measures match the original grid. A single compatible aircraft can no longer claim both shared and exclusive destinations.
- **Reliability.** Explorer flags invalid shared links, excessive reserves and pending edits. Worker handlers ignore obsolete replies. Saved inputs use shared validation, and incompatible local comparisons are protected from replacement. Currency labels and cost assumptions now distinguish user-entered charges from inventory observations.
- **Maintenance.** Updated Vitest to 4.1.12 to clear test dependency advisories. No runtime dependency was added. Destination Explorer and Trip Simulator remain large. Broad component decomposition was deferred to avoid changing working editor, storage and map behavior.

## Local verification

| Gate               |  Passed | Failed |
| ------------------ | ------: | -----: |
| Python pipeline    |       8 |      0 |
| Vitest             |      85 |      0 |
| Playwright desktop |      20 |      0 |
| Playwright mobile  |      20 |      0 |
| Total              | **133** |  **0** |

Lockfile install, formatting, ESLint, strict TypeScript, Vite production build and whitespace checks passed. npm audit reported zero known vulnerabilities. npm still warns about ESLint 9 support and transitive text-encoding deprecation. Local testing used Node 24, Python 3.13 and system Chromium 156 through Playwright. The compiled app ran under `/aeroreach/` with external tile requests blocked. Mobile tests emulate devices in Chromium. GitHub Actions and physical phones were outside this local check.

## Measurement

The 5 × 5 time and spending experiment repeated identical flights for each budget pair. The worker now rechecks limits on the same candidate estimates during that request. Changing a flight assumption still triggers fresh evaluations.

In headless Chromium 156.0.8078.79, load the production `#analysis/constraints` preset. Repost the same experiment and airport array to a fresh studies worker for each trial. Time worker creation through receipt of the reply with `performance.now()`, excluding page load and rendering. Discard one warm-up per build.

| Build               | Seven successive durations in ms  | Median |
| ------------------- | --------------------------------- | -----: |
| 1.2.0               | 516, 503, 494, 473, 519, 520, 498 | 503 ms |
| Stabilization build | 75, 80, 72, 91, 84, 95, 76        |  80 ms |

These are local measurements for one budget grid. Hardware, browser load and the selected parameters affect timing.

## Changed files and handoff

- **Simulation and storage** cover `src/domain/trip.ts`, `src/simulation/{discovery,intelligence,reach,sensitivity,trip}.ts` and `src/storage/{comparisons,trips}.ts`.
- **Interface** covers `src/styles.css` and `src/ui/{AircraftIntelligence,AircraftResults,DestinationExplorer,Insights,Overview,RegionalComparison,ScenarioAnalysis,Scenarios,SweepResults,TripSimulator}.tsx`.
- **Verification** covers `package.json`, `package-lock.json`, `tests/unit/{analysis,intelligence}.test.ts` and `tests/e2e/analysis.spec.ts`.
- **Documentation** covers README, changelog, aircraft comparison, architecture, methodology, roadmap, screenshots, this report and the [portfolio case study](portfolio-case-study.md). For the Astro portfolio, copy the case study with [desktop](analysis1440.png) and [mobile](analysis390.png) images together. Verify the public link after deployment.

## Limits and next steps

Sensitivity uses a single airport pair for trip outputs and a regional inventory for counts. Aircraft inputs include provisional values. Ground transport, live weather, automatic pricing and operational suitability remain outside scope.

**1.3** should review aircraft evidence, compare regions with common denominators, then validate multi-stop sensitivity before reconsidering coverage. **2.0** could use optional provider adapters, timestamped scenario snapshots and cancellable workers to evaluate ground legs, weather, prices and bounded route alternatives through the existing ledger. See the [implementation sequence and proposed architecture](roadmap.md).
