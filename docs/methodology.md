# Methodology and interpretation

## Inventory

[OurAirports downloads](https://ourairports.com/data/) and its [data dictionary](https://ourairports.com/help/data-dictionary.html) are the sources of facility and runway observations. Airport type is retained verbatim. The matching key is numeric airport ID: `runways.airport_ref = airports.id`. ICAO, GPS and local codes are descriptive, not join keys. Airport ID, ident and runway ID duplicates fail the release build. Invalid coordinates or incompatible source columns fail rather than silently moving or dropping airports.

The geographic filter uses source ISO region codes, not bounding boxes. A source facility in a selected region is retained even when its runway data is missing. Only runway rows with closed = 0 contribute to the reported count, maximum available length, distinct surfaces and lighting indicator. A maximum over partially missing lengths is the maximum **reported** length. Surface strings are not interpreted as paved/unpaved. See the [dictionary](data-dictionary.md) for three-valued lighting semantics.

## Cruise-only baseline

Let D be haversine great-circle distance using mean Earth radius 6,371,008.8 m and 1 NM = 1,852 m. Distances are not flown routes. The clamp on the haversine intermediate protects antipodal roundoff. For assumed speed V in knots, fuel flow B in US gal/h and price P in USD/US gal:

- Hours = D / V
- Fuel (US gal) = hours × B
- Fuel cost (USD) = fuel × P

For example, 250 NM at 125 kt and 9 US gal/h is 2 h, 18 US gal, and $108 at $6/US gal. The default price is a scenario input, not a local quote. Calculations use full precision before display formatting. All profiles are illustrative generic designs, not certified performance numbers.

The cruise-only baseline explorer uses D ≤ V × time budget, excludes the origin and includes only source small_airport, medium_airport and large_airport types. Nearest and furthest sorts use unrounded distance. Name uses English alphabetical order. Popularity counts records in the published OurAirports comment table matched by airportRef to airport ID; comment text and member names are not shipped. This measures discussion volume, not favorable reviews, visits, or flight operations. Airports without comments remain in the results. Equal comment counts or names are ordered by nearest distance, then airport ID. The trip simulator permits studying geometric pairs even where there is no modeled fixed-wing service. A zero-length trip has zero modeled cruise time and cost.

## Multi-leg trip model

Direct distance uses the same sphere; initial true bearing uses the spherical forward azimuth. One statute mile is 1,609.344 m. The scenario distance multiplier (at least one) stretches distance without changing the bearing; it does not predict an ATC clearance. For wind **from** direction F, track T, wind speed W and phase true airspeed V, crosswind is W sin(F − T), and groundspeed is √(V² − crosswind²) − W cos(F − T). Angles are converted to radians. Impossible crosswind correction or nonpositive groundspeed stops the calculation; a coincident pair has no bearing or flight time.

Cruise height is relative to a common modeled field elevation, not terrain clearance or an MSL altitude. Each transition takes height (ft) divided by its own rate (ft/min); both rates default to 500. Each covers its own groundspeed × hours. Cruise uses only the remaining distance. If the transitions cannot fit, scale both durations by modeled distance / nominal transition distance and omit cruise. Coincident coordinates (including ±180° longitude aliases) have no airborne phase; a nonzero leg without a unique initial true bearing is rejected rather than assigning an arbitrary wind correction.

The chronological ledger advances an absolute UTC clock. Airborne phases use their respective fuel flows; startup/run-up and landing/taxi use the ground flow. All other activities are engine-off, including the separate shutdown processing allowance. The initial timestamp starts preflight, landing time ends descent, and the trip ends after final processing. No next-startup is charged at the last stop.

Fuel burned = event minutes / 60 × event flow. Reaching a negative inventory stops the estimate before a later purchase can occur. Landing and taxi fuel is charged before checking the reserve and limiting any purchase to remaining tank space. Reserve is an assumed quantity, not extra consumption or a legality test. Initial fuel is valued at departure price; a purchase blends remaining inventory value and purchase cost over the new quantity. Consumed value and cash spent on refueling are separate quantities, **not** additive costs.

Hand-check: a 60 NM equatorial leg with no wind or transitions at 120 kt and 10 US gal/h takes 30 minutes and burns 5 US gal. Starting with 9 leaves 4, below a 5-gallon reserve. Buying 6 at USD 8 costs USD 48 and leaves 10 for the return. With initial fuel valued at USD 6/gal, the return burns USD 36 of fuel. Both flights plus a 40-minute visit take 100 minutes; ending fuel is 5 US gal.

The fuel chart pairs the quantity immediately before purchase (after landing taxi) with the end-of-stop quantity **before the next startup**. For example, landing with 5 US gal and taxiing for 10 minutes at 3 US gal/h leaves 4.5 US gal. Against a 5 US gal assumption, this triggers a warning even if a subsequent 25.5 US gal purchase fills a 30 US gal tank.

**Which clock?** Airborne time runs from takeoff to touchdown. Engine time adds startup, run-up and taxi. Destination dwell counts engine-off stop activities (including shutdown processing, refueling and visits), not initial preflight or final arrival processing. Elapsed time includes all of these once. The ledger accumulates durations in minutes and adds the UTC start instant to obtain timestamps; local daylight saving transitions do not change durations.

### Trip Intelligence audit and study baseline

The [study regression](../tests/unit/studies.test.ts) captures all outputs of the bundled studies at commit `837cb2e` before changing the engine. Reproduce the comparison with `npm test -- tests/unit/studies.test.ts`. The 2,791 candidates still yield 1,349 matches for the calm Skyhawk and 1,196 for the Archer. The west wind removes 188 and adds 97 relative to calm.

| Study trip                     | Elapsed min | Consumption USD | Ground share |
| ------------------------------ | ----------: | --------------: | -----------: |
| Skyhawk to Athens, calm        |   55.394238 |       38.954814 |   27.078629% |
| Archer to Athens, calm         |   55.147331 |       42.147331 |   27.199866% |
| Skyhawk circuit, quick stops   |  200.678578 |      138.910720 |   27.407011% |
| Skyhawk circuit, longer visits |  260.678578 |      138.910720 |   44.115631% |
| Skyhawk to Athens, west wind   |   63.159742 |       45.943768 |   23.749305% |

All five outputs agree before and after at the precision shown. Summing durations before adding the UTC epoch changed elapsed results by less than 0.000000001 minute. Moving startup to the outbound leg changes intermediate end/start quantities but not overall burn or cost: 10 minutes at 3 US gal/h moves 0.5 US gal from the arriving leg to the departing leg.

The [independent audit fixture](../tests/unit/audit.test.ts) checks two 60 NM legs, 12 US gal initially at USD 6/gal and a purchase of 3.5 US gal at USD 10/gal. At the stop, 6.5 gal plus the purchase gives 10 gal valued at USD 74. The next startup draws from that blended inventory. The trip burns 11.2 gal, leaves 4.3 gal and reconciles **USD 72 + USD 35 = USD 75.18 consumed + USD 31.82 remaining**. The 129 elapsed minutes include 60 airborne, 24 ground engine-on, 27 destination dwell and 18 initial/final processing. Tests also exercise capacity-limited purchases, pre-purchase reserve shortfalls, asymmetric and compressed transitions, wind limits, UTC rollover and unusable inputs.

### Aircraft evidence and saved scenarios

Open **Edit aircraft profile → Evidence by performance field** for the variant, conditions, source link, PDF page and identified revision. Null source details mean unknown or not applicable. In the [profile library](../src/domain/profiles.ts), usable capacity is documented for the standard-tank 152, 172S, 182T, Archer III and Arrow III. Only the 172S and 182T use a specific documented cruise TAS/flow pair, held constant rather than extrapolated. The PA-28-140 and SR22 G7 references do not verify the scenario values; those inputs remain provisional. All seven use provisional climb/descent speeds, flows and vertical rates, ground burn and cruise height. No existing preset numeric value was replaced.

Library schema 2 reads version 1 without modifying the original storage key. Old itineraries retain their embedded aircraft values and receive the historical 500 ft/min vertical rates. Legacy custom fields lack an edit history and are treated as user-supplied, not promoted to manufacturer evidence. A new field edit changes only that field's attribution. If records cannot be read, intact siblings remain accessible when the container can be parsed. Saving is blocked rather than discarding unreadable data; the simulator can export both raw storage keys. Missing airports require explicit replacement, not automatic rerouting.

## Trip expenses, cash and clocks

Fuel-only mode charges the ledger's consumed inventory value plus any entered stop expenses. Dry rental and operating-cost modes also add hourly charges. Wet rental includes consumption in its hourly rate: only actual modeled purchases less explicitly entered reimbursements are added. A stop reimbursement cannot exceed that stop's purchase. Net cash substitutes purchases for consumed value in the non-wet modes; it excludes the historical cost of starting inventory. Cash is an alternative measure, not an extra cost. Reimbursements are assumed received, not independently verified.

Billable time is engine minutes / 60, airborne minutes / 60, or the entered trip hours. Specified hours are allocated to legs in proportion to engine time (equally if every leg has zero engine time). Landing, ramp/handling, parking, overnight and miscellaneous fees are entered per stop; no duration causes an automatic fee. Per-NM cost divides by summed modeled NM, per-traveler by the positive whole-number party size, and per-destination by distinct visited identifiers other than departure. A zero denominator is reported as unavailable. Rounding is for display only.

Hand-check: a 30-minute flight burns 5 US gal valued at USD 6/gal, buys 2 gal at USD 8/gal, and incurs USD 15 in fees. Six additional ground engine minutes give 0.6 engine hours. Dry rental at USD 100/engine hour costs USD 105; net cash is USD 91. Wet rental billed for two specified hours with a USD 10 reimbursement costs USD 221, not USD 251. The fuel ledger is identical in both scenarios.

UTC remains authoritative. “Departure local” uses the initial departure's zone throughout; “Leg destination local” uses each leg's destination zone throughout that leg. The browser's IANA rules format the instant, including its numeric offset during a repeated hour. Zones are resolved by exact airport coordinates against the pinned [timezone-boundary-builder data](https://github.com/evansiroky/timezone-boundary-builder) via geo-tz/all 8.1.4. The derived zone index is licensed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), © OpenStreetMap contributors. Missing or ambiguous coordinates do not get a guessed state-wide zone; the timeline labels the UTC fallback. Calculations never depend on local-clock formatting.

## Destination accessibility

The explorer evaluates every supplied record of the selected type except the departure. The fixed-wing default includes small, medium and large airports. Each candidate gets a direct one-way or out-and-back itinerary passed to the trip engine above. The modeled distance KPI sums outbound and return modeled distances. The table reports one-way direct NM. The explorer divides ground engine time equally between initial taxi/run-up and landing taxi for each leg. Preflight and shutdown allowances are zero here. Dwell is engine-off at the outbound destination on round trips, and final processing occurs once. Every fuel purchase is zero. Transfer uses these same inputs and starts the itinerary at the current UTC minute.

A completed estimate qualifies when the chosen time is at or below the budget, remaining fuel meets the reserve, consumed fuel value meets the optional spending cap, and reported runway attributes pass both filters. Since fuel only decreases, the final quantity is the minimum. Multiple limits may bind. A depleted tank or infeasible wind stops the engine; unavailable metrics are shown as dashes. Missing runway length or a missing requested surface excludes a record when the respective filter is active. By default, surface and maximum length are independent airport-level aggregates and may describe different runways. Select **Require length and surface on the same reported non-closed runway** to require a single source row with explicit non-closure, the exact requested surface and sufficient reported length. A legacy snapshot without individual rows cannot demonstrate that combined match. No runway filter establishes suitability.

Colored points are evaluated records. The theoretical contours use synthetic endpoints every 10° of initial true bearing and 15 bisection steps per bearing, bounded by the fastest phase speed plus wind and by a half-Earth arc. Each probe runs the same itinerary, time basis, fuel and cost checks. An infeasible direction collapses toward the origin. Joined samples approximate the regional envelope; contours can coincide when fuel or cost dominates. Airport metadata filters apply only to actual records. Beyond the snapshot, an empty part of a contour gives no information about airport inventory.

Distributions count included airports using the selected clock and unrounded consumption cost. Municipalities are deduplicated within each region, with unknown municipalities omitted. Time sensitivity reclassifies completed estimates while holding non-time constraints fixed. Wind sensitivity reruns the same airports in calm conditions (10 kt from the selected direction when the base case is calm). Aircraft comparison holds starting fuel, reserve and other inputs fixed. Fees, local fuel availability, weather forecasts, terrain, airspace, airport access and operating suitability are outside the model.

### Computation measurements

On the bundled 2,791 fixed-wing destinations from KGMU, four synchronous main-thread passes in headless Chromium 161.0.8219.4 took **28, 16, 16, 16 ms** one way and **30, 22, 24, 25 ms** round trip. These measurements used the default 172S scenario with only the return flag changed. They time candidate evaluation, excluding snapshot loading, cartography and rendering. Of these destinations, 1,349 met the default limits one way and 379 round trip. A single pass can occupy more than a 60 Hz frame; sensitivity and contour calculations add further passes. The application therefore performs analysis off the UI thread and displays the measured worker time for each scenario. Device and browser timings vary.

## Limits

No live weather, terrain clearance, airspace, operational routing, runway performance, maintenance, crew or fee modeling. Constant wind, phase speeds and flows are scenario assumptions, not performance charts. No claims of public access, available fuel, operating hours or suitability. Source refresh time is not the observation date of each facility. Map scale, aircraft artwork and pin visibility are not evidence of service or safety.

## Cartographic sources

- Online streets: [OpenStreetMap](https://www.openstreetmap.org/copyright), subject to its [tile usage policy](https://operations.osmfoundation.org/policies/tiles/). Use only for interactive views; revisit the provider before high-traffic deployment.
- Local regional context: [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) (public domain). To rebuild, download [states](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_1_states_provinces.geojson), [rivers](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_rivers_lake_centerlines.geojson), and [places](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_populated_places_simple.geojson) into `data/raw` as `states.geojson`, `rivers.geojson`, and `places.geojson`. Run `python pipeline/context.py`. Context includes features intersecting the southeastern reference extent by vertex and rounds coordinates to three decimal places. It is optional for new geographic scopes.
- Banner photograph: [Views of the Blue Mountains](https://commons.wikimedia.org/wiki/File:Views_of_the_Blue_Mountains.jpg) by Thomas Kirchel, taken in Cleveland, Greenville County, SC, on April 2, 2023. The locally bundled, resized image is cropped responsively and displayed under a contrast overlay. Image and banner adaptation: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Discovery views, bands and collections

Table rows, map dots and discovery cards use the same filtered airport IDs and qualification reasons. The combined view retains the original map/table workflow. Filters for region, reported municipality, text and bookmarks define a browsing cohort. Status and time-band filters then limit the visible records. Summary metrics describe qualifying members of the visible view. Aircraft/wind sensitivity is explicitly a full-scenario comparison before view filters. Airport type defines candidate membership, not an operational eligibility test.

Bands use the applied airborne, engine-running or elapsed clock. Lower bounds are inclusive and upper bounds exclusive, so exactly 30 minutes belongs to 30–60, not under 30. The last band includes its lower bound and all later times. Cumulative curves instead count airports **at or below** each budget with other constraints fixed. Unknown estimates remain visible under All durations with their reasons. Municipality counts combine trimmed, case-normalized municipality names with region codes; missing names are not counted as municipalities and are shown as separate airport records in cards.

The optional non-fuel operating rate is charged per engine hour using the trip expense model. At zero, trip cost is the consumed fuel value. The same rate transfers to new scenarios. Distance caps use summed modeled NM, fuel caps use consumed US gallons and reserve margin is ending fuel minus the assumed reserve. These are scenarios, not quoted local prices or range guarantees.

For regional comparisons, apply the type/geographic/search/bookmark restrictions to one common inventory, removing all selected departures from it. Evaluate each remaining airport independently from each origin with identical settings. Percentage uses this common denominator. Zero candidates yields no percentage; zero qualifying estimates yields no median or maximum. Medians and maximum modeled distance use qualifying records only. An even median averages the two middle values. Unique means reached by exactly one selected origin. Budget curves vary only the time limit; status and selected display band are not comparison constraints. The [four-origin case study](destination-intelligence.md#four-departure-accessibility-study) gives reproducible inputs and results.

Destination collections use their own versioned browser-storage key. Airport IDs identify bookmarks; identifier snapshots keep removed records recognizable without rerouting them. Collection and bookmark notes and tags are manual. Export produces a local JSON file. Starting a trip uses the applied explorer settings; appending adds a destination to the open draft, preserving earlier stops, aircraft and assumptions. Neither operation overwrites a saved trip automatically.
