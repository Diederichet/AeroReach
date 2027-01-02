import { useEffect, useMemo, useState } from "react";
import type { Snapshot } from "../domain/models";
import { profiles, type Profile } from "../domain/profiles";
import { readLibrary } from "../storage/trips";
import {
  grid,
  inventory,
  keys,
  profileInputs,
  variables,
  type Variable,
  type Experiment,
  type Axis,
  type Sweep,
} from "../simulation/sensitivity";
import { preset, questions, type Study } from "../simulation/investigations";
import { thresholds } from "../simulation/thresholds";
import { Amount } from "./TravelCosts";
import { AirportPicker, Dialog } from "./ui";
import { SavedAnalysis } from "./SavedAnalysis";
import { SweepResults } from "./SweepResults";

const axisDefaults: Record<Variable, [number, number, number]> = {
  wind: [0, 30, 10],
  direction: [0, 270, 90],
  fuel: [12, 48, 6],
  reserve: [0, 8, 2],
  price: [4, 10, 2],
  hourlyUsd: [0, 200, 50],
  cruiseKt: [90, 150, 15],
  cruiseGph: [6, 12, 2],
  climbFpm: [300, 900, 150],
  descentFpm: [300, 900, 150],
  ground: [0, 30, 10],
  dwell: [0, 60, 15],
  multiplier: [1, 1.4, 0.1],
  minutes: [60, 180, 30],
  budget: [60, 180, 30],
};
function axis(key: Variable): Axis {
  const [min, max, step] = axisDefaults[key];
  return { key, min, max, step };
}
function Aircraft({
  label,
  catalog,
  value,
  change,
}: {
  label: string;
  catalog: Profile[];
  value: Profile;
  change: (p: Profile) => void;
}) {
  return (
    <label>
      {label}
      <select
        value={value.id}
        onChange={(ev) =>
          change(catalog.find((p) => p.id === ev.target.value)!)
        }
      >
        {catalog.map((p) => (
          <option key={p.id} value={p.id}>
            {p.manufacturer} {p.model} · {p.variant}
          </option>
        ))}
      </select>
    </label>
  );
}
function Range({
  name,
  a,
  value,
  update,
  baseline,
}: {
  name: string;
  a: Axis;
  value: number;
  update: (a: Axis) => void;
  baseline: (n: number) => void;
}) {
  return (
    <fieldset>
      <legend>{name}</legend>
      <div className="range-inputs">
        <label>
          Parameter
          <select
            value={a.key}
            onChange={(ev) => update(axis(ev.target.value as Variable))}
          >
            {keys.map((k) => (
              <option key={k} value={k}>
                {variables[k]}
              </option>
            ))}
          </select>
        </label>
        <Amount label="Baseline" value={value} onChange={baseline} />
        {(["min", "max", "step"] as const).map((k, i) => (
          <Amount
            key={k}
            label={["Minimum", "Maximum", "Increment"][i]!}
            value={a[k]}
            onChange={(n) => update({ ...a, [k]: n })}
          />
        ))}
      </div>
    </fieldset>
  );
}
function Thresholds({
  e,
  data,
  catalog,
}: {
  e: Experiment;
  data: Snapshot;
  catalog: Profile[];
}) {
  const [ref, change] = useState({ profile: profiles[2]!, rate: 0, save: 10 });
  const output = useMemo(() => {
    try {
      if (
        !Number.isFinite(ref.rate) ||
        ref.rate < 0 ||
        !Number.isFinite(ref.save) ||
        ref.save <= 0
      )
        throw Error("Check the reference rate and time saving.");
      return thresholds(e, inventory(data.airports), ref);
    } catch (err) {
      return err instanceof Error ? err.message : "Incomplete assumptions";
    }
  }, [e, data, ref]);
  return (
    <section className="panel content">
      <h2>Break-even points</h2>
      <p>
        Use the baseline route from {e.origin} to {e.target}. Both aircraft
        carry {Number.isFinite(e.values.fuel) ? e.values.fuel : "—"} US gal with
        the same reserve. Rental is dry and billed by engine time.
      </p>
      <div className="inputs">
        <Aircraft
          label="Alternative aircraft"
          catalog={catalog}
          value={ref.profile}
          change={(profile) => change({ ...ref, profile })}
        />
        <Amount
          label="Alternative USD/engine h"
          value={ref.rate}
          onChange={(rate) => change({ ...ref, rate })}
        />
        <Amount
          label="Time saving sought (min)"
          value={ref.save}
          onChange={(save) => change({ ...ref, save })}
        />
      </div>
      {typeof output === "string" ? (
        <p role="alert">{output}</p>
      ) : (
        <div className="table-scroll">
          <table>
            <caption>
              Estimated boundaries with all other inputs at baseline
            </caption>
            <thead>
              <tr>
                <th>Question</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  [
                    "First direct distance saving the requested time (0–1,000 NM)",
                    output.distance,
                    "NM",
                  ],
                  [
                    "Additional cost per hour saved on the selected route",
                    output.incremental,
                    "USD/h",
                  ],
                  [
                    "Equal cost at a shared fuel price ($0–30/US gal)",
                    output.parity,
                    "USD/US gal",
                  ],
                  [
                    "Destination turnaround limit before exceeding elapsed budget",
                    output.dwell,
                    "min dwell",
                  ],
                  [
                    "Minimum elapsed budget for the selected airport",
                    output.minimum,
                    "min",
                  ],
                  [
                    "Starting quantity needed to retain the modeled reserve",
                    output.required,
                    "US gal",
                  ],
                ] as const
              ).map(([title, n, unit]) => (
                <tr key={title}>
                  <th scope="row">{title}</th>
                  <td>
                    {typeof n === "number"
                      ? n.toLocaleString("en-US", {
                          maximumFractionDigits: 4,
                        }) +
                        " " +
                        unit
                      : n}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p>
        Distance follows the selected initial bearing. The search checks each
        aircraft’s phase transitions and fuel limit. Price parity uses fixed
        burn. Turnaround adds engine-off minutes. Only minimum elapsed budget
        enforces spending. These educational estimates omit operational routing,
        weather variation and payload constraints.
      </p>
    </section>
  );
}
const tabs = ["Sensitivity", "Break-even", "Saved trips"] as const;
export default function ScenarioAnalysis({
  data,
  study,
}: {
  data: Snapshot;
  study: string;
}) {
  const [original] = useState(() => preset(study));
  const [e, set] = useState(original);
  const flagship = study === "constraints";
  const [expanded, expand] = useState(!flagship);
  function reset() {
    set(original);
    receive(undefined);
    run(original);
    expand(!flagship);
  }
  const [tab, show] = useState<(typeof tabs)[number]>("Sensitivity");
  const [picker, pick] = useState<"origin" | "target" | null>(null);
  const [catalog] = useState(() => {
    try {
      return [...profiles, ...readLibrary().profiles];
    } catch {
      return profiles;
    }
  });
  const [request, run] = useState<Experiment | null>(e);
  const [reply, receive] = useState<{
    request: Experiment;
    result?: Sweep;
    error?: string;
  }>();
  const patch = (change: Partial<Experiment>) => {
    set({ ...e, ...change });
    run(null);
    receive(undefined);
  };
  const input = (key: Variable, n: number) =>
    patch({ values: { ...e.values, [key]: n } });
  let validation = "",
    size = 0;
  try {
    const { x, y } = grid(e);
    size = x.length * Math.max(1, y.length);
  } catch (err) {
    validation = (err as Error).message;
  }
  useEffect(() => {
    if (!request) return;
    let active = true;
    const worker = new Worker(
      new URL("../simulation/studies.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = ({ data }) => {
      if (active) {
        receive({ request, ...data });
        run(null);
      }
      worker.terminate();
    };
    worker.onerror = () => {
      if (active) {
        receive({
          request,
          error: "Worker unavailable. Retry the calculation.",
        });
        run(null);
      }
    };
    worker.postMessage({ experiment: request, airports: data.airports });
    return () => {
      active = false;
      worker.terminate();
    };
  }, [request, data]);
  const busy = request !== null && reply?.request !== request;
  const display = (n: number) => (Number.isFinite(n) ? n : "—");
  const title = Object.hasOwn(questions, study)
    ? questions[study as Study]
    : null;
  const result = reply?.request === e ? reply.result : undefined;
  return (
    <div className="trip-work analysis">
      <header className="page-title">
        <h1>Scenario analysis</h1>
        <p>
          {flagship
            ? "Will another 30 minutes or $20 bring more airports within reach from Greenville Downtown?"
            : (title ??
              "Test how one or two assumptions change a trip and its reachable destinations.")}
        </p>
      </header>
      <div className="trip-actions analysis-tabs">
        {tabs.map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              if (t !== tab) {
                show(t);
                if (busy) run(null);
              }
            }}
          >
            {t}
          </button>
        ))}
        <a href="#insights">Explore studies</a>
      </div>
      {tab === "Saved trips" ? (
        <SavedAnalysis data={data} />
      ) : (
        <>
          <section className="panel content">
            <div className="analysis-head">
              <h2>Baseline</h2>
              <strong>
                {e.origin} → {e.target}
              </strong>
            </div>
            <div className="inputs">
              <Aircraft
                label="Aircraft"
                catalog={catalog}
                value={e.profile}
                change={(profile) =>
                  patch({
                    profile,
                    values: { ...e.values, ...profileInputs(profile) },
                  })
                }
              />
              {(["origin", "target"] as const).map((k) => (
                <button key={k} className="route-field" onClick={() => pick(k)}>
                  <small>
                    {k === "origin" ? "Departure" : "Selected airport"}
                  </small>
                  <strong>{e[k]}</strong>
                  <span>
                    {data.airports.find((a) => a.ident === e[k])?.name ??
                      "Choose replacement"}
                  </span>
                </button>
              ))}
            </div>
            <p>
              One way · {display(e.values.minutes)} min · USD{" "}
              {display(e.values.budget)} · {display(e.values.fuel)} US gal
              aboard · {display(e.values.reserve)} US gal reserve · USD{" "}
              {display(e.values.price)}/US gal · USD{" "}
              {display(e.values.hourlyUsd)}/engine h. Each airport gets a
              separate one-way trip. The selected airport supplies the detailed
              trip measures.
            </p>
            <details>
              <summary>Baseline inputs and units</summary>
              <div className="inputs">
                {keys.map((k) => (
                  <Amount
                    key={k}
                    label={variables[k]}
                    value={e.values[k]}
                    onChange={(n) => input(k, n)}
                  />
                ))}
              </div>
              <p>
                Ground engine time splits equally between startup and landing.
                Each trip adds five minutes of final processing. Destination
                dwell is engine-off. Rental adds to consumed fuel. Direct
                distance is scaled by the route multiplier.
              </p>
            </details>
          </section>
          {tab === "Break-even" ? (
            <Thresholds e={e} data={data} catalog={catalog} />
          ) : (
            <>
              <section className="panel content experiment">
                <div className="analysis-head">
                  <button
                    aria-expanded={expanded}
                    aria-controls="experiment-range"
                    onClick={() => expand(!expanded)}
                  >
                    {expanded
                      ? "Hide experiment range"
                      : "Edit experiment range"}
                  </button>
                  <button disabled={busy && e === original} onClick={reset}>
                    Reset scenario
                  </button>
                </div>
                <div id="experiment-range" hidden={!expanded}>
                  <p>
                    Choose one or two variables. The increment sets the spacing
                    between samples. Keep the grid at 49 combinations or fewer.
                  </p>
                  <div className="analysis-head">
                    <label className="filter-check">
                      <input
                        type="checkbox"
                        checked={!!e.y}
                        onChange={(ev) =>
                          patch({
                            y: ev.target.checked
                              ? axis(e.x.key === "wind" ? "fuel" : "wind")
                              : undefined,
                          })
                        }
                      />{" "}
                      Second variable
                    </label>
                  </div>
                  <Range
                    name="First variable"
                    a={e.x}
                    value={e.values[e.x.key]}
                    update={(x) => patch({ x })}
                    baseline={(n) => input(e.x.key, n)}
                  />
                  {e.y && (
                    <Range
                      name="Second variable"
                      a={e.y}
                      value={e.values[e.y.key]}
                      update={(y) => patch({ y })}
                      baseline={(n) => input(e.y!.key, n)}
                    />
                  )}
                </div>
                {validation && <p role="alert">{validation}</p>}
                <div className="trip-actions">
                  {busy ? (
                    <button onClick={() => run(null)}>
                      Cancel calculation
                    </button>
                  ) : (
                    <button
                      className="button primary"
                      disabled={!!validation}
                      onClick={() => {
                        receive(undefined);
                        run(e);
                      }}
                    >
                      Run analysis
                    </button>
                  )}
                  <span role="status">
                    {busy
                      ? "Simulating…"
                      : result
                        ? size + " samples ready"
                        : validation
                          ? "Edit the range to continue."
                          : size + " samples · Run analysis to update results."}
                  </span>
                  {result && (
                    <button
                      onClick={() =>
                        document.getElementById("sensitivity-results")?.focus()
                      }
                    >
                      Jump to results ↓
                    </button>
                  )}
                </div>
              </section>
              {reply?.request === e && reply.error && (
                <p role="alert">{reply.error}</p>
              )}
              {result && (
                <SweepResults
                  e={e}
                  result={result}
                  flagship={flagship && e === original}
                />
              )}
            </>
          )}
        </>
      )}
      {picker && (
        <Dialog title="Select airport" close={() => pick(null)}>
          <AirportPicker
            airports={data.airports}
            onPick={(a) => {
              patch({ [picker]: a.ident });
              pick(null);
            }}
          />
        </Dialog>
      )}
    </div>
  );
}
