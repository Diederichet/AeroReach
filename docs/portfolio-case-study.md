# AeroReach · Which constraint limits access?

**Decision.** A traveler starting at Greenville Downtown has two hours and $100. Would another half hour or another $20 make more destinations accessible?

**Approach.** AeroReach runs the same one-way simulation against 2,791 other fixed-wing airports in the regional OurAirports snapshot. A Cessna 172S starts with 24 US gal and must retain 4. The analysis uses calm air, direct routes, ten engine-running ground minutes, five minutes of final processing, fuel at $6/US gal and zero hourly rental. Each airport must pass the fuel, time and cost checks on its own.

| Allowance   |  $100 |  $120 |
| ----------- | ----: | ----: |
| 120 minutes |   973 |   973 |
| 150 minutes | 1,010 | 1,349 |

**Finding.** Spending another $20 buys no additional choices at two hours. Extending the time allowance alone adds 37. Changing both limits admits 376 more airports than the original combination. The value of a higher spending cap depends on having enough time to use it. Counting rejection reasons separately would miss this interaction because one airport can fail several checks.

![Time and spending heatmap with a selected alternative and its underlying trip measures](analysis1440.png)

## Engineering the analysis

- **Data quality.** The Python pipeline joins runway records by airport ID and preserves missing values, source hashes and snapshot counts. A stable denominator makes comparisons reproducible.
- **Model consistency.** One TypeScript ledger drives the trip editor, destination evaluation and comparison metrics. Sweeps replace individual assumptions while holding the remaining inputs fixed. Tests reconcile the results with direct engine calls.
- **Responsiveness.** A two-variable grid multiplies the work of a regional scan. The browser validates sample counts, executes sweeps in a worker, reuses repeated assumptions and terminates superseded requests. Charts have table equivalents.
- **Numerical reliability.** Two aircraft can change relative speed as a short route transitions into cruise. The distance solver checks those transitions separately and replays a candidate crossing. Missing or infeasible results carry explanations.

**Reproduce it.** In Insights, select **Six analytical studies → Which limits exclude destinations? → Test this scenario**. Compare the four cells above, then change the rental rate and repeat. The [methodology](methodology.md#scenario-analysis) lists the inputs and numerical domains. Run `npm test -- analysis` to check the figures against the release snapshot.

**Scope.** The count measures modeled airport choices. It excludes ground transfers, real-time conditions, operating permission, payload compatibility and airport suitability. The result supports an educational budget discussion only.
