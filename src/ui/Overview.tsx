import {
  ArrowRight,
  ArrowUpRight,
  Database,
  Layers,
  MapPin,
  Plane,
  PlaneTakeoff,
  Radio,
  Route,
  SlidersHorizontal,
  Compass,
} from "lucide-react";
import { primaryCode, type Airport, type Snapshot } from "../domain/models";
import { profiles } from "../domain/profiles";
import { AirportMap } from "./AirportMap";
import { AirportIdentity, feet, fmt } from "./ui";
export function Overview({
  data,
  departure,
  inspect,
  change,
  search,
}: {
  data: Snapshot;
  departure: Airport;
  inspect: (a: Airport) => void;
  change: () => void;
  search: () => void;
}) {
  const stats = [
    {
      icon: Database,
      title: "Airports indexed",
      value: fmt(data.meta.count),
      detail: "OurAirports records",
      tone: "mint",
    },
    {
      icon: Layers,
      title: "Regional coverage",
      value: fmt(Object.keys(data.meta.byRegion).length),
      detail: "States / regions",
      tone: "blue",
    },
    {
      icon: Plane,
      title: "Aircraft profiles",
      value: fmt(profiles.length),
      detail: "Trip simulator",
      tone: "sand",
    },
    {
      icon: Radio,
      title: "Departure airport",
      value: primaryCode(departure),
      detail: departure.municipality ?? departure.region,
      tone: "peach",
    },
  ];
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">
            <span className="hero-line" /> AVIATION WORKSPACE
          </span>
          <h1>Flight overview</h1>
          <p>Estimate travel time, fuel and cost between real airports.</p>
        </div>
        <a
          className="hero-credit"
          href="https://commons.wikimedia.org/wiki/File:Views_of_the_Blue_Mountains.jpg"
        >
          Cleveland, SC · Photo by Thomas Kirchel
        </a>
      </section>
      <div className="intro">
        <b>Start with a study</b>
        <a className="featured-link" href="#analysis/constraints">
          What changes with 30 more minutes or $20?
        </a>
        <a href="#insights">Try five examples →</a>
        <a href="#explorer">Explore time and fuel limits</a>
        <a href="#trip">Build a trip</a>
      </div>
      <div className="stats">
        {stats.map(({ icon: Icon, ...s }) => (
          <div className="stat" key={s.title}>
            <div className="stat-label">
              <span className={"icon-tile " + s.tone}>
                <Icon size={17} />
              </span>
              {s.title}
            </div>
            <div className="stat-value">{s.value}</div>
            <small>{s.detail}</small>
          </div>
        ))}
      </div>
      <div className="overview-grid">
        <AirportMap
          airports={data.airports}
          departure={departure}
          inspect={inspect}
          search={search}
        />
        <section className="panel departure">
          <header className="card-head">
            <h2>
              <PlaneTakeoff />
              Departure airport
            </h2>
            <button
              className="icon-btn"
              onClick={change}
              aria-label="Change departure airport"
              title="Change departure"
            >
              <SlidersHorizontal size={16} />
            </button>
          </header>
          <div className="departure-main">
            <AirportIdentity a={departure} />
            <div className="detail-pair">
              <div>
                <small>Elevation</small>
                <strong>{feet(departure.elevationFt)}</strong>
              </div>
              <div>
                <small>Longest runway</small>
                <strong>{feet(departure.longestFt)}</strong>
              </div>
            </div>
            <button className="text-link" onClick={() => inspect(departure)}>
              View airport details <ArrowUpRight size={15} />
            </button>
          </div>
          <a href="#trip" className="button primary">
            <Route size={17} />
            Open trip simulator <ArrowRight size={16} />
          </a>
        </section>
      </div>
      <div className="section-title">
        <Compass size={20} />
        <h2>Explore the workspace</h2>
      </div>
      <div className="shortcuts">
        {[
          {
            to: "explorer",
            icon: MapPin,
            name: "Destination explorer",
            desc: "Find airports by travel time.",
          },
          {
            to: "comparison",
            icon: Layers,
            name: "Aircraft comparison",
            desc: "Compare fuel, time, and cost.",
          },
          {
            to: "library",
            icon: Plane,
            name: "Aircraft library",
            desc: "Inspect the simulation profiles.",
          },
        ].map(({ to, icon: Icon, name, desc }) => (
          <a className="shortcut" href={"#" + to} key={to}>
            <Icon />
            <div>
              <strong>{name}</strong>
              <small>{desc}</small>
            </div>
            <ArrowUpRight size={16} />
          </a>
        ))}
      </div>
    </>
  );
}
