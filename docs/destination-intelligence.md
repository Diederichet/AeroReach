# Destination Intelligence: release review and geographic assessment

## What changed

The southeastern inventory still contains **5,516 airport IDs in ten states**. Schema 3 adds 4,939 source runway rows to those same airports using the original pinned CSVs. No airport identifier, name, location, classification, aggregate, or other comparable field changed. Schema 2 did not store individual runways: their introduction is a schema change, not evidence that runways opened. See the [review report](reviews/destination-intelligence/comparison.md) and [machine-readable comparison](reviews/destination-intelligence/comparison.json).

## Review a candidate before promotion

1. Archive all three CSVs from one immutable OurAirports revision, using the source URL and actual UTC retrieval date. Do not commit raw CSVs. Use Python 3.13 and the pinned pipeline requirements.
2. Build outside the release directory. For example: `python pipeline/build.py --config pipeline/regions.json --input-dir data/raw --retrieved YYYY-MM-DD --output data/raw/candidate.json`. With no input flags the builder downloads current sources **only to build a candidate**. A live or local-archive build cannot write the production snapshot through the CLI.
3. Run `python pipeline/compare.py public/data/airports.json data/raw/candidate.json --reports data/raw/review`. This reads both files, validates them and writes `comparison.md` and `comparison.json`. It never promotes a file. IDs, not names, identify airports and runway records. Null/blank/empty observations are distinguished from reported zero and false. Regional counts of missing airport fields include added and removed records.
4. **Reject invalid structure**: unsupported schema, duplicate keys, missing required data, coordinates outside bounds, negative runway dimensions, invalid flags, inconsistent counts or runway aggregates, records outside declared scope, missing source hashes or unattributed supplemental metadata. A benchmark-only candidate is ineligible. Passing structure checks is not proof of accuracy.
5. **Review material changes**: membership, scope, source hashes, schema, any changed field (including coordinates, identifiers, classifications, lengths, surfaces, lighting and missingness). Inspect changed records against the source archive; investigate unusual count shifts by region/type. A coordinate correction is reported even if numerically small. A changed ID is a removal and addition, not a guessed rename. Record the decision, not just the download status.
6. Only after accepting the comparison, stage the lock's immutable base URL, input hashes, retrieval date, schema version and reviewed output SHA-256 together. Replay: `python pipeline/build.py --replay --output data/raw/replay.json`. Verify that candidate, replay and lock output digests agree. Then promote the reviewed bytes, rebuild the derived time-zone index twice and compare its hashes, rerun regression studies and release gates. A replay directed at production refuses bytes that do not match the reviewed output digest. Roll back the lock and artifacts together. No deployment is part of comparison or benchmarking.

## National coverage: measured, not enabled

Same production explorer and default scenario; fresh desktop Chromium contexts, blocked tiles, 1,440 × 960 viewport, local intercepted JSON responses. Medians of three runs on Windows x64, Intel i5-1145G7, Node 26.14.0 and Chromium 161.0.8219.4. The [raw measurements](reviews/destination-intelligence/benchmark.json) retain each trial.

| Scope                         | Airports |       Bytes raw / gzip | Initial explorer ready |   Search | Worker | Map/results commit | Main JS heap |
| ----------------------------- | -------: | ---------------------: | ---------------------: | -------: | -----: | -----------------: | -----------: |
| Southeast, schema 2 baseline  |    5,516 |    1,834,842 / 290,442 |                 752 ms |  2.75 ms | 177 ms |             145 ms |     13.2 MiB |
| Southeast, schema 3           |    5,516 |    2,499,055 / 358,650 |                 873 ms |  4.77 ms | 249 ms |             194 ms |     14.2 MiB |
| US, schema 3 measurement copy |   32,753 | 14,530,640 / 2,073,882 |               2,413 ms | 21.53 ms | 866 ms |             433 ms |     51.3 MiB |

Ready time runs from navigation through initial results and two animation frames. Worker time is the production worker's own computation measurement. Map/results commit starts at receipt of its response and includes React work, canvas marker installation and the frame boundary; it is **not isolated GPU time**. Search is mean elapsed time for 25 calls to the actual airport search function per trial. Heap is the main renderer's used JS heap after garbage collection; it excludes worker heaps and native/GPU memory. Gzip measures potential transfer size, not a network timing. These local desktop trials do not establish mobile or wide-area latency guarantees.

