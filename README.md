# AeroReach 1.2.1 · Aircraft Intelligence and scenario analysis

**How much of the Southeast can a traveler reach in three hours?** A circle drawn from cruise speed ignores the time spent on the ground, fuel needed to climb and the effect of wind on each route. AeroReach evaluates individual airports, explains exclusions and lets visitors audit a selected trip down to the minute and gallon.

An educational browser simulator for exploring tradeoffs in regional travel. **Never use it for flight planning or navigation.**

![AeroReach desktop workspace showing the regional atlas, coverage and departure airport](docs/overview1440.png)

## What changes when two limits move together?

From Greenville Downtown, the model admits **973 airports** with 120 minutes and $100. Raising the spending cap to $120 alone adds none. Adding 30 minutes alone admits 37 more. Changing both limits adds **376**.

[Run the time and spending study](https://ethandiederich.dev/aeroreach/#analysis/constraints) or choose **What changes with 30 more minutes or $20?** on Overview. Choose **Jump to results**. The highlighted cell compares 150 minutes and $120 with the original 120 minutes and $100. At 150 minutes, the extra $20 alone adds **339** airports. Select a heatmap cell to see how many airports and municipalities qualify, then change the output to inspect a single trip to Athens. The experiment uses a Cessna 172S in calm air with 24 US gal aboard, 4 in reserve, fuel at $6/US gal and no rental charge.

[Portfolio case study](docs/portfolio-case-study.md) · [Reproduce all six investigations](docs/methodology.md#reproducing-the-six-investigations) · [Architecture](docs/architecture.md#scenario-analysis-and-saved-trips)

![Sensitivity heatmap of time and spending limits with a baseline comparison](docs/analysis1440.png)

**Scenario analysis** supports 15 inputs. Change one for a curve or two for a heatmap. Compare endpoint effects, inspect individual results and trace incomplete calculations. **Break-even** checks six thresholds and tradeoffs, including fuel price parity and the distance needed to save time. **Saved trips** compares two full itineraries and exports their inputs, changes and results as JSON.

The six investigations cover airport choices per budget hour and dollar at different speeds, engine-off turnaround, directional wind, overlapping limits, the starting-fuel plateau and changing departures. Open a study to run the scenario with your own assumptions.

<details><summary>See the six-study workspace</summary>

![Analytical studies of speed, turnaround, wind and budget constraints](docs/research1440.png)

</details>

## Start with a question

Open **Insights** and load a travel example. Change one input, then compare the updated result with the original study. Save any existing itinerary before switching examples.

| Question                                                        | Result from the bundled snapshot                                                                                                                     | Interpretation                                                                     |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Which airports fit three hours from Greenville Downtown (KGMU)? | The Cessna 172S qualifies at 1,349 of 2,791 other fixed-wing airports.                                                                               | A time contour alone overstates the options when fuel is limited.                  |
| Does one extra knot help?                                       | The Piper Archer III reaches 1,196. To Athens (KAHN), it saves about 15 seconds but burns $3.19 more fuel.                                           | At the same starting quantity, higher fuel flow outweighs a small speed advantage. |
| What does a three-leg loop cost?                                | Greenville → Columbia Metropolitan (KCAE) → Athens → Greenville takes 200.7 minutes and consumes $138.91 of fuel.                                    | The final leg draws on what remains after both outbound legs and taxi events.      |
| What changes in a 25 kt wind from the west?                     | The 172S loses 188 destinations and gains 97. The Athens leg takes 7.8 more minutes.                                                                 | A net decline of 91 conceals changes in both directions.                           |
| How much time is spent outside the air?                         | Ground time accounts for 27.1% of the direct Athens trip. Changing both loop visits from 10 to 40 minutes raises the loop share from 27.4% to 44.1%. | Engine-off visits add an hour without increasing fuel consumption.                 |

**Reproduce the analysis.** Run `npm test -- studies` or open `#insights`. The [study definitions](src/simulation/studies.ts) use the production engine and [aircraft profiles](src/domain/profiles.ts). Direct trips use 24 US gal aboard, a 4 US gal reserve, $6/US gal, 10 ground engine minutes per leg, 5 final minutes, no preflight and calm air unless specified. The loop starts with 36 US gal, no purchases and two 10-minute visits by default. For these five examples the accessibility budget is 180 elapsed minutes one way. Counts exclude the origin and include no runway, surface or cost filter. Ground share is (elapsed − airborne) / elapsed. Differences use unrounded values.

![Insights showing the denominator and aircraft comparison](docs/insights1440.png)

<details>
<summary>Mobile screenshots</summary>

<img src="docs/overview390.png" width="310" alt="Overview and airport search on mobile"> <img src="docs/insights390.png" width="310" alt="Mobile study with assumptions and a link to the editable example"> <img src="docs/curve390.png" width="310" alt="Mobile cruise-speed sensitivity curve and baseline comparison">

</details>

## Explore the app

**Discover destinations.** Open Destination explorer, apply a scenario and switch between the airport table, geographic map and discovery cards. Cards show alternative airports by reported municipality and state, not road access or a final travel destination. Adjust time bands in minutes, inspect rejected rows, or bookmark an airport in a named local collection. Notes and tags are manually assigned. Append a bookmark to the current itinerary or start a new trip with the applied scenario.

**Compare departures.** The [four-origin case study](docs/destination-intelligence.md#four-departure-accessibility-study) holds aircraft, budget, fuel and cost assumptions fixed. All four departures share 1,266 qualifying airports out of a common universe of 2,788. The on-demand worker shows counts, percentages, median costs and times, cumulative budgets, and airport IDs unique to each origin.

![Desktop discovery cards grouped by reported municipality](docs/discovery1440.png)

<details><summary>Mobile discovery cards</summary><img src="docs/discovery390.png" width="310" alt="Filtered destination cards on a narrow screen"></details>

- **Overview** searches by code, city, airport or state. Zoom to reveal smaller facilities, inspect runway reporting and choose a departure. The map falls back to a bundled atlas when street tiles fail.
- **Destination explorer** evaluates time, reserve, cost and runway constraints. Apply a scenario to update its shareable URL. Sorting precedes pagination. Search, status and time-band filters narrow the displayed records and summary. The wind and aircraft checks retain the full scenario. Select a dot or row to transfer that route to the simulator.
- **Trip simulator** builds a multi-stop itinerary with per-leg estimates, drag handles and keyboard-accessible move buttons. Adjust individual activities, purchases, prices and fees. Compare fuel-only, wet rental, dry rental or non-fuel operating costs; the expense report distinguishes consumed fuel from cash spent. Save, search, copy, rename, delete, import or export trips locally. Print the scenario summary or export the ledger.
- **Aircraft comparison** opens Aircraft Intelligence. Compare a shared itinerary, a common accessibility budget or one aircraft under different assumptions. A separate simplified mode reproduces the three cruise-only estimates. See [comparison policies, metrics and reproducibility](docs/aircraft-intelligence.md). **Aircraft library** and **Methodology & sources** explain the inputs and their limitations.

## Architecture and technology

![Lunch trip in the desktop simulator](docs/trip1440.png)

<details><summary>Mobile trip editor</summary><img src="docs/trip390.png" width="310" alt="Lunch trip summary and itinerary controls on a narrow screen"></details>

### Reproduce a travel scenario

Open **Trip simulator → Load example**. All four examples use the 172S, 40 US gal starting fuel, USD 6/US gal illustrative prices, calm wind, zero fees, and a fixed UTC start of 2026-11-01 02:00. Loading an example replaces the open draft, not a saved entry.

| Example             | Route                     | What to inspect                                                                                                   |
| ------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Short local flight  | KGMU → KLQK               | Airborne time versus total airport-to-airport elapsed time.                                                       |
| Lunch trip          | KGMU → KAHN → KGMU        | A 60-minute visit incurs no engine fuel.                                                                          |
| Multi-stop circuit  | KGMU → KAHN → KCAE → KGMU | Reorder stops and compare each outbound fuel balance.                                                             |
| Overnight itinerary | KGMU → KAHN → KGMU        | A 720-minute parking allowance crosses the autumn clock change. Select a local timeline clock to see the offsets. |

Turnaround presets change time allowances only. Even the fuel-stop preset buys no fuel unless a purchase is explicitly configured. No preset asserts services exist. Rates and fees are user inputs, not airport quotes.

```mermaid
flowchart LR
  A[OurAirports CSVs] --> B[Python and pandas validation]
  B --> C[Versioned airport JSON]
  C --> D[Static catalog adapter]
  D --> E[React and TypeScript workspace]
  E --> F[Explorer, comparison and studies workers]
  F --> J[Bounded scenario sweeps]
  J --> G
  E --> K[Break-even and saved trip comparisons]
  K --> G
  F --> G[Geometry and trip engine]
  E --> G
  E --> H[Leaflet maps and Recharts]
  E --> I[Browser storage and CSV or JSON exports]
```

Vite bundles static files. Workers keep inventory scans off the interface thread. The same pure TypeScript functions calculate individual itineraries and regional totals. This makes each aggregate traceable to the underlying records. See [architecture](docs/architecture.md).

### Data engineering

The [pandas pipeline](pipeline/build.py) filters [OurAirports](https://ourairports.com/data/) by [ISO region](pipeline/regions.json) and joins runways and comments on numeric airport ID. Duplicate keys and invalid coordinates fail validation. Only runway rows explicitly marked non-closed contribute to aggregates. Missing values stay unknown. Discussion counts omit names and text and measure discussion volume only.

The [snapshot](public/data/airports.json) includes 5,516 facilities in 10 states, including closed facilities and heliports. Its metadata records source URLs, retrieval date, SHA-256 hashes and counts. Review the [data dictionary](docs/data-dictionary.md) before changing the schema. Reproduce the locked inputs with `python pipeline/build.py --replay --output /tmp/aeroreach.json` and compare the output with the bundled file. Refresh the lock and data together only after reviewing differences.

### Simulation methodology

Great-circle distance and initial bearing define each leg. The model resolves wind along and across the track, allocates climb and descent before cruise, and scales transitions on short legs. Each event consumes its duration in hours times its phase fuel flow. The engine checks arrival reserves before purchases. The ledger separates consumption value from refueling cash payments. See the [equations, checks and cartography sources](docs/methodology.md).

### Limitations

These are conditional estimates for a regional snapshot. Aircraft inputs include provisional assumptions. Trip Simulator accepts user-entered airport fees, fuel prices and rental or operating rates. The inventory supplies no automatic price or service quotes. Sensitivity experiments use one departure and one selected destination for trip measures, with separate one-way flights across the regional inventory for counts. The model omits ground transportation, live weather, terrain clearance, airspace, airport access, runway performance, fuel availability, weight and balance and maintenance scheduling. Unobserved destinations remain unevaluated. Street tiles use [OpenStreetMap](https://www.openstreetmap.org/copyright) for interactive display. The regional atlas uses [Natural Earth](https://www.naturalearthdata.com/). The cropped [Blue Mountains banner](https://commons.wikimedia.org/wiki/File:Views_of_the_Blue_Mountains.jpg) by Thomas Kirchel is licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Local development

**Destination Intelligence:** Airport details distinguish individual runway observations from airport aggregates. The explorer can require length and surface to match on one explicitly non-closed runway. The regional inventory remains the default. See the [candidate review workflow, benchmark results and US expansion procedure](docs/destination-intelligence.md) and [schema dictionary](docs/data-dictionary.md). Live downloads build staging candidates; they never promote a release on download success.

Use Node.js 22.14+ and npm. From the repository root run the following commands. The bundled dataset requires no backend, key or Python runtime.

```sh
npm ci
npm run dev
```

Open the address printed by Vite. Development serves at the root. To test the release, run `npm run build` then `npm run preview` and open the printed URL ending in `/aeroreach/`.

## Verification

Use Python 3.13 for ingestion tests. The commands below assume a POSIX shell.

```sh
python3.13 -m venv .venv
source .venv/bin/activate
python -m pip install -r pipeline/requirements.txt
python -m unittest discover -s pipeline
npm audit
npm run format:check
npm run lint
npm test
npm run build
npx playwright install --with-deps chromium
npm run test:e2e
```

Vitest covers calculations and data contracts. Playwright starts the compiled preview under the project path and exercises desktop and mobile Chromium with external street tiles blocked.

Release verification covers 85 TypeScript unit tests, 8 Python pipeline tests and 40 desktop/mobile Chromium cases, plus formatting, linting, strict type checking and the production build. The [audit baseline and hand reconciliation](docs/methodology.md#trip-intelligence-audit-and-study-baseline) document the original studies. The [expense model](docs/methodology.md#trip-expenses-cash-and-clocks) explains the difference between consumption and cash.

## GitHub Pages deployment

Target URL: `https://ethandiederich.dev/aeroreach/`. This project deploys independently of the Astro portfolio.

1. Verify the repository name is exactly **aeroreach** in GitHub Settings → General. If it is still **AeroReach**, coordinate the case change with the owner and update existing links. GitHub Pages paths are case-sensitive. The old URL may stop working.
2. In Settings → Pages select **GitHub Actions**. Leave the project custom domain empty. The owner site supplies the domain. Keep its DNS, CNAME and workflow unchanged.
3. Merge to `main` or manually dispatch [Verify and publish AeroReach](.github/workflows/pages.yml) from `main`. Pull requests run checks only. The workflow uploads `dist` after verification and checks the Pages base path before deploying with a scoped OIDC token. Approve the `github-pages` environment if required.
4. After deployment, open `/aeroreach/#insights`, refresh, load a wind study and verify the worker and JSON requests. Hash navigation keeps the HTTP request at the project root. No SPA rewrite is required.

See the [1.2.1 release report](docs/release-1.2.1.md) for the audit, benchmark and remaining limits.

## Roadmap

Next priorities include multi-stop sensitivity analysis, regional comparisons and stronger aircraft evidence. Multimodal transportation, live weather, automated airport pricing and route optimization remain future work. See the [development roadmap](docs/roadmap.md).
