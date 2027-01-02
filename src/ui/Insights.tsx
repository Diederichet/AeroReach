import { useEffect, useState } from "react";
import type { Airport } from "../domain/models";
import type { Profile } from "../domain/profiles";
import type { Trip } from "../domain/trip";
import {
  archer,
  direct,
  leisurely,
  quick,
  skyhawk,
  westWind,
  type studies,
} from "../simulation/studies";
import { defaults } from "../simulation/reach";
import { Investigations } from "./Investigations";
import { fmt } from "./ui";
import { PageTitle } from "./Scenarios";

const n = (v: number) => v.toFixed(1);
const money = (v: number) => "$" + v.toFixed(2);
function explorer(settings: typeof defaults) {
  return (
    "?" +
    new URLSearchParams({ reach: JSON.stringify({ version: 1, settings }) }) +
    "#explorer"
  );
}
export function Insights({
  airports,
  load,
}: {
  airports: Airport[];
  load: (t: Trip, p: Profile) => void;
}) {
  const [r, set] = useState<ReturnType<typeof studies>>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    const worker = new Worker(
      new URL("../simulation/studies.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = (e) => {
      set(e.data);
      worker.terminate();
    };
    worker.onerror = () => fail(true);
    worker.postMessage(airports);
    return () => worker.terminate();
  }, [airports]);
  if (failed)
    return (
      <p role="alert">
        Examples require Greenville Downtown, Columbia Metropolitan and Athens
        Ben Epps in the snapshot. Check coverage or{" "}
        <button onClick={() => location.reload()}>retry</button>.
      </p>
    );
  if (!r)
    return (
      <p role="status">Simulating calm air, wind and aircraft alternatives…</p>
    );
  const trip = (t: Trip, p: Profile, label: string) => (
    <button
      className="button primary"
      onClick={() => load(structuredClone(t), p)}
    >
      {label}
    </button>
  );
  return (
    <div className="trip-work">
      <PageTitle
        title="Insights"
        description="Explore trips and regional access from Greenville Downtown (KGMU). Open any run to change the assumptions. Save your current trip first, as examples replace unsaved inputs."
      />
      <div className="trip-actions">
        <button onClick={() => document.getElementById("research")?.focus()}>
          Six analytical studies ↓
        </button>
        <a href="#analysis/constraints">Test time and spending limits</a>
        <a href="#analysis">Build an experiment</a>
      </div>
      <section className="brief">
        <span>01 / DESTINATION EXPLORER</span>
        <h2>How far can three hours take you?</h2>
        <strong>
          {fmt(r.calm)} <small>of {fmt(r.total)} airports</small>
        </strong>
        <p>
          Each fixed-wing record in the snapshot except KGMU gets its own
          one-way simulation. A Cessna 172S starts with 24 US gal and must
          retain 4. Even inside the time contour, fuel can rule out a
          destination.
        </p>
        <a className="button" href={explorer(defaults)}>
          Explore three hours
        </a>
      </section>
      <p className="study-note">
        All runs use direct routes, $6 per US gal, 10 minutes of ground engine
        time per leg, 5 final minutes and no preflight. Calm air unless stated.
        Times include ground activities. Counts describe modeled records only,
        without access or runway suitability checks.{" "}
        <a href="#methodology">Review the model</a>
      </p>
      <div className="studies">
        <article>
          <span>02 / AIRCRAFT</span>
          <h2>Does faster mean more options?</h2>
          <p>
            With the same fuel and time, the Piper Archer III reaches{" "}
            <b>{fmt(r.other)}</b> airports versus {fmt(r.calm)}. Its{" "}
            {archer.cruiseKt} kt cruise gains just{" "}
            {archer.cruiseKt - skyhawk.cruiseKt} kt while burning{" "}
            {archer.cruiseGph} instead of {skyhawk.cruiseGph} US gal/h.
          </p>
          <figure className="study-bars">
            <figcaption>
              Share of {fmt(r.total)} candidates within limits
            </figcaption>
            {(
              [
                [skyhawk.id, r.calm],
                ["Archer", r.other],
              ] as const
            ).map(([name, count]) => (
              <div key={name}>
                <b>{name}</b>
                <span>
                  <i style={{ width: (100 * count) / r.total + "%" }} />
                </span>
                {n((100 * count) / r.total)}%
              </div>
            ))}
          </figure>
          <p>
            To Athens (KAHN), the 172S takes{" "}
            <b>
              {n(r.cessna.minutes)} min · {money(r.cessna.cost)}
            </b>{" "}
            versus{" "}
            <b>
              {n(r.piper.minutes)} min · {money(r.piper.cost)}
            </b>{" "}
            for the Archer. The Archer saves{" "}
            {Math.round(60 * (r.cessna.minutes - r.piper.minutes))} seconds for{" "}
            {money(r.piper.cost - r.cessna.cost)} more in modeled fuel. Its
            higher burn narrows the choice of destinations.
          </p>
          <div>
            {trip(direct, skyhawk, "Load 172S")}
            {trip(direct, archer, "Load Archer")}
          </div>
        </article>
        <article>
          <span>03 / MULTI-STOP</span>
          <h2>South Carolina to Georgia</h2>
          <p>
            Greenville → Columbia Metropolitan (KCAE) → Athens Ben Epps (KAHN) →
            Greenville. With 36 US gal aboard, a 4 US gal reserve and two
            10-minute visits, the 172S loop takes{" "}
            <b>{n(r.short.minutes)} min</b> and consumes{" "}
            <b>{money(r.short.cost)}</b> in fuel.
          </p>
          <p>
            Each landing carries the previous leg’s fuel balance forward.
            Inspect the ledger before adding a detour.
          </p>
          <div>{trip(quick, skyhawk, "Load three legs")}</div>
        </article>
        <article>
          <span>04 / WIND</span>
          <h2>Which destinations change?</h2>
          <p>
            A 25 kt wind from the west removes <b>{fmt(r.lost)}</b> calm-air
            options but adds <b>{fmt(r.gained)}</b> others. The net count of{" "}
            {fmt(r.calm - r.lost + r.gained)} hides that exchange.
          </p>
          <p>
            On the southwest leg to Athens, the headwind component adds{" "}
            {n(r.windTrip.minutes - r.cessna.minutes)} minutes. The model
            resolves wind along and across each track.
          </p>
          <div>
            <a className="button primary" href={explorer(westWind)}>
              Explore west wind
            </a>
          </div>
        </article>
        <article>
          <span>05 / TURNAROUND</span>
          <h2>Where does the time go?</h2>
          <p>
            On the direct Athens trip, <b>{n(r.cessna.ground)}%</b> of elapsed
            time is outside the air. On the loop, increasing each visit from 10
            to 40 minutes shifts the ground share from {n(r.short.ground)}% to{" "}
            {n(r.long.ground)}%.
          </p>
          <p>
            Elapsed time rises to <b>{n(r.long.minutes)} min</b> with the same
            airborne time. Shortening engine-off visits recovers time without
            changing fuel burn.
          </p>
          <div>{trip(leisurely, skyhawk, "Load longer stops")}</div>
        </article>
      </div>
      <div id="research" tabIndex={-1}>
        <Investigations airports={airports} />
      </div>
    </div>
  );
}
