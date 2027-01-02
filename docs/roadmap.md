# Development roadmap

## Delivered

- **Trip Intelligence** introduced multi-stop itineraries, destination activities, a continuous fuel ledger, editable performance evidence, expense and cash reporting, local clocks, print and portable trip snapshots.
- **Destination Intelligence** added map, table and discovery views, time bands, runway-level filters, collections and common-universe departure comparisons. The [data review procedure](destination-intelligence.md) covers staged refreshes, source differences and regional benchmarks.
- **Aircraft Intelligence and scenario analysis** added normalized comparisons for two to seven profiles, time and cost tradeoffs, controlled sweeps, break-even calculations, side-by-side saved trips and six reproducible investigations. The simplified cruise comparison remains available.

## Recommended 1.3 sequence

1. **Strengthen the inputs.** Review aircraft evidence by variant and operating condition. Keep provisional fields labeled and pin existing study outputs before accepting revised defaults.
2. **Compare regions on an explicit denominator.** Define the common inventory, time basis, filters and retrieval date. Validate shared and exclusive sets before adding geographic summaries.
3. **Extend sensitivity to saved multi-stop trips.** Specify which stops inherit a changed assumption, how fuel purchases behave and where reserves apply. Replay independent leg fixtures before exposing new controls.
4. **Reassess geographic expansion.** Repeat the [US assessment](destination-intelligence.md) with partitioned inventory and reduced map rendering. Require a source-exception review and a mobile memory budget before changing coverage.

## Proposed 2.0 integration architecture

Keep the static application, versioned local scenarios and pure trip ledger. Introduce optional adapters at the existing integration boundary. Each adapter would return validated observations with units, source, location, collection time and freshness. Capture the resolved inputs alongside manual overrides and snapshot identifiers before sending an immutable request to a worker. Missing or expired observations should remain explicit, with the current manual workflow available offline.

- **Multimodal transportation** would add separate ground legs, transfer time and costs around the flight ledger.
- **Live weather** and **automated airport pricing** would use independent providers. Prefer published static snapshots where practical. Any future provider requiring secrets would need a separately approved service outside the browser.
- **Route optimization** would search bounded alternatives in a cancellable worker. Each proposed itinerary would pass through the existing simulation and expense checks. Compare tradeoffs against a user-defined baseline.

These are future designs. No integrations, expanded data coverage or operational recommendations ship with this release.
