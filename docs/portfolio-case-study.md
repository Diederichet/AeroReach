# AeroReach · When does another $20 expand airport choice?

A traveler leaving Greenville Downtown has two hours and a $100 spending limit. Is another $20 useful? In this simulation, the answer depends on the time available. **The higher cap adds no airports at two hours and 339 at two and a half hours.**

[Run the interactive study](https://ethandiederich.dev/aeroreach/#analysis/constraints) · [View the source](https://github.com/Diederichet/aeroreach)

![AeroReach heatmap with 150 minutes and $120 selected against the 120-minute, $100 baseline](analysis1440.png)

## A decision hidden in the totals

Each cell counts separate one-way possibilities from Greenville Downtown (KGMU). All 2,791 other fixed-wing airports in the regional snapshot compete against the same pair of limits.

| Time available | $100 cap | $120 cap | Gain from another $20 |
| -------------- | -------: | -------: | --------------------: |
| 120 minutes    |      973 |      973 |                     0 |
| 150 minutes    |    1,010 |    1,349 |                   339 |

Adding 30 minutes alone opens 37 more choices. Raising both limits opens 376. The difference between those gains is the interaction between time and spending. A dashboard that simply counted rejected airports by reason could miss it. A single trip can exceed both limits.

The model uses the Cessna 172S profile, calm air, direct distances, 24 US gal at departure and 4 US gal held in reserve. Every trip includes ten minutes of ground engine time and five minutes of final processing. Fuel costs $6/US gal in this example. Rental, fees and purchases are zero. The cap measures what the traveler could spend on one trip.

## Making a regional result auditable

**Data engineering.** A Python and pandas pipeline filters OurAirports records by region, joins runways by numeric airport ID and preserves unknown values. Source hashes, counts and retrieval time travel with the static snapshot. The browser can reproduce the study without a live data connection to the source.

**Simulation and comparisons.** A TypeScript ledger records time, fuel and expenses by event. The reachability worker evaluates each destination using that same ledger. Visitors can compare two to seven aircraft with explicit fuel and reserve policies or reopen two saved itineraries and inspect exactly which assumptions changed.

**Computation.** A time or spending limit can change the decision while leaving the underlying flight unchanged. For this grid, a Web Worker reuses the candidate estimates and checks each pair of limits. Changing a flight input such as wind requires a new simulation. Editing a running experiment cancels the old request.

**Validation and accessibility.** Independent hand calculations reconcile the fuel ledger and rental charges. Regression tests check all 25 grid cells against individually simulated trips. Each heatmap button announces both inputs and the result. The selected scenario has a numerical comparison table, and the full grid fits a 390-pixel viewport.

<img src="analysis390.png" width="340" alt="Mobile sensitivity results showing all five time columns and five spending limits, with counts printed in each cell">

## Try it

Open the study and choose **Jump to results**. Compare the $100 and $120 rows at 120 and 150 minutes. Under **Baseline inputs and units**, add a dry rental rate and run the analysis again. **Reset scenario** restores the published assumptions.

The inventory spans ten southeastern US states. Airport choice differs from access to a city or address. Ground transportation, live conditions, payload compatibility, permission to use an airport and operational suitability are outside scope. Some aircraft inputs are provisional. This is an educational model and must never be used for flight planning.
