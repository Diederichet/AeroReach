import { useId, useMemo, useRef, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Search, X, ArrowUpRight, MapPin } from "lucide-react";
import {
  primaryCode,
  regionName,
  searchAirports,
  type Airport,
} from "../domain/models";
const featuredAirports = new Set([
  "KLQK",
  "KGMU",
  "KGYH",
  "KAND",
  "KCEU",
  "KSPA",
]);
export const fmt = (value: number) => value.toLocaleString("en-US");
export const feet = (value: number | null) =>
  value === null ? "Unknown" : fmt(value) + " ft";
export const location = (a: Airport) =>
  [a.municipality, regionName(a.region)].filter(Boolean).join(", ");
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog-body">
        <header className="card-head">
          <h2 id={id}>{title}</h2>
          <button
            className="icon-btn"
            aria-label="Close dialog"
            onClick={close}
          >
            <X size={18} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function AirportPicker({
  airports,
  onPick,
}: {
  airports: Airport[];
  onPick: (a: Airport) => void;
}) {
  const [q, setQ] = useState("");
  const filtered = useMemo(
    () =>
      q.trim()
        ? searchAirports(airports, q).sort((a, b) => {
            const exact = (v: Airport) =>
              Number(
                [v.ident, v.icao, v.local, v.iata].includes(
                  q.trim().toUpperCase(),
                ),
              );
            return exact(b) - exact(a);
          })
        : [...airports].sort(
            (a, b) =>
              Number(featuredAirports.has(b.ident)) -
              Number(featuredAirports.has(a.ident)),
          ),
    [q, airports],
  );
  return (
    <>
      <label className="search">
        <Search size={17} />
        <input
          type="text"
          enterKeyHint="go"
          onKeyDown={(e) => {
            if (e.key === "Enter" && filtered[0]) {
              e.preventDefault();
              onPick(filtered[0]);
            }
          }}
          autoFocus
          aria-label="Search airports"
          placeholder="Search identifier, city, airport, or state"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      <p className="muted" role="status">
        {filtered.length
          ? fmt(filtered.length) +
            " matches · showing " +
            Math.min(30, filtered.length) +
            " · Enter selects first"
          : "No matches. Try a code like KGMU or a city in the Southeast."}
      </p>
      <div className="results">
        {filtered.slice(0, 30).map((a) => (
          <button key={a.id} className="airport-row" onClick={() => onPick(a)}>
            <span className="code">{primaryCode(a)}</span>
            <span>
              <strong>{a.name}</strong>
              <small>
                {location(a)} · {a.type.replaceAll("_", " ")}
              </small>
            </span>
            <ArrowUpRight size={16} />
          </button>
        ))}
      </div>
    </>
  );
}
export function AirportIdentity({ a }: { a: Airport }) {
  return (
    <>
      <div className="airport-ident">{primaryCode(a)}</div>
      <h3 className="airport-name">{a.name}</h3>
      <div className="place">
        <MapPin size={14} />
        {location(a)}
      </div>
    </>
  );
}
export function Facts({ items }: { items: [string, string][] }) {
  return (
    <dl className="facts">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
