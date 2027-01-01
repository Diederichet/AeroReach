import { useState } from "react";
import { regionName } from "../domain/models";
import { bandOf, bandLabel, groups } from "../simulation/discovery";
import { duration, type Row, type Scenario } from "../simulation/reach";
export function DiscoveryCards({
  rows,
  s,
  select,
  saved,
}: {
  rows: Row[];
  s: Scenario;
  select: (r: Row) => void;
  saved: Set<number>;
}) {
  const places = groups(rows);
  const [n, page] = useState(0),
    current = Math.min(n, Math.max(0, Math.ceil(places.length / 12) - 1));
  return (
    <section className="panel content">
      <h2>Destination discovery cards</h2>
      <p>
        {places.length} groups · {rows.length} airport records. Grouped by
        reported municipality and region, not a final travel destination. No
        road routes or city-center travel times are modeled.
      </p>
      <div className="discovery-cards">
        {places.slice(current * 12, current * 12 + 12).map((group) => {
          const a = group[0]!.a;
          return (
            <article className="panel content" key={a.id}>
              <small>{regionName(a.region)}</small>
              <h3>{a.municipality ?? "Municipality not reported"}</h3>
              <small>
                {group.filter((r) => !r.reasons.length).length} within limits /{" "}
                {group.length} shown
              </small>
              {group.map((r) => (
                <div key={r.a.id}>
                  <button onClick={() => select(r)}>
                    {r.a.ident} · {r.a.name}
                    {saved.has(r.a.id) ? " · bookmarked" : ""}
                  </button>
                  <p>
                    {r.metrics
                      ? duration(r.metrics, s).toFixed(1) +
                        " min · USD " +
                        r.metrics.cost.toFixed(2)
                      : "Estimate unavailable"}{" "}
                    · {r.reasons.join(" · ") || "Within limits"}
                  </p>
                </div>
              ))}
            </article>
          );
        })}
      </div>
      {places.length > 12 && (
        <div className="pager">
          <button disabled={!current} onClick={() => page(current - 1)}>
            Previous groups
          </button>{" "}
          {current + 1} / {Math.ceil(places.length / 12)}{" "}
          <button
            disabled={(current + 1) * 12 >= places.length}
            onClick={() => page(current + 1)}
          >
            Next groups
          </button>
        </div>
      )}
    </section>
  );
}
export function GeographyCharts({
  rows,
  s,
  edges,
}: {
  rows: Row[];
  s: Scenario;
  edges: number[];
}) {
  const counts = new Map<string, number>();
  const maxDistance = rows.reduce((n, r) => Math.max(n, r.metrics!.modeled), 1);
  const municipalities = Math.max(
    1,
    groups(rows.filter((r) => r.a.municipality)).length,
  );
  for (const r of rows)
    counts.set(r.a.region, (counts.get(r.a.region) ?? 0) + 1);
  const bands = edges
    .concat(Infinity)
    .map((_, i) =>
      rows.filter((r) => bandOf(duration(r.metrics!, s), edges) === i),
    );
  return (
    <>
      <h3>Where are the qualifying airports?</h3>
      <ul>
        {[...counts].sort().map(([state, count]) => (
          <li key={state}>
            {regionName(state)} · {count}{" "}
            <meter
              max={Math.max(1, rows.length)}
              value={count}
              aria-label={state}
            />
          </li>
        ))}
      </ul>
      <h3>How does modeled distance vary with travel time?</h3>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Selected clock (min)</th>
              <th>Airports</th>
              <th>Reported municipalities</th>
              <th>Mean modeled distance (NM)</th>
            </tr>
          </thead>
          <tbody>
            {bands.map((band, i) => {
              const towns = groups(band.filter((r) => r.a.municipality)).length;
              const mean = band.length
                ? band.reduce((n, r) => n + r.metrics!.modeled, 0) / band.length
                : null;
              return (
                <tr key={i}>
                  <th>{bandLabel(i, edges)}</th>
                  <td>{band.length}</td>
                  <td>
                    {towns}{" "}
                    <meter
                      aria-label={"Municipalities " + bandLabel(i, edges)}
                      value={towns}
                      max={municipalities}
                    />
                  </td>
                  <td>
                    {mean === null ? (
                      "—"
                    ) : (
                      <>
                        {mean.toFixed(1)}{" "}
                        <meter
                          aria-label={"Mean distance " + bandLabel(i, edges)}
                          value={mean}
                          max={maxDistance}
                        />
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