The US scope uses source country `US` (50 states, DC and source unknown-region codes); it does not guess geography from coordinates. It has 27,146 matched runway records. The strict build found negative widths on runway IDs **609260** and **608183**. For measurement only, the harness records the negative values, retains both records and sets those two widths to null in an isolated source copy. It retains original hashes and flags the result as benchmark-only. No release validation was relaxed.

**Decision: keep the southeast as the default.** The current regional worker and canvas renderer suffice for this increment. National scope adds about 1.7 MB compressed and more than triples main-thread heap. Before offering it, prototype lazy region/runway partitions to reduce initial bytes, and viewport filtering or clustering to reduce marker creation. Keep full-inventory denominators when partitioning. A geographic index might help viewport queries, but would not by itself accelerate text search or replace per-candidate wind/time/fuel evaluation. These measurements do not justify adding an untested index to the regional app. Nationwide offline cartography, time-zone coverage and the two source defects would also need review.

### Repeat the experiment

From the repository root:

1. Retain the old released snapshot for a schema comparison. Download the three filenames listed in [the lock](../pipeline/snapshot.lock.json) from its immutable `baseUrl` to ignored `data/raw`; verify the SHA-256 values.
2. Try the strict US build using [the US configuration](../pipeline/us.json), archived inputs and their locked retrieval date. If validation fails, investigate it; never use a substituted fixture or simply delete an airport. For this exact pinned revision, `python -m pipeline.us_benchmark` generates the explicitly non-releasable `data/raw/us.json` described above.
3. Run `npm ci`, `npm run build`, install Playwright Chromium, and start `npm run preview -- --host 127.0.0.1 --port 4173`. In another terminal run `node pipeline/benchmark.mjs http://127.0.0.1:4173/aeroreach/ public/data/airports.json data/raw/us.json`. Add an archived schema-2 file as the first dataset argument to reproduce all three series. Dataset override is inside Playwright only; the static release and server files are unchanged.
4. Reassess counts, data-quality exceptions, cartography, memory and responsiveness on target devices before proposing any release scope change. Refresh scenario baselines intentionally if scope changes.

## Four-departure accessibility study

Open **Destination explorer → Compare departure airports** with the default Skyhawk scenario. All origins use 24 US gal starting fuel, a 4 US gal reserve, USD 6/gal fuel, zero additional operating rate, calm wind, direct one-way distances and a 180-minute elapsed-time budget. Ground engine time is 10 minutes per leg; final processing is 5 minutes. There are no runway, price, saved-only, text, municipality or state filters. Snapshot: 2026-12-27 UTC.

| Origin                        | Within budget / 2,788 evaluated |  Share | Reported municipalities | Median elapsed min | Median trip USD | Unique airports |
| ----------------------------- | ------------------------------: | -----: | ----------------------: | -----------------: | --------------: | --------------: |
| Greenville Downtown (KGMU)    |                           1,346 | 48.28% |                     911 |               98.3 |           77.53 |               9 |
| Donaldson Field (KGYH)        |                           1,344 | 48.21% |                     910 |               97.6 |           76.85 |               0 |
| Anderson Regional (KAND)      |                           1,354 | 48.57% |                     907 |               97.6 |           76.91 |              18 |
| Oconee County Regional (KCEU) |                           1,360 | 48.78% |                     919 |               99.1 |           78.32 |              17 |

All four origins reach **1,266 of the same airports** under these assumptions. Another 132 qualify from two or three origins. Anderson has more qualifying airports than Greenville Downtown but fewer distinct reported municipalities: airport count and municipality count answer different questions. No road connection, attraction or service is inferred.

The common universe excludes **every selected departure**, including when evaluating the other origins. Thus Greenville's four-origin result is 1,346, not the 1,349 in the single-origin study. A two-origin run for KGMU/KGYH evaluates 2,790 candidates and has 1,335 shared airports. The comparison lists the actual IDs in each overlap category.

### Regional worker benchmark

After a production build, start the preview on port 4173 and run `node pipeline/regional-benchmark.mjs`. The script opens three fresh Chromium contexts and measures two- and four-origin comparisons. The [raw trials](reviews/destination-intelligence/regional.json) record the browser version, denominators, counts and worker/message timings. Median worker computation was **110 ms for two origins and 256 ms for four**; median request-to-response time was **160 ms and 337 ms**, respectively. These are local desktop measurements, not mobile guarantees. The extra worker runs only while the comparison is open; it does not replace the normal reachability or study workers.
