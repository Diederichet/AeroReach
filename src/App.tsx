import { lazy, Suspense, useEffect, useState } from "react";
import { version } from "../package.json";
import {
  Activity,
  SlidersHorizontal,
  ArrowRight,
  BookOpen,
  ChartNoAxesColumn,
  ChevronRight,
  Compass,
  Database,
  Grid2X2,
  Layers,
  Menu,
  Plane,
  Route,
  ShieldCheck,
  X,
} from "lucide-react";
import { chooseDeparture, type Airport, type Snapshot } from "./domain/models";
import { staticRepository } from "./integrations/catalog";
import { readDeparture, saveDeparture } from "./storage/preferences";
import { AirportIdentity, AirportPicker, Dialog } from "./ui/ui";
import { Overview } from "./ui/Overview";
import { TripSimulator } from "./ui/TripSimulator";
import { newTrip, newStop } from "./domain/trip";
import { profiles } from "./domain/profiles";
import {
  AirportDetails,
  Library,
  Methodology,
  Scenarios,
} from "./ui/Scenarios";
const DestinationExplorer = lazy(() =>
  import("./ui/DestinationExplorer").then((m) => ({
    default: m.DestinationExplorer,
  })),
);
import { Insights } from "./ui/Insights";
const AircraftIntelligence = lazy(() => import("./ui/AircraftIntelligence"));
const ScenarioAnalysis = lazy(() => import("./ui/ScenarioAnalysis"));
const pages = [
  { id: "overview", label: "Overview", icon: Grid2X2 },
  { id: "insights", label: "Insights", icon: Activity },
  { id: "trip", label: "Trip simulator", icon: Route },
  { id: "explorer", label: "Destination explorer", icon: Compass },
  { id: "comparison", label: "Aircraft comparison", icon: ChartNoAxesColumn },
  { id: "analysis", label: "Scenario analysis", icon: SlidersHorizontal },
  { id: "library", label: "Aircraft library", icon: Plane },
  { id: "methodology", label: "Methodology & sources", icon: BookOpen },
];
const currentPage = () =>
  pages.find((p) => p.id === window.location.hash.slice(1).split("/")[0]) ??
  pages[0]!;
type Modal =
  | { kind: "departure" | "destination" | "inspect" }
  | { kind: "detail"; a: Airport }
  | null;
