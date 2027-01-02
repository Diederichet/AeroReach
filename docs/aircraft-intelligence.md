# Aircraft Intelligence

Open **Aircraft comparison** from the workspace. The initial comparison copies the current simulator itinerary, including stop activities, purchases, prices and fees. Edit the trip in Trip Simulator before starting a comparison. The selectable cruise-only mode retains the original three illustrative profiles and still-air estimates.

## Designing an experiment

| Mode           | Shared inputs                                                                           | Variables                                                                               |
| -------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Same itinerary | Departure, stops, clocks, wind, distance multiplier, prices and travelers               | Two to seven bundled or locally saved aircraft, their costs and normalized fuel         |
| Same budgets   | Departure, fixed-wing candidate universe, wind, reserve policy and active budget limits | Aircraft performance, starting fuel and cost model                                      |
| Same aircraft  | Aircraft chosen in the first row and the itinerary                                      | Two to seven sets of wind speed, direction, distance multiplier, starting fuel or rates |

Equal gallons compare a fixed fuel allocation. Equal percentages scale fuel with usable tank size. Full tanks explore each aircraft’s modeled capacity. Individual quantities describe specific starting loads. An out-of-capacity quantity makes that row incompatible. Reserve gallons impose one inventory threshold. Endurance converts cruise minutes to gallons using each profile’s assumed cruise burn. The conversion does not simulate a reserve flight phase. Payload, seating capacity and weight and balance are outside this analysis.

## Time, fuel and money

The production trip ledger supplies direct and modeled distances, airborne and engine clocks, elapsed time, fuel inventory and refueling expenditure. Reserve compliance checks each stop before purchases. The final margin can be positive after an earlier reserve violation. Inspect the status and engine notes alongside the final value.

Aircraft comparison uses user-entered USD per engine hour. The separate Saved trips view retains each itinerary’s own billing basis. No charges come from live quotes. The comparison retains itinerary fees and uses its own selected cost model, rate and traveler count. Dry rental and operating scenarios add the consumed fuel value to the hourly charge and fees. Wet rental includes fuel in the rate and adds unreimbursed fuel purchases and fees. Fuel only includes consumption and stop fees. Refueling expenditure is reported separately. A blank rate leaves total-dependent metrics unavailable. An explicit zero is a known rate.

Time saved equals baseline elapsed time minus scenario elapsed time. Additional cost equals scenario total minus baseline total. Divide the cost difference by positive hours saved to obtain incremental USD per hour saved. A negative ratio means a faster scenario also costs less. Slower or equal trips have no cost per hour saved. Per-mile costs use modeled nautical miles. Per-traveler costs split total cost equally. A dash denotes an unavailable comparison or denominator.

The scatter plot minimizes elapsed time and total cost. A point is dominated when another eligible, fully priced row does at least as well on both measures and strictly better on one. Exact ties can both be efficient. Fuel burn and other priorities can still distinguish them.

## Accessibility

Each candidate is a separate one-way production reach simulation. The origin is excluded. Comparisons use the current snapshot’s fixed-wing universe, route multiplier, a constant wind, the departure fuel price, ten minutes of ground engine time and five minutes of final processing. Fees and fuel purchases from the multi-stop itinerary apply only in itinerary modes. Wind direction is degrees true, measured from the direction of origin.

Select elapsed time, spending or both. Each curve samples five thresholds through its configured maximum, retaining the other constraint when enabled. Counts are discrete at the sampled budgets. The selected budget governs counts, set comparisons and contours. Municipalities use region and the trimmed, lowercased reported name together. Missing names do not count. The maximum is the longest qualifying modeled itinerary. For each summary metric the difference is scenario minus baseline and the percent difference divides by the baseline value. A zero baseline leaves the percentage undefined.

The calm-wind and full-tank rows independently change one input. Shared and exclusive identifiers require at least two compatible rows. Added and lost destinations use the selected baseline. The overlaid geographic contours use the production bearing sampler and bisection solver. They approximate model boundaries and do not establish airport availability or operational suitability.

## Reopen a run

Save a comparison with a name in this browser. Saving that name again replaces a compatible entry. Unreadable or incompatible entries are preserved. Choose a new name to save separately. Duplicate creates a separately named copy. Export the JSON to move the experiment between browsers, then import it in the comparison library. Each file carries its schema, engine identifier, snapshot metadata and input hashes, complete profile values and evidence, policies, baseline, budgets, rental assumptions and itinerary. The current engine reruns the inputs. Opening a comparison requires the matching engine and snapshot. User-defined profiles travel inside the file.

Run the comparison regression tests with `npm test -- intelligence`. The browser suite exercises the production build in desktop and mobile Chromium.
