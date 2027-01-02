import { lazy, Suspense, useMemo, useState } from "react";

import {
  ArrowRightLeft,
  ArrowUpRight,
  Clock,
  Plane,
  Route,
  Search,
} from "lucide-react";
import {
  aircraft,
  primaryCode,
  regionName,
  type Airport,
  type Snapshot,
} from "../domain/models";
import { distanceNm } from "../geo/distance";
import { profiles } from "../domain/profiles";
import { metadataLabels } from "../domain/models";
import {
  destinationOrders,
  rankDestinations,
  type DestinationOrder,
} from "../domain/destinations";
import { estimate } from "../simulation/estimate";
import { feet, fmt, Facts, location } from "./ui";
const CostChart = lazy(() => import("./CostChart"));
export function PageTitle({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <header className="page-title">
      <h1>{title}</h1>
      <p>{description}</p>
    </header>
  );
}
export function Scenarios({
  data,
  origin,
  target,
  chooseOrigin,
  chooseTarget,
}: {
  data: Snapshot;
  origin: Airport;
  target: Airport;
  chooseOrigin: () => void;
  chooseTarget: () => void;
}) {
  const [price, setPrice] = useState("6.00");
  const nm = distanceNm(origin, target),
    valid =
      price.trim() !== "" &&
      Number.isFinite(Number(price)) &&
      Number(price) >= 0;
  const rows = valid
    ? aircraft.map((p) => ({ ...p, ...estimate(nm, p, Number(price)) }))
    : [];
  return (
    <>
      <PageTitle
        title="Aircraft comparison"
        description="Compare the same route under three aircraft assumptions."
      />
      <section className="panel content">
        <h2>
          <Route />
          Route assumptions
        </h2>
        <div className="route-grid">
          {[
            { airport: origin, title: "Departure", click: chooseOrigin },
            { airport: target, title: "Destination", click: chooseTarget },
          ].map(({ airport, title, click }) => (
            <button className="route-field" key={title} onClick={click}>
              <small>{title}</small>
              <strong>
                {primaryCode(airport)} <ArrowRightLeft size={15} />
              </strong>
              <span>{airport.name}</span>
            </button>
          ))}
        </div>
        <div className="inputs">
          <label>
            Fuel price (USD / US gal)
            <input
              type="number"
              step=".01"
              min="0"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
        </div>
        {!valid && <p role="alert">Enter a nonnegative fuel price.</p>}
      </section>
      {valid && (
        <section className="panel content">
          <h2>
            <Clock />
            Estimated fuel cost
          </h2>
          <p className="muted">
            {nm.toFixed(1)} NM great-circle distance · still-air cruise only
          </p>
          <Suspense fallback={<p>Loading chart…</p>}>
            <CostChart rows={rows} />
          </Suspense>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Profile</th>
                  <th>Minutes</th>
                  <th>US gal</th>
                  <th>Fuel cost</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.name}</td>
                    <td>{(60 * r.hours).toFixed(1)}</td>
                    <td>{r.gallons.toFixed(1)}</td>
                    <td>${r.cost.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="note">
            Excludes taxi, climb, wind, reserves, and fees. This estimate does
            not establish aircraft range or airport suitability.
          </p>
        </section>
      )}
      <p className="source-note">
        Airport data: {data.meta.source} ·{" "}
        <a href="#methodology">Model methodology</a>
      </p>
    </>
  );
}
export function Explorer({
  airports,
  origin,
  inspect,
  chooseOrigin,
}: {
  airports: Airport[];
  origin: Airport;
  inspect: (a: Airport) => void;
  chooseOrigin: () => void;
}) {
  const [q, setQ] = useState(""),
    [hours, setHours] = useState("1"),
    [order, setOrder] = useState<DestinationOrder>("nearest"),
    [id, setId] = useState(aircraft[1]!.id),
    [page, setPage] = useState(0);
  const profile = aircraft.find((p) => p.id === id)!;
  const rows = useMemo(
    () =>
      rankDestinations(
        airports,
        origin,
        q,
        Number(hours) * profile.knots,
        order,
      ),
    [airports, origin, q, hours, profile, order],
  );
  const maxPage = Math.max(0, Math.ceil(rows.length / 20) - 1),
    current = Math.min(page, maxPage);
  return (
    <>
      <PageTitle
        title="Destination explorer"
        description="Explore fixed-wing airport records within a modeled cruise-time budget."
      />
      <section className="panel content">
        <div className="card-head">
          <h2>
            <Route />
            Accessibility from {primaryCode(origin)}
          </h2>
          <button className="text-link" onClick={chooseOrigin}>
            Change departure
          </button>
        </div>
        <div className="inputs">
          <label>
            Aircraft profile
            <select
              value={id}
              onChange={(e) => {
                setId(e.target.value);
                setPage(0);
              }}
            >
              {aircraft.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Time budget
            <select
              value={hours}
              onChange={(e) => {
                setHours(e.target.value);
                setPage(0);
              }}
            >
              {[0.5, 1, 2, 3, 4].map((h) => (
                <option key={h} value={h}>
                  {h * 60} minutes
                </option>
              ))}
            </select>
          </label>
          <label>
            Sort by
            <select
              value={order}
              onChange={(e) => {
                setOrder(e.target.value as DestinationOrder);
                setPage(0);
              }}
            >
              {Object.entries(destinationOrders).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="search">
          <Search size={18} />
          <input
            aria-label="Filter destinations"
            placeholder="Filter by identifier, airport, city, or state"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <p className="muted" role="status">
          {fmt(rows.length)} destinations within {Number(hours) * profile.knots}{" "}
          NM · {destinationOrders[order]}
        </p>
        {order === "popularity" && (
          <small>
            Counts published OurAirports comments, not visits or ratings. Ties
            show nearer airports first.
          </small>
        )}
        <div className="results">
          {rows.slice(current * 20, current * 20 + 20).map(({ a, nm }) => (
            <button
              key={a.id}
              className="airport-row"
              onClick={() => inspect(a)}
            >
              <span className="code">{primaryCode(a)}</span>
              <span>
                <strong>{a.name}</strong>
                <small>
                  {location(a)}
                  {order === "popularity" &&
                    ` · ${fmt(a.commentCount)} OurAirports ${a.commentCount === 1 ? "comment" : "comments"}`}
                </small>
              </span>
              <b>{nm.toFixed(1)} NM</b>
            </button>
          ))}
        </div>
        {rows.length > 20 && (
          <div className="pager">
            <button disabled={!current} onClick={() => setPage(current - 1)}>
              Previous
            </button>{" "}
            {current + 1} / {maxPage + 1}{" "}
            <button
              disabled={current >= maxPage}
              onClick={() => setPage(current + 1)}
            >
              Next
            </button>
          </div>
        )}
        <p className="note">
          Geographic reach only. Inclusion does not establish access, fuel
          availability, or operational suitability.
        </p>
      </section>
    </>
  );
}
export function Library() {
  return (
    <>
      <PageTitle
        title="Aircraft library"
        description="Cruise-only reference profiles for exploration and comparison, plus editable trip simulator models."
      />
      <div className="profile-grid">
        {aircraft.map((p) => (
          <section className="panel content" key={p.id}>
            <span className="icon-tile mint">
              <Plane size={20} />
            </span>
            <p className="eyebrow">{p.category}</p>
            <h2>{p.name}</h2>
            <Facts
              items={[
                ["Cruise speed", p.knots + " kt"],
                ["Fuel burn", p.gph + " US gal/h"],
              ]}
            />
          </section>
        ))}
      </div>
      <p className="note">
        These are scenario assumptions, not manufacturer specifications or
        approved aircraft performance data.
      </p>
      <section className="panel content">
        <h2>Trip simulator models · profile schema 2</h2>
        <ul>
          {profiles.map((p) => (
            <li key={p.id}>
              {p.manufacturer} {p.model} {p.variant} · {p.cruiseKt} kt modeled
              cruise TAS
            </li>
          ))}
        </ul>
        <a href="#trip">Edit performance assumptions in the trip simulator</a>
      </section>
    </>
  );
}
export function Methodology({ data }: { data: Snapshot }) {
  return (
    <>
      <PageTitle
        title="Methodology & data sources"
        description="Trace the airport inventory and understand what the estimates do—and do not—measure."
      />
      <section className="panel content">
        <h2>Regional inventory</h2>
        <p>
          <a href="https://ourairports.com/data/">
            OurAirports <ArrowUpRight size={14} />
          </a>{" "}
          provides public-domain airport and runway records. Snapshot retrieved{" "}
          {data.meta.retrieved} UTC. The overview includes all facility types,
          including closed facilities.
        </p>
        <Facts
          items={Object.entries(data.meta.byRegion).map(([key, n]) => [
            regionName(key),
            fmt(n),
          ])}
        />
      </section>
      <section className="panel content">
        <h2>Runway reporting</h2>
        <p>
          Runways join to airports by airport_ref → id. Only records explicitly
          marked non-closed contribute to lengths, surfaces, and lighting.
          Missing values remain unknown; a reported length is not a usable
          landing distance.
        </p>
        <h2>Simulation assumptions</h2>
        <p>
          Distance uses the haversine formula on a mean-radius Earth. For the
          simplified cruise comparison, hours = nautical miles ÷ cruise knots.
          US gallons = hours × fuel burn. Fuel cost = gallons × the scenario
          fuel price. No rounding occurs until display.
        </p>
        <p>
          Destination Explorer runs each candidate through the trip simulator
          with wind, phase-specific speeds, ground time and a continuous fuel
          inventory. The return leg uses its own bearing. Time, reserve, cost
          and airport filters determine inclusion. Explorer costs combine fuel
          consumed with any entered non-fuel rate per engine hour. Airport fees
          are zero in this view.
        </p>
        <p>
          In Trip Simulator, enter airport fees for each stop and choose fuel
          only, operating costs, dry rental or wet rental. Wet rates include
          fuel and add unreimbursed purchases. All prices, fees and hourly rates
          are illustrative or user-entered. OurAirports supplies inventory
          observations. It does not set your costs.
        </p>
        <p>
          Open the aircraft profile in Trip Simulator for the evidence behind
          each value. Many climb, descent and fuel-flow assumptions are
          provisional. The inventory covers ten southeastern states. These
          comparisons omit ground transfers, live weather, weight and balance
          and operational suitability.
        </p>
        <p>
          Discussion volume ranks airports by the number of comments in the
          OurAirports snapshot. A zero means no matching comments, not zero
          flights. Distance breaks ties.
        </p>
        <h2>Scenario analysis</h2>
        <p>
          <a href="#analysis">Run a controlled experiment</a> on one selected
          trip and the regional fixed-wing inventory. Each destination starts
          with the same fuel. Counts include only completed one-way trips
          meeting reserve, time and spending limits. Dry rental is charged by
          engine time in addition to fuel consumed. A missing estimate leaves a
          gap in the results.
        </p>
        <p>
          Break-even distances follow a synthetic track along the selected
          initial bearing. The model checks each aircraft’s climb and descent
          transition because the time advantage can change direction. Saved
          trips retain their own routes, activities and billing rules.
          Simultaneous changes can affect several measures at once.
        </p>
        <h2>Cartography</h2>
        <p>
          Street map ©{" "}
          <a href="https://www.openstreetmap.org/copyright">
            OpenStreetMap contributors
          </a>
          . Regional atlas: public-domain{" "}
          <a href="https://www.naturalearthdata.com/">Natural Earth</a>. Banner:{" "}
          <a href="https://commons.wikimedia.org/wiki/File:Views_of_the_Blue_Mountains.jpg">
            Views of the Blue Mountains
          </a>
          , photographed in Cleveland, South Carolina, by Thomas Kirchel.
          Displayed cropped with a contrast overlay under{" "}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/">
            CC BY-SA 4.0
          </a>
          .
        </p>
      </section>
    </>
  );
}
export function AirportDetails({ a, data }: { a: Airport; data: Snapshot }) {
  return (
    <>
      <Facts
        items={[
          ["OurAirports ID", String(a.id)],
          ["Identifier", a.ident],
          ["ICAO / GPS", [a.icao ?? "Unknown", a.gps ?? "Unknown"].join(" / ")],
          [
            "IATA / local",
            [a.iata ?? "Unknown", a.local ?? "Unknown"].join(" / "),
          ],
          ["Type", a.type.replaceAll("_", " ")],
          ["Region / country", a.region + " / " + a.country],
          ["Coordinates", a.lat.toFixed(5) + ", " + a.lon.toFixed(5)],
          ["Elevation", feet(a.elevationFt)],
          ["Reported non-closed runways", String(a.runwayCount)],
          ["Longest reported runway", feet(a.longestFt)],
          ["Reported surfaces", a.surfaces.join(", ") || "Unknown"],
          [
            "Any reported lighting",
            a.lighted === null ? "Unknown" : a.lighted ? "Yes" : "No",
          ],
        ]}
      />
      <h3>Individual runway records</h3>
      {a.runways?.length ? (
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Individual runway records"
        >
          <table>
            <thead>
              <tr>
                {[
                  "Record ID",
                  "Ends",
                  "Length (ft)",
                  "Width (ft)",
                  "Surface",
                  "Lighted",
                  "Closed",
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {a.runways.map((r) => (
                <tr key={r.id}>
                  <td>{r.id}</td>
                  <td>
                    {r.leIdent ?? "Unknown"} / {r.heIdent ?? "Unknown"}
                  </td>
                  <td>{r.lengthFt ?? "Unknown"}</td>
                  <td>{r.widthFt ?? "Unknown"}</td>
                  <td>{r.surface ?? "Unknown"}</td>
                  <td>
                    {r.lighted === null ? "Unknown" : r.lighted ? "Yes" : "No"}
                  </td>
                  <td>
                    {r.closed === null ? "Unknown" : r.closed ? "Yes" : "No"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>
          {a.runways
            ? "No matching source records."
            : "Individual records unavailable in this snapshot."}
        </p>
      )}
      <details>
        <summary>Access, services and fees</summary>
        <dl>
          {(Object.keys(metadataLabels) as (keyof typeof metadataLabels)[]).map(
            (k) => {
              const m = a.metadata?.[k];
              return (
                <div key={k}>
                  <dt>{metadataLabels[k]}</dt>
                  <dd>
                    {m ? (
                      <>
                        {m.value} · {m.sourceName} ({m.sourceUrl}), {m.license};
                        retrieved {m.retrieved}
                        {m.asOf && "; as of " + m.asOf}
                      </>
                    ) : (
                      "Unknown"
                    )}
                  </dd>
                </div>
              );
            },
          )}
        </dl>
      </details>
      <p className="note">
        Reported dimensions and classifications do not establish runway
        performance, access, service availability or suitability.
      </p>
      <small>
        {data.meta.source} · Retrieved {data.meta.retrieved} UTC
      </small>
    </>
  );
}
