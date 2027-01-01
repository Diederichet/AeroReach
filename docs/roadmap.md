# Development roadmap

## Delivered foundation

Static regional inventory, reproducible airport/runway ingest, interactive map with local fallback, searchable metadata, great-circle travel estimates, time-budget exploration, comparable generic aircraft assumptions, tests and a Pages delivery workflow.

The trip simulator now has versioned type-specific scenarios, independent stop activities, continuous fuel accounting, a wind triangle, browser saves and ledger exports. Destination Explorer evaluates the trip model against the regional inventory, with directional contours, sensitivity analyses and scenario transfer. The cruise-only comparisons remain available.

## Next increments, in order

Trip Intelligence includes field-level aircraft evidence, independent vertical rates, study baselines, editable turnaround presets, four reproducible travel examples, expense and cash accounting, local timeline clocks, portable saved scenarios and print reporting. Side-by-side comparison of entire saved trips remains future work.

1. **Data refresh discipline (implemented).** Use the [candidate comparison and review procedure](destination-intelligence.md) before accepting changes. Individual runway records and optional same-runway filtering now accompany the regional inventory.
2. **Model sensitivity.** Compare saved trip scenarios side by side.
3. **Accessibility analytics.** Add region-to-region comparisons for equal budgets, reporting denominator, filters and snapshot date.
4. **Geographic expansion (assessed, not released).** The US benchmark measured higher transfer, worker, rendering and memory costs and found invalid source widths. Prototype partitioning and viewport reduction, extend offline cartography and review source exceptions before changing the default geography.
5. **Profile evidence.** Expand the coverage of model-specific operating conditions and fuel-flow references. Do not translate simulation outputs into operational recommendations.

These increments are not presented as available controls in the application.
