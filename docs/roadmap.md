# Development roadmap

## Delivered foundation

Static regional inventory, reproducible airport/runway ingest, interactive map with local fallback, searchable metadata, great-circle travel estimates, time-budget exploration, comparable generic aircraft assumptions, tests and a Pages delivery workflow.

The trip simulator now has versioned type-specific scenarios, independent stop activities, continuous fuel accounting, a wind triangle, browser saves and ledger exports. Destination Explorer evaluates the trip model against the regional inventory, with directional contours, sensitivity analyses and scenario transfer. The cruise-only comparisons remain available.

## Next increments, in order

1. **Data refresh discipline.** Add a source-diff report before accepting changes (added/removed IDs, code changes, runway changes and missingness by state). Gate publication on reviewing material differences.
2. **Model sensitivity.** Compare saved trip scenarios side by side.
3. **Accessibility analytics.** Add region-to-region comparisons for equal budgets, reporting denominator, filters and snapshot date.
4. **Expand geography.** Benchmark nationwide payload, search and map interaction before partitioning assets or adding a spatial index. Extend offline cartography independently. Validate international region labels, identifiers, distance/volume display units and currency assumptions with real non-US inputs.
5. **Profile evidence.** Expand the coverage of model-specific operating conditions and fuel-flow references. Do not translate simulation outputs into operational recommendations.

These increments are not presented as available controls in the application.
