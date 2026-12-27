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
  compare,
}: {
  data: Snapshot;
  origin: Airport;
  target: Airport;
  chooseOrigin: () => void;
  chooseTarget: () => void;
  compare: boolean;
}) {
  const [profile, setProfile] = useState(aircraft[1]!),
    [price, setPrice] = useState("6.00");
  const nm = distanceNm(origin, target),
    valid =
      price.trim() !== "" &&
      Number.isFinite(Number(price)) &&
      Number(price) >= 0;
  const rows = valid
    ? aircraft.map((p) => ({ ...p, ...estimate(nm, p, Number(price)) }))
    : [];
  const result = rows.find((r) => r.id === profile.id);
  return (
    <>
      <PageTitle
        title={compare ? "Aircraft comparison" : "Trip simulator"}
        description={
          compare
            ? "Compare the same route under three aircraft assumptions."
            : "Estimate cruise time, fuel use, and fuel cost between two airports."
        }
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
          {!compare && (
            <label>
              Aircraft profile
              <select
                value={profile.id}
                onChange={(e) =>
                  setProfile(aircraft.find((p) => p.id === e.target.value)!)
                }
              >
                {aircraft.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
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
            {compare ? "Estimated fuel cost" : "Trip estimate"}
          </h2>
          <p className="muted">
            {nm.toFixed(1)} NM great-circle distance · still-air cruise only
          </p>
          {compare ? (
            <>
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
            </>
          ) : (
            result && (
              <Facts
                items={[
                  ["Cruise time", (result.hours * 60).toFixed(1) + " min"],
                  ["Fuel consumed", result.gallons.toFixed(1) + " US gal"],
                  ["Fuel cost", "$" + result.cost.toFixed(2)],
                ]}
              />
            )
          )}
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
        description="Illustrative aircraft profiles used consistently across all simulations."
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
          Distance uses the haversine formula on a mean-radius Earth. Hours =
          nautical miles ÷ cruise knots. US gallons = hours × fuel burn. Fuel
          cost = gallons × the scenario fuel price. No rounding occurs until
          display.
        </p>
        <p>
          Destination Explorer includes small, medium, and large airports within
          the time budget. No reserve, range, weather, access, or suitability
          test is implied. Winds, routing, climb, descent, and non-fuel costs
          are not modeled.
        </p>
        <p>
          Popularity ranks airports by the number of comments in the OurAirports
          snapshot. A zero means no matching comments, not zero flights.
          Distance breaks ties.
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
      <p className="note">
        Fuel availability, public access, operating hours, and suitability:
        unknown.
      </p>
      <small>
        {data.meta.source} · Retrieved {data.meta.retrieved} UTC
      </small>
    </>
  );
}
