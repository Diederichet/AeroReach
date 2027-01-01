# Airport snapshot comparison

Manual review required; no files promoted

Added IDs: []
Removed IDs: []
Changed airports: 0

## Review flags

- Schema changed; runway detail is not comparable across schemas

## Baseline

OurAirports · 2026-12-27 UTC · schema 2 · 5516 airports

Snapshot SHA-256: f41407a2dc762dae42cab459663566bd3bcda332ad6366e11bf37c519a0f24c8

| Source URL                                        | Input SHA-256                                                    |
| ------------------------------------------------- | ---------------------------------------------------------------- |
| https://ourairports.com/data/airports.csv         | ed64faa610eb4897fc6f0a2cd4b825221d78147a727b8c71f0d3c784132e9024 |
| https://ourairports.com/data/runways.csv          | 1c3d2d12f96784f2efd2b749d8134af9f2a4142c908f68bf28ccc9bb9a3e2e7f |
| https://ourairports.com/data/airport-comments.csv | b502632b4e5f3226ac25b4f03c64a7c1d2681aa2f772fb73bb43bd9883cf64c9 |

## Candidate

OurAirports · 2026-12-27 UTC · schema 3 · 5516 airports

Snapshot SHA-256: 2a86e1ab0504f0d76ff02384687735a6c8a8bfd3028a9b019542f49519668182

| Source URL                                        | Input SHA-256                                                    |
| ------------------------------------------------- | ---------------------------------------------------------------- |
| https://ourairports.com/data/airports.csv         | ed64faa610eb4897fc6f0a2cd4b825221d78147a727b8c71f0d3c784132e9024 |
| https://ourairports.com/data/runways.csv          | 1c3d2d12f96784f2efd2b749d8134af9f2a4142c908f68bf28ccc9bb9a3e2e7f |
| https://ourairports.com/data/airport-comments.csv | b502632b4e5f3226ac25b4f03c64a7c1d2681aa2f772fb73bb43bd9883cf64c9 |

| Region | Before | After | Change |
| ------ | -----: | ----: | -----: |
| US-AL  |    508 |   508 |     +0 |
| US-FL  |   1388 |  1388 |     +0 |
| US-GA  |    694 |   694 |     +0 |
| US-KY  |    341 |   341 |     +0 |
| US-MS  |    454 |   454 |     +0 |
| US-NC  |    637 |   637 |     +0 |
| US-SC  |    278 |   278 |     +0 |
| US-TN  |    465 |   465 |     +0 |
| US-VA  |    593 |   593 |     +0 |
| US-WV  |    158 |   158 |     +0 |

| Airport type   | Before | After | Change |
| -------------- | -----: | ----: | -----: |
| balloonport    |      7 |     7 |     +0 |
| closed         |   1011 |  1011 |     +0 |
| heliport       |   1583 |  1583 |     +0 |
| large_airport  |     27 |    27 |     +0 |
| medium_airport |    164 |   164 |     +0 |
| seaplane_base  |    123 |   123 |     +0 |
| small_airport  |   2601 |  2601 |     +0 |

## Missingness by region

No change in missing counts. Exact counts are in the JSON report.

## Changed records

No changes to comparable airport fields.
