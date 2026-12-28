# AeroReach

**How much of the Southeast can a traveler reach in three hours?** A circle drawn from cruise speed ignores the time spent on the ground, fuel needed to climb and the effect of wind on each route. AeroReach evaluates individual airports, explains exclusions and lets visitors audit a selected trip down to the minute and gallon.

An educational browser simulator for exploring tradeoffs in regional travel. **Never use it for flight planning or navigation.**

![AeroReach desktop workspace showing the regional atlas, coverage and departure airport](docs/overview1440.png)

## Start with a question

Open **Insights** and load an example. Change one input, then compare the updated result with the original study. Save any existing itinerary before switching examples.

| Question                                                        | Result from the bundled snapshot                                                                                                                     | Interpretation                                                                     |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Which airports fit three hours from Greenville Downtown (KGMU)? | The Cessna 172S qualifies at 1,349 of 2,791 other fixed-wing airports.                                                                               | A time contour alone overstates the options when fuel is limited.                  |
| Does one extra knot help?                                       | The Piper Archer III reaches 1,196. To Athens (KAHN), it saves about 15 seconds but burns $3.19 more fuel.                                           | At the same starting quantity, higher fuel flow outweighs a small speed advantage. |
| What does a three-leg loop cost?                                | Greenville → Columbia Metropolitan (KCAE) → Athens → Greenville takes 200.7 minutes and consumes $138.91 of fuel.                                    | The final leg draws on what remains after both outbound legs and taxi events.      |
| What changes in a 25 kt wind from the west?                     | The 172S loses 188 destinations and gains 97. The Athens leg takes 7.8 more minutes.                                                                 | A net decline of 91 conceals changes in both directions.                           |
| How much time is spent outside the air?                         | Ground time accounts for 27.1% of the direct Athens trip. Changing both loop visits from 10 to 40 minutes raises the loop share from 27.4% to 44.1%. | Engine-off visits add an hour without increasing fuel consumption.                 |

**Reproduce the analysis.** Run `npm test -- studies` or open `#insights`. The [study definitions](src/simulation/studies.ts) use the production engine and [aircraft profiles](src/domain/profiles.ts). Direct trips use 24 US gal aboard, a 4 US gal reserve, $6/US gal, 10 ground engine minutes per leg, 5 final minutes, no preflight and calm air unless specified. The loop starts with 36 US gal, no purchases and two 10-minute visits by default. The accessibility budget is 180 elapsed minutes one way. Counts exclude the origin and include no runway, surface or cost filter. Ground share is (elapsed − airborne) / elapsed. Differences use unrounded values.

![Insights showing the denominator and aircraft comparison](docs/insights1440.png)

<details>
<summary>Mobile screenshots</summary>

<img src="docs/overview390.png" width="310" alt="Overview and airport search on mobile"> <img src="docs/insights390.png" width="310" alt="Mobile study with assumptions and a link to the editable example">

</details>

## Explore the app

- **Overview** searches by code, city, airport or state. Zoom to reveal smaller facilities, inspect runway reporting and choose a departure. The map falls back to a bundled atlas when street tiles fail.
- **Destination explorer** evaluates time, reserve, cost and runway constraints. Apply a scenario to update its shareable URL. Sorting precedes pagination. Search and status filters narrow the table while the summary retains its full denominator. Select a dot or row to transfer that route to the simulator.
- **Trip simulator** tracks UTC events, landing reserves, purchases and stop activities across seven editable aircraft profiles. Save named scenarios in browser storage or export a CSV ledger and JSON assumptions. Custom aircraft remain local.
- **Aircraft comparison** isolates cruise-only estimates for three illustrative profiles. **Aircraft library** and **Methodology & sources** explain the inputs and their limitations.

## Architecture and technology

```mermaid
flowchart LR
  A[OurAirports CSVs] --> B[Python and pandas validation]
  B --> C[Versioned airport JSON]
  C --> D[Static catalog adapter]
  D --> E[React and TypeScript workspace]
  E --> F[Explorer and Insights workers]
  F --> G[Geometry and trip engine]
  E --> G
  E --> H[Leaflet maps and Recharts]
  E --> I[Browser storage and CSV or JSON exports]
```

Vite bundles static files. Workers keep inventory scans off the interface thread. The same pure TypeScript functions calculate individual itineraries and regional totals. This makes each aggregate traceable to the underlying records. See [architecture](docs/architecture.md).

### Data engineering

The [pandas pipeline](pipeline/build.py) filters [OurAirports](https://ourairports.com/data/) by [ISO region](pipeline/regions.json) and joins runways and comments on numeric airport ID. Duplicate keys and invalid coordinates fail validation. Only explicitly open runway rows contribute to aggregates. Missing values stay unknown. Discussion counts omit names and text and measure discussion volume only.

The [snapshot](public/data/airports.json) includes 5,516 facilities in 10 states, including closed facilities and heliports. Its metadata records source URLs, retrieval date, SHA-256 hashes and counts. Review the [data dictionary](docs/data-dictionary.md) before changing the schema. Reproduce the locked inputs with `python pipeline/build.py --replay --output /tmp/aeroreach.json` and compare the output with the bundled file. Refresh the lock and data together only after reviewing differences.

### Simulation methodology

Great-circle distance and initial bearing define each leg. The model resolves wind along and across the track, allocates climb and descent before cruise, and scales transitions on short legs. Each event consumes its duration in hours times its phase fuel flow. The engine checks arrival reserves before purchases. The ledger separates consumption value from refueling cash payments. See the [equations, checks and cartography sources](docs/methodology.md).

### Limitations

These are conditional estimates for a regional snapshot. Aircraft inputs include provisional assumptions. The model omits live weather, terrain clearance, airspace, airport access, runway performance, fuel availability, fees and maintenance. Unobserved destinations remain unevaluated. Street tiles use [OpenStreetMap](https://www.openstreetmap.org/copyright) for interactive display. The regional atlas uses [Natural Earth](https://www.naturalearthdata.com/). The cropped [Blue Mountains banner](https://commons.wikimedia.org/wiki/File:Views_of_the_Blue_Mountains.jpg) by Thomas Kirchel is licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Local development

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
npm run format:check
npm run lint
npm test
npm run build
npx playwright install --with-deps chromium
npm run test:e2e
```

Vitest covers calculations and data contracts. Playwright starts the compiled preview under the project path and exercises desktop and mobile Chromium with external street tiles blocked.

## GitHub Pages deployment

Target URL: `https://ethandiederich.dev/aeroreach/`. This project deploys independently of the Astro portfolio.

1. Verify the repository name is exactly **aeroreach** in GitHub Settings → General. If it is still **AeroReach**, coordinate the case change with the owner and update existing links. GitHub Pages paths are case-sensitive. The old URL may stop working.
2. In Settings → Pages select **GitHub Actions**. Leave the project custom domain empty. The owner site supplies the domain. Keep its DNS, CNAME and workflow unchanged.
3. Merge to `main` or manually dispatch [Verify and publish AeroReach](.github/workflows/pages.yml) from `main`. Pull requests run checks only. The workflow uploads `dist` after verification and checks the Pages base path before deploying with a scoped OIDC token. Approve the `github-pages` environment if required.
4. After deployment, open `/aeroreach/#insights`, refresh, load a wind study and verify the worker and JSON requests. Hash navigation keeps the HTTP request at the project root. No SPA rewrite is required.

## Roadmap

Next priorities are a source-difference report for dataset refreshes, side-by-side saved itineraries and regional sensitivity analysis with explicit denominators. See the [development roadmap](docs/roadmap.md).
