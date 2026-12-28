import { useEffect, useMemo } from "react";
import {
  MapContainer,
  useMap,
  Polyline,
  CircleMarker,
  Tooltip,
} from "react-leaflet";
import type { LatLngTuple } from "leaflet";
import { ContextLayer } from "./AirportMap";
import type { Field } from "../domain/trip";
import type { Result } from "../simulation/trip";
import { statuteMiles } from "../geo/distance";
import { Facts } from "./ui";
function Fit({ points }: { points: LatLngTuple[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length)
      map.fitBounds(points, { padding: [24, 24], maxZoom: 10, animate: false });
  }, [map, points]);
  return null;
}
export function TripMap({ route }: { route: Field[] }) {
  const points = useMemo(
    () => route.map((a): LatLngTuple => [a.lat, a.lon]),
    [route],
  );
  return (
    <section className="panel content">
      <h2>Route map</h2>
      <p>Direct simulation segments, not approved flight routes.</p>
      <div className="map-frame">
        <MapContainer center={[34, -83]} zoom={6} scrollWheelZoom={false}>
          <ContextLayer />
          <Polyline positions={points} pathOptions={{ color: "#146a60" }} />
          {route.map((a, i) => (
            <CircleMarker key={i} center={points[i]!} radius={6}>
              <Tooltip>{a.ident}</Tooltip>
            </CircleMarker>
          ))}
          <Fit points={points} />
        </MapContainer>
      </div>
      <small>
        Regional atlas: Natural Earth · {route.map((a) => a.ident).join(" → ")}
      </small>
    </section>
  );
}
const n = (v: number) => v.toFixed(1);
const stamp = (ms: number) =>
  new Date(ms).toISOString().replace("T", " ").slice(0, 19);
function Table({
  headers,
  rows,
}: {
  headers: string[];
  rows: (string | number)[][];
}) {
  return (
    <div
      className="table-scroll"
      tabIndex={0}
      role="region"
      aria-label={headers.join(", ")}
    >
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function TripResults({ r, capacity }: { r: Result; capacity: number }) {
  return (
    <>
      {r.warnings.length > 0 && (
        <section className="note" role="alert">
          <strong>Scenario warnings</strong>
          <ul>
            {r.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </section>
      )}
      <section className="panel content">
        <h2>Trip summary</h2>
        <div className="profile-grid">
          {[
            ["Elapsed time", n(r.elapsedMin) + " min"],
            ["Fuel consumed", n(r.burnedGal) + " US gal"],
            ["Ending fuel", n(r.remainingGal) + " US gal"],
          ].map(([label, value]) => (
            <div className="panel content" key={label}>
              <small>{label}</small>
              <h3>{value}</h3>
            </div>
          ))}
        </div>
        <Facts
          items={[
            ["Consumed fuel value (USD)", "$" + r.burnCost.toFixed(2)],
            ["Refueling expenditure (USD)", r.expenditure.toFixed(2)],
            [
              "Ending fuel minus assumed reserve",
              n(r.reserveMarginGal) + " US gal",
            ],
            ["Fuel purchased", n(r.purchasedGal) + " US gal"],
            ["Engine-running time", n(r.engineMin) + " min"],
            ["Finished (UTC)", stamp(r.endMs)],
          ]}
        />
      </section>
      <section className="panel content">
        <h2>Leg results</h2>
        <Table
          headers={[
            "Segment",
            "Direct NM",
            "Direct statute mi",
            "Modeled NM",
            "Initial °T",
            "Air min",
            "Start US gal",
            "Landing US gal",
            "Bought US gal",
            "End US gal",
            "Landing UTC",
          ]}
          rows={r.legs.map((l) => [
            l.from + " → " + l.to,
            n(l.directNm),
            n(statuteMiles(l.directNm)),
            n(l.modeledNm),
            l.bearing === null ? "—" : n(l.bearing),
            n(l.airMin),
            n(l.startGal),
            n(l.arrivalGal),
            n(l.purchasedGal),
            n(l.endGal),
            stamp(l.arrivalMs),
          ])}
        />
      </section>
      <section className="panel content">
        <h2>Fuel remaining at each stop</h2>
        {r.legs.map((l, i) => (
          <div key={i}>
            <strong>
              {i + 1}. {l.to}
            </strong>
            <label className="fuel-level">
              Before purchase{" "}
              <meter value={l.beforePurchaseGal} max={capacity} />{" "}
              {n(l.beforePurchaseGal)} US gal
            </label>
            <label className="fuel-level">
              End of stop <meter value={l.endGal} max={capacity} />{" "}
              {n(l.endGal)} US gal
            </label>
          </div>
        ))}
        <h2>Fuel consumed by phase</h2>
        <Table
          headers={[
            "Climb (US gal)",
            "Cruise (US gal)",
            "Descent (US gal)",
            "Ground (US gal)",
          ]}
          rows={[
            [
              n(r.fuelByPhase.climbGal),
              n(r.fuelByPhase.cruiseGal),
              n(r.fuelByPhase.descentGal),
              n(r.fuelByPhase.groundGal),
            ],
          ]}
        />
        <h2>Trip time breakdown</h2>
        <div className="trip-stack" aria-hidden="true">
          {[r.airMin, r.groundMin, r.offMin].map((v, i) => (
            <span
              key={i}
              style={{
                flex: v,
                background: ["#24746b", "#d48a36", "#a7bcb5"][i],
              }}
            />
          ))}
        </div>
        <Table
          headers={[
            "Airborne (min)",
            "Ground engine on (min)",
            "Engine off (min)",
          ]}
          rows={[[n(r.airMin), n(r.groundMin), n(r.offMin)]]}
        />
      </section>
      <section className="panel content">
        <h2>Activity timeline</h2>
        <Table
          headers={[
            "Leg",
            "Start UTC",
            "Activity",
            "Minutes",
            "Burn US gal",
            "Consumed USD",
            "Purchase USD",
            "Remaining US gal",
          ]}
          rows={r.events.map((e) => [
            e.leg,
            stamp(e.startMs),
            e.label,
            n(e.minutes),
            n(e.burnedGal),
            e.burnCostUsd.toFixed(2),
            e.purchaseCostUsd.toFixed(2),
            n(e.remainingGal),
          ])}
        />
      </section>
    </>
  );
}
