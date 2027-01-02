import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  BarChart,
  Bar,
} from "recharts";
import {
  MapContainer,
  Pane,
  CircleMarker,
  Polygon,
  Tooltip as MapTip,
} from "react-leaflet";
import { ContextLayer } from "./AirportMap";
import { Bars } from "./TravelCosts";
import {
  compareSets,
  delta,
  differences,
  efficient,
  type Comparison,
  type Metrics,
  type Results,
} from "../simulation/intelligence";
import type { ReactNode } from "react";

const colors = [
  "#065f54",
  "#943f20",
  "#53479c",
  "#275f99",
  "#8c345e",
  "#58652a",
  "#7c5815",
];
const format = (n: number | null | undefined) =>
  n == null ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: 2 });
function Matrix({
  labels,
  rows,
}: {
  labels: string[];
  rows: [string, ReactNode[]][];
}) {
  return (
    <div
      className="table-scroll"
      role="region"
      aria-label="Comparison matrix"
      tabIndex={0}
    >
      <table>
        <thead>
          <tr>
            <th>Measure</th>
            {labels.map((label, i) => (
              <th scope="col" key={i}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([k, values]) => (
            <tr key={k}>
              <th scope="row">{k}</th>
              {values.map((v, i) => (
                <td key={i}>{v ?? "—"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
const measures: [string, keyof Omit<Metrics, "eligible" | "warnings">][] = [
  ["Direct distance (NM)", "direct"],
  ["Modeled distance (NM)", "modeled"],
  ["Airborne (min)", "air"],
  ["Engine running (min)", "engine"],
  ["Elapsed (min)", "time"],
  ["Burned (US gal)", "burn"],
  ["Remaining (US gal)", "remaining"],
  ["Final reserve margin (US gal)", "margin"],
  ["Fuel consumed (USD)", "value"],
  ["Refueling expenditure (USD)", "expenditure"],
  ["Total trip cost (USD)", "cost"],
  ["USD per modeled NM", "perNm"],
  ["USD per traveler", "perTraveler"],
];
export function AircraftResults({ c, rows }: { c: Comparison; rows: Results }) {
  const labels = rows.map(
    (r, i) => r.label + (i === c.baseline ? " (baseline)" : ""),
  );
  const matrix: [string, ReactNode[]][] = [
    [
      "Status",
      rows.map(
        (r) =>
          r.error ??
          (r.trip && !r.trip.eligible
            ? "Reserve violated"
            : r.trip?.cost === null
              ? "Hourly rate missing"
              : "Evaluated"),
      ),
    ],
  ];
  matrix.push(
    ["Starting fuel (US gal)", rows.map((r) => format(r.fuel?.startingGal))],
    ["Required reserve (US gal)", rows.map((r) => format(r.fuel?.reserveGal))],
  );
  if (c.mode === "Accessibility")
    return <AccessResults c={c} rows={rows} labels={labels} matrix={matrix} />;
  const trips = rows.flatMap((r) => (r.trip ? [r.trip] : []));
  const base = rows[c.baseline]?.trip;
  const points = rows.flatMap((r, i) =>
    r.trip?.eligible && r.trip.cost != null
      ? [
          {
            name: labels[i],
            time: r.trip.time,
            cost: r.trip.cost,
            front: efficient(r.trip, trips),
          },
        ]
      : [],
  );
  const deltas = rows.map((r) => (r.trip ? differences(r.trip, base) : null));
  for (const [title, key] of measures)
    matrix.push([title, rows.map((r) => format(r.trip?.[key]))]);
  matrix.push(
    ["Time saved (min)", deltas.map((d) => format(d?.saved))],
    ["Additional cost (USD)", deltas.map((d) => format(d?.extra))],
    [
      "Incremental USD per hour saved",
      deltas.map((d) => format(d?.incremental)),
    ],
    [
      "Time / cost frontier",
      rows.map((r) =>
        r.trip?.eligible && r.trip.cost != null
          ? efficient(r.trip, trips)
            ? "Efficient"
            : "Dominated"
          : "—",
      ),
    ],
    ["Engine notes", rows.map((r) => r.trip?.warnings.join(" ") || "—")],
  );
  return (
    <>
      <Matrix labels={labels} rows={matrix} />
      {!points.length && (
        <p>
          No reserve-compliant trip has a complete cost. Check fuel and hourly
          rates in the matrix.
        </p>
      )}
      {points.length > 0 && (
        <>
          <h3>Elapsed time versus total cost</h3>
          <p>
            Lower values favor shorter or cheaper trips. Efficient points have
            no compatible, fully priced alternative that matches or improves
            both measures and improves at least one.
          </p>
          <ResponsiveContainer width="100%" height={300}>
            <ScatterChart margin={{ bottom: 20, right: 25 }}>
              <CartesianGrid />
              <XAxis type="number" dataKey="time" name="Elapsed" unit=" min" />
              <YAxis
                type="number"
                dataKey="cost"
                name="Cost"
                tickFormatter={(n) => "$" + format(n)}
              />
              <Tooltip
                cursor={false}
                content={({ payload }) =>
                  payload?.length ? (
                    <div className="panel content">
                      {payload[0]?.payload.name} ·{" "}
                      {format(payload[0]?.payload.time)} min · USD{" "}
                      {format(payload[0]?.payload.cost)}
                    </div>
                  ) : null
                }
              />
              <Legend />
              <Scatter
                name="Other priced trips"
                data={points.filter((p) => !p.front)}
                fill="#999"
              />
              <Scatter
                name="Pareto frontier"
                line
                shape="diamond"
                data={points
                  .filter((p) => p.front)
                  .sort((a, b) => a.time - b.time)}
                fill={colors[0]}
              />
            </ScatterChart>
          </ResponsiveContainer>
        </>
      )}
      <h3>Fuel burned (US gal)</h3>
      <Bars
        rows={rows.flatMap((r, i) =>
          r.trip ? [[labels[i]!, r.trip.burn] as [string, number]] : [],
        )}
        unit="US gal"
      />
    </>
  );
}
type AccessProps = {
  c: Comparison;
  rows: Results;
  labels: string[];
  matrix: [string, ReactNode[]][];
};
function AccessResults({ c, rows, labels, matrix: status }: AccessProps) {
  const matrix = [...status];
  const base = rows[c.baseline]?.access;
  const eligible = rows.flatMap((r) => (r.access ? [r.access] : []));
  const sets = eligible.map((r) => new Set(r.ids));
  const shared =
    eligible[0]?.ids.filter((id) => sets.every((s) => s.has(id))) ?? [];
  const summary: [
    string,
    (r: NonNullable<Results[number]["access"]>) => number | null,
  ][] = [
    ["Qualifying airports", (r) => r.ids.length],
    ["Airports with calm wind", (r) => r.calm],
    ["Airports with full tanks", (r) => r.full],
    ["Municipalities", (r) => r.municipalities],
    ["States", (r) => r.states],
    ["Maximum modeled NM", (r) => r.max],
  ];
  for (const [name, get] of summary) {
    matrix.push(
      [name, rows.map((r) => format(r.access && get(r.access)))],
      [
        name + " change (absolute / %)",
        rows.map((r) => {
          const n = r.access && get(r.access),
            b = base && get(base);
          if (n == null || b == null) return "—";
          const d = delta(n, b);
          return (
            format(d.absolute) +
            " / " +
            (d.percent === null ? "—" : format(d.percent) + "%")
          );
        }),
      ],
    );
  }
  const bounds = eligible.flatMap((r) => r.points);
  const increments = rows.flatMap((r, i) =>
    r.access && base
      ? [{ name: labels[i], airports: r.access.ids.length - base.ids.length }]
      : [],
  );
  return (
    <>
      <Matrix labels={labels} rows={matrix} />
      {(["timeCurve", "costCurve"] as const).map((key) => {
        const time = key === "timeCurve";
        const chart = [0, 0.25, 0.5, 0.75, 1].map((f, j) =>
          Object.fromEntries([
            ["budget", f * (time ? c.minutes : c.budget)],
            ...rows.map((r, i) => ["s" + i, r.access?.[key][j] ?? null]),
          ]),
        );
        return (
          <section key={key}>
            <h3>
              {time ? "Elapsed time (min)" : "Spending (USD)"} and qualifying
              airports
            </h3>
            <p>
              The other budget applies when enabled. Counts include the reserve
              requirement.
            </p>
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={chart}>
                <CartesianGrid />
                <XAxis dataKey="budget" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend />
                {rows.map((_, i) => (
                  <Line
                    key={i}
                    dataKey={"s" + i}
                    name={labels[i]}
                    stroke={colors[i]}
                    isAnimationActive={false}
                    type="linear"
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
            <details>
              <summary>Budget and airport counts</summary>
              <Matrix
                labels={labels}
                rows={chart.map((r) => [
                  format(r.budget) + (time ? " min" : " USD"),
                  rows.map((_, i) => format(r["s" + i])),
                ])}
              />
            </details>
          </section>
        );
      })}
      <h3>Airport count relative to baseline</h3>
      <ResponsiveContainer
        width="100%"
        height={Math.max(150, 45 * increments.length)}
      >
        <BarChart data={increments} layout="vertical">
          <XAxis type="number" allowDecimals={false} />
          <YAxis
            dataKey="name"
            type="category"
            width={115}
            tick={{ fontSize: 11 }}
            interval={0}
          />
          <Tooltip />
          <Bar isAnimationActive={false} dataKey="airports" fill={colors[0]} />
        </BarChart>
      </ResponsiveContainer>
      <h3>Reachability contours</h3>
      <p>
        Approximate limits at the selected budgets from {c.trip.departure}.
        Airport counts use individual simulations. Regional atlas from Natural
        Earth.
      </p>
      {bounds.length > 0 && (
        <div className="map-frame">
          <MapContainer
            bounds={bounds}
            boundsOptions={{ padding: [12, 12], maxZoom: 9 }}
            scrollWheelZoom={false}
          >
            <ContextLayer places={false} />
            <Pane name="aircraft-contours" style={{ zIndex: 450 }}>
              {rows.map(
                (r, i) =>
                  r.access && (
                    <Polygon
                      key={i}
                      positions={r.access.points}
                      pathOptions={{
                        color: colors[i],
                        fillOpacity: 0.035,
                        dashArray: i % 2 ? "6 3" : undefined,
                      }}
                    >
                      <MapTip>{labels[i]}</MapTip>
                    </Polygon>
                  ),
              )}
              {eligible[0] && (
                <CircleMarker
                  center={eligible[0].origin}
                  radius={4}
                  pathOptions={{ color: "#102f32", fillOpacity: 1 }}
                >
                  <MapTip permanent>{c.trip.departure}</MapTip>
                </CircleMarker>
              )}
            </Pane>
          </MapContainer>
        </div>
      )}
      <p>
        {labels.map((l, i) => (
          <b key={i} style={{ color: colors[i], marginRight: 12 }}>
            {l}
          </b>
        ))}
      </p>
      {eligible.length < 2 ? (
        <p>
          At least two compatible scenarios are required to identify shared and
          exclusive destinations.
        </p>
      ) : (
        <>
          <details>
            <summary>
              Shared by all {eligible.length} evaluated scenarios (
              {shared.length})
            </summary>
            {shared.join(", ") || "None"}
          </details>
          {rows.map((r, i) => {
            if (!r.access) return null;
            const unique = r.access.ids.filter(
              (id) => sets.filter((s) => s.has(id)).length === 1,
            );
            const pair = base && compareSets(r.access.ids, base.ids);
            return (
              <details key={i}>
                <summary>
                  {labels[i]} · {unique.length} exclusive destinations
                </summary>
                <p>Exclusive · {unique.join(", ") || "None"}</p>
                {pair &&
                  Object.entries(pair).map(([k, ids]) => (
                    <p key={k}>
                      {k} versus baseline ({ids.length}) ·{" "}
                      {ids.join(", ") || "None"}
                    </p>
                  ))}
              </details>
            );
          })}
        </>
      )}
    </>
  );
}
