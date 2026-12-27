# AeroReach

**How far does an hour in a small airplane take you from Pickens County, South Carolina?** AeroReach explores that question by combining a regional airport inventory with three simple aircraft profiles. Change the departure, cruise speed, or time budget and see which destinations fall within reach. Then compare what the same trip would cost in time and fuel.

AeroReach is an educational travel simulator, **not an operational flight-planning or navigation tool**.

## A flight from Pickens to Asheville

Start at **KLQK** (Pickens County Airport) and choose **KAVL** (Asheville Regional Airport). The airports are **38.4 nautical miles** apart along a great circle. In the four-seat tourer scenario, a constant **125 kt** cruise covers that distance in **18.4 minutes**. At **9 US gal/h**, that is about **2.8 US gal**, or **$16.58** at the example price of $6 per gallon. The cost uses unrounded fuel consumption.

The trip simulator answers a question about one pair of airports. The destination explorer turns it around: _given the aircraft and an hour, which airports can I reach?_ At 125 kt, the distance budget is 125 NM. In the bundled snapshot, **443** other fixed-wing airport records meet that condition from KLQK. That is a geographic count, not a claim that 443 airports accept visitors or that this aircraft could land at them.

## Reading the explorer

Search by code, airport name, municipality, or state. Sorting rearranges the **entire filtered set** before pagination; it never changes the time budget or adds destinations.

| Sort                       | What it tells you                                                                                                                                                                                  |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nearest first              | Which airports are closest to the departure by great-circle distance.                                                                                                                              |
| Furthest first             | Which airports lie closest to the outer edge of the selected budget.                                                                                                                               |
| Popularity: most discussed | Which airports have the most published OurAirports comments. Only 36 of the 443 records in the example above have any comments. Zero means no matching comments in this snapshot, not no visitors. |
| Airport name: A–Z          | How to browse the same set by name rather than by geography.                                                                                                                                       |

Popularity is **discussion volume**, not a rating, passenger count, or measure of pilot traffic. For equal counts, nearer airports appear first. The map, explorer, and comparison views all use the same departure and source inventory.

## How the estimates work

1. **Measure distance.** Use the haversine formula on airport coordinates with a mean Earth radius of 6,371,008.8 m. Convert metres to nautical miles using 1 NM = 1,852 m.
2. **Calculate cruise time.** Divide distance in NM by the profile's cruise speed in knots to get hours. For reachability, include airports where distance ≤ speed × budget in hours.
3. **Estimate fuel and cost.** Multiply cruise hours by the profile's fuel burn, then multiply US gallons by the scenario price in USD/US gal. Round only for display.

The three profiles are illustrative, not manufacturer performance specifications. The model omits wind, terrain, routing restrictions, taxi, climb, descent, reserves, fuel capacity, and non-fuel costs. These omissions matter particularly on short routes like Pickens–Asheville: **cruise time is not gate-to-gate time**.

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

Desktop and mobile browser tests exercise the production build under a repository subpath without third-party map tiles. The [GitHub Actions workflow](.github/workflows/pages.yml) verifies changes and deploys passing main-branch builds when GitHub Pages is configured to use Actions.

</details>
