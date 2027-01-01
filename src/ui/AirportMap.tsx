import { useEffect, useMemo, useState } from "react";
import L from "leaflet";
import type { FeatureCollection } from "geojson";
import {
  MapContainer,
  TileLayer,
  GeoJSON,
  CircleMarker,
  Marker,
  Tooltip,
  useMap,
  useMapEvents,
  ScaleControl,
  Pane,
} from "react-leaflet";
import { Crosshair, Map as MapIcon, Minus, Plus, Search } from "lucide-react";
import { primaryCode, type Airport } from "../domain/models";
import { streetTiles } from "../integrations/catalog";
import "leaflet/dist/leaflet.css";
const hubIcon = L.divIcon({
  className: "hub-icon",
  html: "<span>✈</span>",
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});
export function ContextLayer({ places = true }: { places?: boolean } = {}) {
  const [data, setData] = useState<FeatureCollection | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(import.meta.env.BASE_URL + "data/context.json", {
      signal: ctrl.signal,
    })
      .then((r) => r.json())
      .then(setData)
      .catch(() => {});
    return () => ctrl.abort();
  }, []);
  if (!data) return null;
  return (
    <GeoJSON
      data={data}
      filter={(feature) => places || feature.properties?.layer !== "places"}
      interactive={false}
      style={(f) =>
        f?.properties?.layer === "rivers"
          ? { color: "#abcac9", weight: 1.5, opacity: 0.9 }
          : {
              color: "#adbaaa",
              weight: 1.2,
              fillColor: "#e5eadb",
              fillOpacity: 1,
            }
      }
      pointToLayer={(_, coords) =>
        L.circleMarker(coords, {
          radius: 2,
          color: "#96a393",
          interactive: false,
        })
      }
      onEachFeature={(feature, layer) => {
        if (feature.properties?.layer === "places") {
          const label = document.createElement("span");
          label.textContent = feature.properties.name;
          layer.bindTooltip(label, {
            permanent: true,
            className: "place-label",
            direction: "top",
            offset: [0, -2],
          });
        }
      }}
    />
  );
}
function Markers({
  airports,
  departure,
  inspect,
}: {
  airports: Airport[];
  departure: Airport;
  inspect: (a: Airport) => void;
}) {
  const map = useMap(),
    [revision, refresh] = useState(0);
  useMapEvents({ moveend: () => refresh((n) => n + 1) });
  useEffect(() => {
    map.setView([departure.lat, departure.lon], map.getZoom(), {
      animate: false,
    });
  }, [departure, map]);
  const pins = useMemo(() => {
    const bounds = map.getBounds().pad(0.05),
      cells = new Set<string>();
    // At small scales keep the larger facilities visible first; zoom or search for the rest.
    return airports
      .filter(
        (a) =>
          a.id !== departure.id &&
          a.type !== "closed" &&
          bounds.contains([a.lat, a.lon]),
      )
      .sort(
        (a, b) =>
          Number(!!b.icao) - Number(!!a.icao) || b.runwayCount - a.runwayCount,
      )
      .filter((a) => {
        const p = map.project([a.lat, a.lon]);
        const size = map.getZoom() > 11 ? 9 : 36;
        const key = Math.floor(p.x / size) + ":" + Math.floor(p.y / size);
        if (cells.has(key)) return false;
        cells.add(key);
        return true;
      });
    // Leaflet's viewport is mutable; revision invalidates the projection cache.
  }, [airports, departure, map, revision]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {pins.map((a) => (
        <CircleMarker
          key={a.id}
          center={[a.lat, a.lon]}
          radius={4}
          pathOptions={{
            color: "white",
            weight: 1.5,
            fillColor: "#33786e",
            fillOpacity: 1,
          }}
          eventHandlers={{ click: () => inspect(a) }}
        >
          <Tooltip>
            {primaryCode(a)} · {a.name}
          </Tooltip>
        </CircleMarker>
      ))}
      <Marker
        position={[departure.lat, departure.lon]}
        icon={hubIcon}
        eventHandlers={{ click: () => inspect(departure) }}
        title={primaryCode(departure)}
      >
        <Tooltip
          permanent
          direction="right"
          offset={[14, 0]}
          className="hub-label"
        >
          {primaryCode(departure)}
        </Tooltip>
      </Marker>
    </>
  );
}
function Controls({ departure }: { departure: Airport }) {
  const map = useMap();
  return (
    <div className="map-controls">
      <button title="Zoom in" aria-label="Zoom in" onClick={() => map.zoomIn()}>
        <Plus />
      </button>
      <button
        title="Zoom out"
        aria-label="Zoom out"
        onClick={() => map.zoomOut()}
      >
        <Minus />
      </button>
      <button
        title="Reset view to departure"
        aria-label="Center on departure"
        onClick={() => map.setView([departure.lat, departure.lon], 8)}
      >
        <Crosshair />
      </button>
    </div>
  );
}
export function AirportMap({
  airports,
  departure,
  inspect,
  search,
}: {
  airports: Airport[];
  departure: Airport;
  inspect: (a: Airport) => void;
  search: () => void;
}) {
  const [street, setStreet] = useState(true),
    [failed, setFailed] = useState(false);
  return (
    <section className="panel map-panel">
      <header className="card-head">
        <h2>
          <MapIcon />
          Airport map
        </h2>
        <button
          className="icon-btn"
          aria-label="Find airport on map"
          title="Find airport"
          onClick={search}
        >
          <Search size={17} />
        </button>
      </header>
      <div className="map-frame" aria-label="Regional airport map">
        <MapContainer
          center={[departure.lat, departure.lon]}
          zoom={8}
          minZoom={3}
          maxZoom={18}
          zoomControl={false}
          scrollWheelZoom={false}
          preferCanvas
        >
          {!street && (
            <Pane name="regional-context" style={{ zIndex: 250 }}>
              <ContextLayer />
            </Pane>
          )}
          {street && (
            <TileLayer
              {...streetTiles}
              maxZoom={19}
              updateWhenIdle
              eventHandlers={{
                tileerror: () => {
                  setStreet(false);
                  setFailed(true);
                },
              }}
            />
          )}
          <Markers
            airports={airports}
            departure={departure}
            inspect={inspect}
          />
          <Controls departure={departure} />
          <ScaleControl position="bottomleft" imperial={false} />
        </MapContainer>
        <button
          className="layer-toggle"
          title={street ? "Switch to offline atlas" : "Switch to street map"}
          aria-label={
            street ? "Switch to offline atlas" : "Switch to street map"
          }
          onClick={() => {
            setStreet(!street);
            setFailed(false);
          }}
        >
          <MapIcon size={13} />
          {street ? "Street map" : "Regional atlas"} <span>⇄</span>
        </button>
      </div>
      <footer className="map-legend">
        <span>
          <i className="dot orange" />
          Departure
        </span>
        <span>
          <i className="dot teal" />
          Airport
        </span>
        <small>
          {street
            ? "OpenStreetMap"
            : failed
              ? "Offline atlas · Natural Earth"
              : "Natural Earth"}
        </small>
      </footer>
    </section>
  );
}
