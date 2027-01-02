import { useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  metrics,
  variables,
  type Experiment,
  type Metric,
  type Sweep,
} from "../simulation/sensitivity";
const fmt = (n?: number) =>
  n == null ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: 3 });
const diff = (n?: number, b?: number) =>
  n == null || b == null ? "—" : (n > b ? "+" : "") + fmt(n - b);
type Point = { x: number; y?: number };
function Plot({
  title,
  x,
  y,
  points,
  scatter = false,
}: {
  title: string;
  x: string;
  y: string;
  points: Point[];
  scatter?: boolean;
}) {
  const axes = (
    <>
      <CartesianGrid stroke="#e1e8e4" />
      <XAxis
        name={x}
        dataKey="x"
        type="number"
        domain={["dataMin", "dataMax"]}
        tickFormatter={fmt}
        tick={{ fontSize: 11 }}
      />
      <YAxis
        name={y}
        dataKey="y"
        type="number"
        width={54}
        domain={["auto", "auto"]}
        tickFormatter={fmt}
        tick={{ fontSize: 11 }}
      />
      <Tooltip
        formatter={(value, name) => [fmt(Number(value)), name]}
        labelFormatter={(v) => x + " · " + fmt(Number(v))}
      />
    </>
  );
  const valid = points.filter((p) => p.y != null && Number.isFinite(p.x));
  return (
    <section className="analysis-plot">
      <h3>{title}</h3>
      <p>
        {y} by {x}
      </p>
      {!valid.length ? (
        <p>Unavailable for this range.</p>
      ) : (
        <ResponsiveContainer width="100%" height={205}>
          {scatter ? (
            <ScatterChart margin={{ right: 18, top: 8 }}>
              {axes}
              <Scatter data={valid} fill="#136855" isAnimationActive={false} />
            </ScatterChart>
          ) : (
            <LineChart data={points} margin={{ right: 18, top: 8 }}>
              {axes}
              <Line
                dataKey="y"
                name={y}
                stroke="#136855"
                strokeWidth={2.5}
                dot={{ r: 3 }}
                isAnimationActive={false}
              />
            </LineChart>
          )}
        </ResponsiveContainer>
      )}
    </section>
  );
}
export function SweepResults({ e, result }: { e: Experiment; result: Sweep }) {
  const [metric, select] = useState<Metric>(
      e.x.key === "dwell" ? "groundShare" : "count",
    ),
    [index, pick] = useState(result.cells.length - 1);
  const { cells, baseline, bins, x, y } = result;
  const first = variables[e.x.key],
    second = e.y && variables[e.y.key];
  const selected = cells[index]!;
  const values = cells.flatMap((r) => r.sample[metric] ?? []);
  const min = Math.min(...values),
    max = Math.max(...values);
  const base = baseline[metric];
  const influences = result.influence
    .map((r) => {
      const low = r.low[metric],
        high = r.high[metric];
      return {
        ...r,
        low,
        high,
        span: low == null || high == null ? null : Math.abs(high - low),
      };
    })
    .sort((a, b) => (b.span ?? -1) - (a.span ?? -1));
  const extent = Math.max(
    1e-9,
    ...influences.flatMap((r) =>
      [r.low, r.high].map((n) =>
        n == null || base == null ? 0 : Math.abs(n - base),
      ),
    ),
  );
  const names = Object.keys(metrics) as Metric[];
  const scatter = (a: Metric, b: Metric) =>
    cells.map((r) => ({ x: r.sample[a] ?? NaN, y: r.sample[b] }));
  return (
    <>
      <section className="panel content">
        <div className="analysis-head">
          <h2>Sensitivity results</h2>
          <label>
            Output measure
            <select
              value={metric}
              onChange={(ev) => select(ev.target.value as Metric)}
            >
              {names.map((k) => (
                <option key={k} value={k}>
                  {metrics[k]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p>
          {values.length} of {cells.length} combinations returned this measure.{" "}
          {values.length > 0 && (
            <>
              Sampled range{" "}
              <strong>
                {fmt(min)} to {fmt(max)}
              </strong>
              .{" "}
            </>
          )}
          Counts cover {fmt(result.total)} fixed-wing candidates. Route measures
          refer to {e.origin} → {e.target}.
        </p>
        {baseline.error && (
          <p role="alert">Baseline unavailable. {baseline.error}</p>
        )}
        {e.x.key === "direction" && !e.values.wind && e.y?.key !== "wind" && (
          <p>
            With wind speed at zero, direction has no effect. Set a positive
            wind speed in Baseline inputs and units to test direction.
          </p>
        )}
        {e.y ? (
          <div
            className="table-scroll"
            tabIndex={0}
            role="region"
            aria-label="Sensitivity heatmap"
          >
            <table className="heat">
              <caption>
                {metrics[metric]} · darker cells indicate larger values. Select
                a cell to compare.
              </caption>
              <thead>
                <tr>
                  <th>
                    {second} ↓ / {first} →
                  </th>
                  {x.map((v) => (
                    <th key={v}>{fmt(v)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {y.map((v, j) => (
                  <tr key={v}>
                    <th scope="row">{fmt(v)}</th>
                    {x.map((a, i) => {
                      const n = j * x.length + i,
                        r = cells[n]!,
                        value = r.sample[metric],
                        intensity =
                          value == null ? 0 : (value - min) / (max - min || 1);
                      return (
                        <td key={a}>
                          <button
                            aria-pressed={n === index}
                            title={r.sample.status}
                            onClick={() => pick(n)}
                            style={{
                              background:
                                value == null
                                  ? "#f2e7db"
                                  : `hsl(166 49% ${95 - intensity * 71}%)`,
                              color: intensity > 0.6 ? "white" : "#102825",
                            }}
                          >
                            {fmt(value)}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Plot
            title="One-variable response"
            x={first}
            y={metrics[metric]}
            points={x.map((v, i) => ({ x: v, y: cells[i]!.sample[metric] }))}
          />
        )}
        <p>
          Each point represents a simulated input. Changes between samples can
          be uneven. Dashes mark unavailable outputs. Check the route status
          below for exclusions.
        </p>
        <h3>Baseline and alternative</h3>
        <label>
          Alternative sample
          <select
            value={index}
            onChange={(ev) => pick(Number(ev.target.value))}
          >
            {cells.map((r, i) => (
              <option key={i} value={i}>
                {first} · {fmt(r.x)}{" "}
                {second && " / " + second + " · " + fmt(r.y)}
              </option>
            ))}
          </select>
        </label>
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Baseline versus alternative"
        >
          <table>
            <thead>
              <tr>
                <th>Measure</th>
                <th>Baseline</th>
                <th>Alternative</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>Route status</th>
                <td>{baseline.status}</td>
                <td>{selected.sample.status}</td>
                <td>—</td>
              </tr>
              {names.map((k) => (
                <tr key={k}>
                  <th scope="row">{metrics[k]}</th>
                  <td>{fmt(baseline[k])}</td>
                  <td>{fmt(selected.sample[k])}</td>
                  <td>{diff(selected.sample[k], baseline[k])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!baseline.error && (
          <details>
            <summary>Baseline sector counts and exclusion reasons</summary>
            <p>
              Bearings fall into 90° sectors centered on each cardinal
              direction. Exclusions can overlap. Fuel exhaustion halts further
              checks.
            </p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Measure</th>
                    <th>Airports</th>
                  </tr>
                </thead>
                <tbody>
                  {["North", "East", "South", "West"].map((direction, i) => (
                    <tr key={direction}>
                      <th>Qualifying · {direction}</th>
                      <td>{fmt(result.directions[i])}</td>
                    </tr>
                  ))}
                  {Object.entries(result.limits).map(([k, n]) => (
                    <tr key={k}>
                      <th>Excluded · {k}</th>
                      <td>{fmt(n)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
        <h3>Parameter influence</h3>
        <p>
          Each bar spans the changes at one input’s minimum and maximum with the
          others at baseline. The center is zero change in{" "}
          {metrics[metric].toLowerCase()}. Interior peaks can exceed these
          endpoints.
        </p>
        {influences.map((r) => {
          const offsets = [r.low, r.high].map((n) =>
            n == null || base == null ? 0 : (50 * (n - base)) / extent,
          );
          return (
            <div key={r.key}>
              <strong>{variables[r.key]}</strong>
              <div className="tornado" aria-hidden="true">
                {base != null && r.span != null && (
                  <i
                    style={{
                      left: 50 + Math.min(...offsets) + "%",
                      width: Math.abs(offsets[1]! - offsets[0]!) + "%",
                    }}
                  />
                )}
              </div>
            </div>
          );
        })}
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Variable</th>
                <th>Change at min</th>
                <th>Change at max</th>
              </tr>
            </thead>
            <tbody>
              {influences.map((r) => (
                <tr key={r.key}>
                  <th>{variables[r.key]}</th>
                  <td>{diff(r.low, base)}</td>
                  <td>{diff(r.high, base)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel content">
        <h2>Budget and trip tradeoffs</h2>
        <div className="analysis-charts">
          <Plot
            title="Accessibility over time"
            x="Elapsed limit (min)"
            y="Airports"
            points={bins.map((b) => ({ x: b.time, y: b.byTime }))}
          />
          <Plot
            title="Accessibility by spending"
            x="Limit (USD)"
            y="Airports"
            points={bins.map((b) => ({ x: b.cost, y: b.byCost }))}
          />
          <Plot
            title="Duration and cost"
            x="Elapsed (min)"
            y="Cost (USD)"
            scatter
            points={scatter("elapsed", "cost")}
          />
          <Plot
            title="Reserve margin and distance"
            x="Modeled distance (NM)"
            y="Margin (US gal)"
            scatter
            points={scatter("distance", "margin")}
          />
        </div>
        <p>
          Budget curves hold the other baseline limit fixed. Dots show completed
          route simulations across the grid, including trips beyond budget or
          below reserve. Identical points overlap.
        </p>
        <details>
          <summary>Budget curve data</summary>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Minutes</th>
                  <th>Airports</th>
                  <th>USD</th>
                  <th>Airports</th>
                </tr>
              </thead>
              <tbody>
                {bins.map((b, i) => (
                  <tr key={i}>
                    <td>{fmt(b.time)}</td>
                    <td>{b.byTime}</td>
                    <td>{fmt(b.cost)}</td>
                    <td>{b.byCost}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
        <details open={values.length !== cells.length}>
          <summary>All grid inputs, results and exclusions</summary>
          <div
            className="table-scroll"
            tabIndex={0}
            role="region"
            aria-label="Grid data"
          >
            <table>
              <thead>
                <tr>
                  <th>{first}</th>
                  {second && <th>{second}</th>}
                  {names.map((k) => (
                    <th key={k}>{metrics[k]}</th>
                  ))}
                  <th>Route status</th>
                </tr>
              </thead>
              <tbody>
                {cells.map((r, i) => (
                  <tr key={i}>
                    <th>{fmt(r.x)}</th>
                    {second && <td>{fmt(r.y)}</td>}
                    {names.map((k) => (
                      <td key={k}>{fmt(r.sample[k])}</td>
                    ))}
                    <td>{r.sample.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
    </>
  );
}
