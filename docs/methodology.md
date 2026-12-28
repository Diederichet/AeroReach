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

Cruise height is relative to a common modeled field elevation, not an MSL clearance. Nominal climb and descent minutes each equal height in feet / 500 ft per minute. Each covers its own groundspeed × hours. Cruise uses only the remaining distance. If both transitions cannot fit, scale both durations by modeled distance / nominal transition distance and omit cruise.

The chronological ledger advances an absolute UTC clock. Airborne phases use their respective fuel flows; startup/run-up and landing/taxi use the ground flow. All other activities are engine-off, including the separate shutdown processing allowance. The initial timestamp starts preflight, landing time ends descent, and the trip ends after final processing. No next-startup is charged at the last stop.

Fuel burned = event minutes / 60 × event flow. Reaching a negative inventory stops the estimate before a later purchase can occur. Landing and taxi fuel is charged before checking the reserve and limiting any purchase to remaining tank space. Reserve is an assumed quantity, not extra consumption or a legality test. Initial fuel is valued at departure price; a purchase blends remaining inventory value and purchase cost over the new quantity. Consumed value and cash spent on refueling are separate quantities, **not** additive costs.

Hand-check: a 60 NM equatorial leg with no wind or transitions at 120 kt and 10 US gal/h takes 30 minutes and burns 5 US gal. Starting with 9 leaves 4, below a 5-gallon reserve. Buying 6 at USD 8 costs USD 48 and leaves 10 for the return. With initial fuel valued at USD 6/gal, the return burns USD 36 of fuel. Both flights plus a 40-minute visit take 100 minutes; ending fuel is 5 US gal.

The fuel chart pairs the quantity immediately before purchase (after landing taxi) with the quantity after all stop activities. At an intermediate stop, the second reading includes fuel burned during the next startup. For example, landing with 5 US gal and taxiing for 10 minutes at 3 US gal/h leaves 4.5 US gal. Against a 5 US gal assumption, this triggers a warning even if a subsequent 25.5 US gal purchase fills a 30 US gal tank.

## Destination accessibility

The explorer evaluates every supplied record of the selected type except the departure. The fixed-wing default includes small, medium and large airports. Each candidate gets a direct one-way or out-and-back itinerary passed to the trip engine above. The modeled distance KPI sums outbound and return modeled distances. The table reports one-way direct NM. The explorer divides ground engine time equally between initial taxi/run-up and landing taxi for each leg. Preflight and shutdown allowances are zero here. Dwell is engine-off at the outbound destination on round trips, and final processing occurs once. Every fuel purchase is zero. Transfer uses these same inputs and starts the itinerary at the current UTC minute.

A completed estimate qualifies when the chosen time is at or below the budget, remaining fuel meets the reserve, consumed fuel value meets the optional spending cap, and reported runway attributes pass both filters. Since fuel only decreases, the final quantity is the minimum. Multiple limits may bind. A depleted tank or infeasible wind stops the engine; unavailable metrics are shown as dashes. Missing runway length or a missing requested surface excludes a record when the respective filter is active. Surface and maximum length are independent airport-level aggregates and may describe different runways.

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
