# AeroReach

A static general aviation travel simulator and geographic accessibility workspace, starting in Upstate South Carolina. **Educational only—not for operational flight planning or navigation.**

## Run locally

Use Node 22.14+ and npm. No API key, Python installation, or live airport-data download is needed for the frontend.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The airport snapshot ships with the app. Street tiles are fetched on demand; if unavailable, the map switches to a local, lower-detail regional atlas.

## What works

| View                  | Capability                                                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Overview              | Map centered on KGMU on first use, searchable facility inventory, detailed airport records and a persistent departure preference.          |
| Trip simulator        | Select two airports, an illustrative aircraft and fuel price; calculate great-circle distance, cruise time, US gallons and fuel-only cost. |
| Destination explorer  | Filter fixed-wing airports by search text and modeled time budget; browse by distance and inspect source details.                          |
| Aircraft comparison   | Compare all profiles for the same route, with a fuel-cost chart and accessible numerical table.                                            |
| Aircraft library      | Inspect the three generic cruise-speed and fuel-burn assumptions.                                                                          |
| Methodology & sources | Inspect regional counts, provenance, reporting conventions and model exclusions.                                                           |

The initial snapshot has **5,516 records in 10 states**; this includes closed facilities, heliports and other non-airplane facility types. Inventory size is not a count of usable destinations.

## Refresh or reproduce airport data

Python 3.13 is the tested ingestion runtime. From the repository root, create and activate an isolated environment (`python -m venv .venv`, then `.venv\Scripts\Activate.ps1` in PowerShell or `source .venv/bin/activate` on macOS/Linux).

```sh
python -m pip install -r pipeline/requirements.txt
python pipeline/build.py --replay
```

Replay downloads the immutable public OurAirports revision in [the snapshot lock](pipeline/snapshot.lock.json), verifies both SHA-256 digests and uses the recorded retrieval date. With the checked-in region configuration it reproduces [the bundled JSON](public/data/airports.json).

- **Latest source:** `python pipeline/build.py` fetches the current CSVs directly. Before committing a release refresh, verify/update the archive revision, hashes and date in the lock and rerun replay.
- **Local archive:** `python pipeline/build.py --input-dir data/raw --retrieved YYYY-MM-DD` reads both CSVs; supply the actual UTC download date, not today's date by default.
- **Other regions:** edit [the region configuration](pipeline/regions.json), or pass `--config path/to/scope.json`. Use OurAirports ISO region codes; an empty list means all regions. Use `--output path/to/file.json` for experiments without replacing the release dataset.
- Statistics, source URLs, hashes and retrieval date are in the snapshot's `meta` object and are printed after each successful build.

## Quality gates

```sh
npm run format:check
npm run lint
npm test
python -m unittest discover -s pipeline
npm run build
npx playwright install chromium
npm run test:e2e
```

Playwright runs desktop and mobile Chromium against the production build under a repository subpath. `npm run preview` serves the build for local inspection. On a fresh Linux runner install browser dependencies with `npx playwright install --with-deps chromium`.

## Deployment

[GitHub Actions](.github/workflows/pages.yml) validates pull requests. A passing push to main (or manual main-branch run) publishes only the verified build to GitHub Pages. Set **Settings → Pages → Build and deployment → Source → GitHub Actions** in the repository. Relative assets and hash routes support project Pages URLs without server rewrites. No backend, accounts or database are required.

## Engineering notes

- [Architecture and boundaries](docs/architecture.md)
- [Data dictionary](docs/data-dictionary.md)
- [Methodology and limitations](docs/methodology.md)
- [Development roadmap](docs/roadmap.md)
- [Project conventions for contributors and agents](AGENTS.md)