function Workspace({ data }: { data: Snapshot }) {
  const [page, setPage] = useState(currentPage),
    [nav, setNav] = useState(false),
    [modal, setModal] = useState<Modal>(null);
  const [study, setStudy] = useState(
    () => window.location.hash.split("/")[1] ?? "",
  );
  const [departure, setDeparture] = useState(() =>
    chooseDeparture(data.airports, readDeparture())!,
  );
  const [destination, setDestination] = useState(
    () =>
      data.airports.find((a) => a.ident === "KAVL") ??
      data.airports.find((a) => a.id !== departure.id) ??
      departure,
  );
  const [trip, setTrip] = useState(() =>
    newTrip(
      departure.ident,
      destination.ident,
      new Date().toISOString().slice(0, 16),
    ),
  );
  const [profile, setProfile] = useState(profiles[1]!);
  useEffect(() => {
    const change = () => {
      setPage(currentPage());
      setStudy(window.location.hash.split("/")[1] ?? "");
      setNav(false);
      setModal(null);
      window.scrollTo(0, 0);
      document.getElementById("main")?.focus({ preventScroll: true });
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    document.title = page.label + " · AeroReach";
  }, [page]);
  useEffect(() => {
    if (!nav) return;
    document
      .querySelector<HTMLAnchorElement>("#sidebar a[aria-current]")
      ?.focus();
    const desktop = window.matchMedia("(min-width: 761px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setNav(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [nav]);
  function closeNavigation() {
    setNav(false);
    requestAnimationFrame(() =>
      document.getElementById("menu-button")?.focus(),
    );
  }
  const chooseOrigin = () => setModal({ kind: "departure" }),
    inspect = (a: Airport) => setModal({ kind: "detail", a });
  function origin(a: Airport) {
    setDeparture(a);
    setTrip((t) => ({
      ...t,
      departure: a.ident,
      prices: { ...t.prices, [a.ident]: t.prices[a.ident] ?? 6 },
    }));
    saveDeparture(a.ident);
    setModal(null);
  }
  function select(a: Airport) {
    if (modal?.kind === "inspect") inspect(a);
    else if (modal?.kind === "destination") {
      setDestination(a);
      setTrip((t) => ({
        ...t,
        stops: [
          { ...(t.stops[0] ?? newStop(a.ident)), ident: a.ident },
          ...t.stops.slice(1),
        ],
        prices: { ...t.prices, [a.ident]: t.prices[a.ident] ?? 6 },
      }));
      setModal(null);
    } else origin(a);
  }
  const navLinks = (from: number, to: number) =>
    pages.slice(from, to).map(({ id, label, icon: Icon }) => (
      <a
        key={id}
        href={"#" + id}
        aria-current={page.id === id ? "page" : undefined}
        onClick={() => setNav(false)}
      >
        <Icon size={18} />
        {label}
      </a>
    ));
  return (
    <div className="shell">
      <a
        href="#main"
        className="skip"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        Skip to content
      </a>
      {nav && (
        <button
          aria-label="Close navigation"
          className="scrim"
          onClick={closeNavigation}
        ></button>
      )}
      <aside
        id="sidebar"
        className={nav ? "sidebar opened" : "sidebar"}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            closeNavigation();
          }
        }}
      >
        <a className="brand" href="#overview" onClick={() => setNav(false)}>
          <img src={import.meta.env.BASE_URL + "mark.svg"} alt="" />
          <span>
            Aero<span>Reach</span>
          </span>
        </a>
        <nav aria-label="Main navigation">
          <div className="nav-group">WORKSPACE</div>
          {navLinks(0, 6)}
          <div className="nav-group">REFERENCE</div>
          {navLinks(6, 8)}
        </nav>
        <div className="side-bottom">
          <Database size={17} />
          <div>
            <strong>Airport dataset</strong>
            <small>{data.meta.source} snapshot</small>
          </div>
        </div>
      </aside>
      <div className="workspace" inert={nav}>
        <header className="topbar">
          <button
            id="menu-button"
            className="mobile-toggle icon-btn"
            aria-label="Toggle navigation"
            aria-expanded={nav}
            aria-controls="sidebar"
            onClick={() => setNav(!nav)}
          >
            {nav ? <X /> : <Menu />}
          </button>
          <span className="breadcrumb">
            <Layers size={15} /> Workspace <ChevronRight size={13} />
            <strong>{page.label}</strong>
          </span>
          <span className="status">
            <i className="dot teal" />
            Dataset ready
          </span>
        </header>
        <main id="main" tabIndex={-1}>
          {page.id === "overview" ? (
            <Overview
              data={data}
              departure={departure}
              inspect={inspect}
              change={chooseOrigin}
              search={() => setModal({ kind: "inspect" })}
            />
          ) : page.id === "insights" ? (
            <Insights
              airports={data.airports}
              load={(t, p) => {
                origin(data.airports.find((a) => a.ident === t.departure)!);
                setTrip(t);
                setProfile(p);
                setDestination(
                  data.airports.find((a) => a.ident === t.stops[0]!.ident)!,
                );
                window.location.hash = "trip";
              }}
            />
          ) : page.id === "analysis" ? (
            <Suspense fallback={<p role="status">Loading analysis…</p>}>
              <ScenarioAnalysis key={study} study={study} data={data} />
            </Suspense>
          ) : page.id === "trip" ? (
            <TripSimulator
              airports={data.airports}
              trip={trip}
              setTrip={(next) => {
                setTrip(next);
                const first = data.airports.find(
                  (a) => a.ident === next.stops[0]?.ident,
                );
                if (first) setDestination(first);
              }}
              profile={profile}
              setProfile={setProfile}
              onDeparture={origin}
            />
          ) : page.id === "comparison" ? (
            <Suspense
              fallback={<p role="status">Loading aircraft comparison…</p>}
            >
              <AircraftIntelligence data={data} trip={trip}>
                <Scenarios
                  data={data}
                  origin={departure}
                  target={destination}
                  chooseOrigin={chooseOrigin}
                  chooseTarget={() => setModal({ kind: "destination" })}
                />
              </AircraftIntelligence>
            </Suspense>
          ) : page.id === "explorer" ? (
            <Suspense
              fallback={<p role="status">Loading destination explorer…</p>}
            >
              <DestinationExplorer
                data={data}
                append={(a) => {
                  setTrip((t) => ({
                    ...t,
                    stops: [...t.stops, newStop(a.ident)],
                    prices: { ...t.prices, [a.ident]: t.prices[a.ident] ?? 6 },
                  }));
                  window.location.hash = "trip";
                }}
                baseline={{
                  airports: data.airports,
                  origin: departure,
                  inspect,
                  chooseOrigin,
                }}
                transfer={(scenario, p) => {
                  const from = data.airports.find(
                    (a) => a.ident === scenario.departure,
                  )!;
                  origin(from);
                  setTrip(scenario);
                  setProfile(p);
                  setDestination(
                    data.airports.find(
                      (a) => a.ident === scenario.stops[0]!.ident,
                    )!,
                  );
                  window.location.hash = "trip";
                }}
              />
            </Suspense>
          ) : page.id === "library" ? (
            <Library />
          ) : (
            <Methodology data={data} />
          )}
          <footer className="disclaimer">
            <ShieldCheck size={16} />
            <span>
              AeroReach {version} · Educational travel simulator. Not for
              operational flight planning or navigation.
            </span>
          </footer>
        </main>
      </div>
      {modal && (
        <Dialog
          title={
            modal.kind === "detail"
              ? "Airport details"
              : modal.kind === "departure"
                ? "Select departure airport"
                : modal.kind === "destination"
                  ? "Select destination"
                  : "Find an airport"
          }
          close={() => setModal(null)}
        >
          {modal.kind === "detail" ? (
            <div className="detail-dialog">
              <AirportIdentity a={modal.a} />
              <AirportDetails a={modal.a} data={data} />
              {departure.id !== modal.a.id && (
                <button
                  className="button primary"
                  onClick={() => origin(modal.a)}
                >
                  Use as departure <ArrowRight size={15} />
                </button>
              )}
            </div>
          ) : (
            <AirportPicker airports={data.airports} onPick={select} />
          )}
        </Dialog>
      )}
    </div>
  );
}
export default function App() {
  const [data, setData] = useState<Snapshot | null>(null),
    [error, setError] = useState(false),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    setError(false);
    staticRepository
      .load(ctrl.signal)
      .then(setData)
      .catch(() => {
        if (!ctrl.signal.aborted) setError(true);
      });
    return () => ctrl.abort();
  }, [attempt]);
  if (!data)
    return (
      <main className="load-screen">
        <Activity />
        <h1>AeroReach</h1>
        {error ? (
          <>
            <p role="alert">
              Airport data could not load. Check your connection, then try
              again.
            </p>
            <button
              className="button primary"
              onClick={() => retry(attempt + 1)}
            >
              Retry
            </button>
          </>
        ) : (
          <p role="status">Loading regional airport data…</p>
        )}
      </main>
    );
  return <Workspace data={data} />;
}
