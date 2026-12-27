# Development roadmap

## Delivered foundation

Static regional inventory, reproducible airport/runway ingest, interactive map with local fallback, searchable metadata, great-circle travel estimates, time-budget exploration, comparable generic aircraft assumptions, tests and a Pages delivery workflow.

## Next increments, in order

1. **Data refresh discipline.** Add a source-diff report before accepting changes (added/removed IDs, code changes, runway changes and missingness by state). Gate publication on reviewing material differences.
2. **Model sensitivity.** Add explicit user-supplied headwind and fixed ground-time scenarios. Keep cruise-only results available as a baseline; show how a change affects time, fuel and cost with regression examples.
3. **Accessibility analytics.** Add distributions and region-to-region comparisons for equal budgets, reporting denominator, filters and snapshot date. Introduce scenario export before saving complex preferences.
4. **Expand geography.** Benchmark nationwide payload, search and map interaction before partitioning assets or adding a spatial index. Extend offline cartography independently. Validate international region labels, identifiers, distance/volume display units and currency assumptions with real non-US inputs.
5. **Richer profiles, with evidence.** Version aircraft assumptions and attach citations and operating conditions to any future type-specific values. Do not translate simulation outputs into operational recommendations.

These increments are not presented as available controls in the application.
