# AeroReach

**Where can you travel within three hours from Greenville Downtown?** Destination Explorer evaluates individual airport records using the same aircraft profiles, wind model and fuel ledger as the Trip Simulator. Change the time basis or switch to a round trip to see which destinations still fit.

AeroReach is an educational travel simulator, **not an operational flight-planning or navigation tool**.

## A flight from Pickens to Asheville

Start at **KLQK** (Pickens County Airport) and choose **KAVL** (Asheville Regional Airport). The airports are **38.4 nautical miles** apart along a great circle. In the four-seat tourer scenario, a constant **125 kt** cruise covers that distance in **18.4 minutes**. At **9 US gal/h**, that is about **2.8 US gal**, or **$16.58** at the example price of $6 per gallon. The cost uses unrounded fuel consumption.

That example is the still-air baseline in Aircraft Comparison. The optional cruise-only baseline explorer turns it around: _given the aircraft and an hour, which airports can I reach?_ At 125 kt, the distance budget is 125 NM. In the bundled snapshot, **443** other fixed-wing airport records meet that condition from KLQK. That is a geographic count, not a claim that 443 airports accept visitors or that this aircraft could land at them.

## Building a multi-stop scenario

Open **Trip simulator**, pick an aircraft and set a UTC start time. Add destinations in travel order, then set each stop's activities and fuel purchase. Returning to the departure adds a separate stop; visits to the same airport share a scenario price, not a refueling decision. Results update as you edit. Compare landing fuel with end-of-stop fuel to see what a purchase changed. A purchase never removes a previous reserve warning.

The seven named aircraft profiles are editable scenarios. Open **Edit aircraft profile** for source references, verification status, and performance assumptions. Saving a custom profile leaves the bundled preset unchanged. **Save itinerary** stores the route, inputs and aircraft snapshot locally under the entered name; saving with that name again replaces it. Browser storage is optional. CSV exports the activity ledger; JSON includes the inputs, profile, warnings and results.

## Reading the explorer

Destination Explorer opens at KGMU with a 172S, 24 US gal aboard, a 4 US gal reserve and a three-hour elapsed budget. **Apply scenario** updates the analysis and the shareable URL. The map and summary cover the selected airport type across the snapshot. Search, status and sorting narrow the paginated table. Select a dot or row to inspect the airport and open the same itinerary in Trip Simulator. The comparison dropdown evaluates another aircraft with the same fuel quantity.

Search by code, airport name, municipality, or state. Sorting rearranges the **entire filtered set** before pagination; it never changes the time budget or adds destinations.

| Sort                       | What it tells you                                                                                                                                                                                  |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nearest first              | Which airports are closest to the departure by great-circle distance.                                                                                                                              |
| Furthest first             | Which displayed airports have the greatest direct distance.                                                                                                                                        |
| Popularity: most discussed | Which airports have the most published OurAirports comments. Only 36 of the 443 records in the example above have any comments. Zero means no matching comments in this snapshot, not no visitors. |
| Airport name: A–Z          | How to browse the same set by name rather than by geography.                                                                                                                                       |

Popularity is **discussion volume**, not a rating, passenger count, or measure of pilot traffic. For equal counts, nearer airports appear first. The analytical explorer has its own scenario origin. Transferring a trip sets the workspace departure.

## Cruise-only baseline estimates

1. **Measure distance.** Use the haversine formula on airport coordinates with a mean Earth radius of 6,371,008.8 m. Convert metres to nautical miles using 1 NM = 1,852 m.
2. **Calculate cruise time.** Divide distance in NM by the profile's cruise speed in knots to get hours. For reachability, include airports where distance ≤ speed × budget in hours.
3. **Estimate fuel and cost.** Multiply cruise hours by the profile's fuel burn, then multiply US gallons by the scenario price in USD/US gal. Round only for display.

The optional cruise-only explorer and aircraft comparison use three illustrative profiles, not manufacturer performance specifications. These cruise-only views omit wind, taxi, climb, descent, reserves and fuel capacity. The trip simulator models those separately: **cruise time is not gate-to-gate time**. See the [trip equations and limitations](docs/methodology.md#multi-leg-trip-model).

## Where the data comes from

The [OurAirports public datasets](https://ourairports.com/data/) provide airport locations, runways, and community comments. A [Python/pandas pipeline](pipeline/build.py) filters by [configured regions](pipeline/regions.json) and matches runways and comments by numeric airport ID, not by names or guessed codes. Only explicitly non-closed runway records contribute to runway length, surfaces, or lighting. Comment records contribute a count only; member names and comment text are not published by AeroReach.

The [bundled snapshot](public/data/airports.json) covers **5,516 facilities in 10 southeastern states**, including heliports and closed facilities. Only small, medium, and large airport records are candidates in the explorer. Unknown runway facts stay unknown; the application does not infer fuel availability, public access, hours, or suitability. Each release keeps its source URLs, retrieval date, input hashes, and record counts alongside the data. See the [data dictionary](docs/data-dictionary.md) and [methodology](docs/methodology.md) for field definitions and interpretation.

**Banner:** [Views of the Blue Mountains](https://commons.wikimedia.org/wiki/File:Views_of_the_Blue_Mountains.jpg), photographed by Thomas Kirchel in Cleveland, South Carolina. The resized photo and its cropped banner treatment are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Architecture and local use

React and strict TypeScript run the simulation entirely in the browser. Leaflet displays the airport map; Recharts compares fuel costs. Interactive OpenStreetMap tiles have visible attribution, and a bundled Natural Earth atlas provides regional context when tiles are unavailable. No backend, API key, or live airport download is required. See [architecture](docs/architecture.md) and the [roadmap](docs/roadmap.md).

With Node 22.14+ installed, run `npm ci` then `npm run dev`. To serve the production build, run `npm run build` then `npm run preview`.

<details>
<summary>Reproduce the data and verify a release</summary>

For ingestion only, use a Python 3.13 virtual environment and install `pipeline/requirements.txt`. Run `python pipeline/build.py --replay` to reproduce the snapshot from [checksum-pinned inputs](pipeline/snapshot.lock.json). Omit `--replay` to refresh from current sources, or use `--input-dir PATH --retrieved YYYY-MM-DD` with all three archived CSVs. Override geography with `--config` and the destination with `--output`. An empty region list selects all regions. Verify a release refresh against its lock before committing it.

```sh
npm run format:check
npm run lint
npm test
python -m unittest discover -s pipeline
npm run build
npx playwright install chromium
npm run test:e2e
```

Destination Explorer and Trip Simulator verification on Node 22.24.0 passed all 41 TypeScript unit tests, 4 Python pipeline tests, and 16 desktop/mobile Chromium cases. The run also passed formatting, ESLint, strict TypeScript checking and the production build. The tests check scenario arithmetic and browser behavior; aircraft performance assumptions retain the verification status shown on each profile.

Desktop and mobile browser tests exercise the production build under a repository subpath without third-party map tiles. The [GitHub Actions workflow](.github/workflows/pages.yml) verifies changes and deploys passing main-branch builds when GitHub Pages is configured to use Actions.

</details>
