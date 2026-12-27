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

The explorer uses D ≤ V × time budget, excludes the origin and includes only source small_airport, medium_airport and large_airport types. Nearest and furthest sorts use unrounded distance. Name uses English alphabetical order. Popularity counts records in the published OurAirports comment table matched by airportRef to airport ID; comment text and member names are not shipped. This measures discussion volume, not favorable reviews, visits, or flight operations. Airports without comments remain in the results. Equal comment counts or names are ordered by nearest distance, then airport ID. The trip simulator permits studying geometric pairs even where there is no modeled fixed-wing service. A zero-length trip has zero modeled cruise time and cost.

## Multi-leg trip model

Direct distance uses the same sphere; initial true bearing uses the spherical forward azimuth. One statute mile is 1,609.344 m. The scenario distance multiplier (at least one) stretches distance without changing the bearing; it does not predict an ATC clearance. For wind **from** direction F, track T, wind speed W and phase true airspeed V, crosswind is W sin(F − T), and groundspeed is √(V² − crosswind²) − W cos(F − T). Angles are converted to radians. Impossible crosswind correction or nonpositive groundspeed stops the calculation; a coincident pair has no bearing or flight time.

Cruise height is relative to a common modeled field elevation, not an MSL clearance. Nominal climb and descent minutes each equal height in feet / 500 ft per minute. Each covers its own groundspeed × hours. Cruise uses only the remaining distance. If both transitions cannot fit, scale both durations by modeled distance / nominal transition distance and omit cruise.

The chronological ledger advances an absolute UTC clock. Airborne phases use their respective fuel flows; startup/run-up and landing/taxi use the ground flow. All other activities are engine-off, including the separate shutdown processing allowance. The initial timestamp starts preflight, landing time ends descent, and the trip ends after final processing. No next-startup is charged at the last stop.

Fuel burned = event minutes / 60 × event flow. Reaching a negative inventory stops the estimate before a later purchase can occur. Landing and taxi fuel is charged before checking the reserve and limiting any purchase to remaining tank space. Reserve is an assumed quantity, not extra consumption or a legality test. Initial fuel is valued at departure price; a purchase blends remaining inventory value and purchase cost over the new quantity. Consumed value and cash spent on refueling are separate quantities, **not** additive costs.

Hand-check: a 60 NM equatorial leg with no wind or transitions at 120 kt and 10 US gal/h takes 30 minutes and burns 5 US gal. Starting with 9 leaves 4, below a 5-gallon reserve. Buying 6 at USD 8 costs USD 48 and leaves 10 for the return. With initial fuel valued at USD 6/gal, the return burns USD 36 of fuel. Both flights plus a 40-minute visit take 100 minutes; ending fuel is 5 US gal.

## Limits

No live weather, terrain clearance, airspace, operational routing, runway performance, maintenance, crew or fee modeling. Constant wind, phase speeds and flows are scenario assumptions, not performance charts. No claims of public access, available fuel, operating hours or suitability. Source refresh time is not the observation date of each facility. Map scale, aircraft artwork and pin visibility are not evidence of service or safety.

## Cartographic sources

- Online streets: [OpenStreetMap](https://www.openstreetmap.org/copyright), subject to its [tile usage policy](https://operations.osmfoundation.org/policies/tiles/). Use only for interactive views; revisit the provider before high-traffic deployment.
- Local regional context: [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) (public domain). To rebuild, download [states](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_1_states_provinces.geojson), [rivers](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_rivers_lake_centerlines.geojson), and [places](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_populated_places_simple.geojson) into `data/raw` as `states.geojson`, `rivers.geojson`, and `places.geojson`. Run `python pipeline/context.py`. Context includes features intersecting the southeastern reference extent by vertex and rounds coordinates to three decimal places. It is optional for new geographic scopes.
- Banner photograph: [Views of the Blue Mountains](https://commons.wikimedia.org/wiki/File:Views_of_the_Blue_Mountains.jpg) by Thomas Kirchel, taken in Cleveland, Greenville County, SC, on April 2, 2023. The locally bundled, resized image is cropped responsively and displayed under a contrast overlay. Image and banner adaptation: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
