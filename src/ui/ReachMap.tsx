import { memo, useEffect, useState } from "react";
import L from "leaflet";
import {
  MapContainer,
  useMap,
  CircleMarker,
  Tooltip,
  Pane,
  Polygon,
  Polyline,
} from "react-leaflet";
import { ContextLayer } from "./AirportMap";
import type { Airport } from "../domain/models";
import type { Row } from "../simulation/reach";
import type { Analysis } from "../simulation/reach.worker";
const Dots = memo(function Dots({
  rows,
  onPick,
}: {
  rows: Row[];
  onPick: (row: Row) => void;
}) {
  const map = useMap();
  // Keep one renderer for the map lifetime. Strict Mode replays marker effects.
  const [canvas] = useState(() =>
    L.canvas({ padding: 0.25, pane: "markerPane" }),
  );
  useEffect(() => {
    const group = L.layerGroup().addTo(map);
    for (const r of rows) {
      L.circleMarker([r.a.lat, r.a.lon], {
        renderer: canvas,
        radius: r.reasons.length ? 2.5 : 4,
        stroke: false,
        fillColor: r.reasons.length ? "#78575a" : "#007562",
        fillOpacity: 0.85,
      })
        .bindTooltip(() => {
          const label = document.createElement("span");
          label.textContent =
            r.a.ident + " · " + (r.reasons.join(", ") || "Within limits");
          return label;
        })
        .on("click", () => onPick(r))
        .addTo(group);
    }
    return () => {
      group.remove();
    };
  }, [map, rows, onPick, canvas]);
  return null;
});
function Center({ origin, selected }: { origin: Airport; selected?: Airport }) {
  const map = useMap();
  useEffect(() => {
    if (selected)
      map.fitBounds(
        [
          [origin.lat, origin.lon],
          [selected.lat, selected.lon],
        ],
        { padding: [30, 30], maxZoom: 9 },
      );
    else map.setView([origin.lat, origin.lon], 6);
  }, [map, origin, selected]);
  return null;
}
export const bandColor = (minutes: number) =>
  ({ 60: "#274189", 120: "#985916", 180: "#66518e" })[minutes] ?? "#297c72";
export const ReachMap = memo(function ReachMap({
  origin,
  rows,
  bands,
  selected,
  onPick,
}: {
  origin: Airport;
  rows: Row[];
  bands: Analysis["bands"];
  selected?: Airport;
  onPick: (r: Row) => void;
}) {
  const point: [number, number] = [origin.lat, origin.lon];
  return (
    <div className="map-frame">
      <MapContainer center={point} zoom={6} scrollWheelZoom={false}>
        <ContextLayer />
        <Pane name="reach-bands" style={{ zIndex: 450 }}>
          {bands.map((b) => (
            <Polygon
              key={b.minutes}
              positions={b.points}
              pathOptions={{
                color: bandColor(b.minutes),
                weight: 2,
                fillOpacity: 0.035,
                dashArray: "6 4",
              }}
            >
              <Tooltip>{b.minutes} min theoretical limit</Tooltip>
            </Polygon>
          ))}
        </Pane>
        <Dots rows={rows} onPick={onPick} />
        {selected && (
          <>
            <CircleMarker
              center={[selected.lat, selected.lon]}
              pane="tooltipPane"
              radius={6}
              pathOptions={{
                color: "#122b50",
                fillColor: "#fff",
                fillOpacity: 1,
              }}
            >
              <Tooltip permanent direction="bottom">
                {selected.ident}
              </Tooltip>
            </CircleMarker>
            <Polyline
              pane="reach-bands"
              positions={[point, [selected.lat, selected.lon]]}
              pathOptions={{ color: "#232d50", weight: 3 }}
            />
          </>
        )}
        <CircleMarker
          center={point}
          radius={8}
          pane="tooltipPane"
          pathOptions={{ color: "#fff", fillColor: "#163c54", fillOpacity: 1 }}
        >
          <Tooltip permanent direction="top">
            {origin.ident}
          </Tooltip>
        </CircleMarker>
        <Center origin={origin} selected={selected} />
      </MapContainer>
    </div>
  );
});
