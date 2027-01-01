"""Build one validated, atomic static snapshot from the OurAirports CSVs."""
import argparse
import hashlib
import json
import math
import os
import tempfile
from collections import Counter, defaultdict
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.request import urlopen

import pandas as pd
if __package__:
    from .compare import validate
else:
    from compare import validate

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://ourairports.com/data/"
SOURCES = ("airports.csv", "runways.csv", "airport-comments.csv")


def number(value, *, integer=False):
    if not value:
        return None
    result = float(value)
    if not math.isfinite(result) or (integer and not result.is_integer()):
        raise ValueError(f"Invalid numeric field: {value!r}")
    return int(result) if integer else result


def validate_ids(frame, column):
    if frame[column].eq("").any() or frame[column].duplicated().any():
        raise ValueError(f"Missing or duplicate {column}")


def runway_summary(rows):
    open_rows = [r for r in rows if r.closed == "0"]
    lengths = [number(r.length_ft, integer=True) for r in open_rows if r.length_ft]
    if any(length < 0 for length in lengths):
        raise ValueError("Negative runway length")
    flags = [r.lighted for r in open_rows]
    lighting = True if "1" in flags else (False if flags and all(f == "0" for f in flags) else None)
    return {
        "runwayCount": len(open_rows),
        "longestFt": max(lengths, default=None),
        "surfaces": sorted({r.surface.strip() for r in open_rows if r.surface.strip()}),
        "lighted": lighting,
    }


def runway_record(row):
    lengths = [number(getattr(row, k, ""), integer=True) for k in ("length_ft", "width_ft")]
    if any(n is not None and n < 0 for n in lengths):
        raise ValueError(f"Negative runway dimension: {row.id}")
    flag = {"0": False, "1": True, "": None}
    return {"id": int(row.id), "leIdent": getattr(row, "le_ident", "") or None,
            "heIdent": getattr(row, "he_ident", "") or None, "lengthFt": lengths[0],
            "widthFt": lengths[1], "surface": row.surface.strip() or None,
            "lighted": flag[row.lighted], "closed": flag[row.closed]}


def transform(directory, regions, retrieved, country=None, schema=3):
    airports = pd.read_csv(directory / "airports.csv", dtype=str, keep_default_na=False)
    runways = pd.read_csv(directory / "runways.csv", dtype=str, keep_default_na=False)
    comments = pd.read_csv(directory / "airport-comments.csv", dtype=str, keep_default_na=False,
                           skipinitialspace=True, usecols=["id", "airportRef"])
    validate_ids(comments, "id")
    if comments["airportRef"].eq("").any():
        raise ValueError("Missing airportRef in comments")
    comment_counts = Counter(comments["airportRef"])
    validate_ids(airports, "id")
    validate_ids(airports, "ident")
    validate_ids(runways, "id")
    for frame, key in ((airports,"id"),(runways,"id"),(runways,"airport_ref")):
        if not frame[key].str.fullmatch(r"[1-9][0-9]*").all():
            raise ValueError(f"Noncanonical numeric {key}")
    if schema == 3 and not {"le_ident","he_ident","width_ft"}.issubset(runways.columns):
        raise ValueError("Runway detail columns missing; a blank observation is not a missing column")
    selected = airports[airports.iso_region.isin(regions)] if regions else airports
    if country:
        selected = selected[selected.iso_country == country]
    if selected.empty:
        raise ValueError("No airports in configured scope")
    relevant = runways[runways.airport_ref.isin(selected.id)]
    if not relevant.closed.isin(["0", "1", ""]).all() or not relevant.lighted.isin(["0", "1", ""]).all():
        raise ValueError("Unexpected runway flag")
    grouped = defaultdict(list)
    for runway in relevant.itertuples():
        grouped[runway.airport_ref].append(runway)
    records = []
    for row in selected.sort_values("ident").itertuples():
        lat, lon = number(row.latitude_deg), number(row.longitude_deg)
        if lat is None or lon is None or not (-90 <= lat <= 90 and -180 <= lon <= 180):
            raise ValueError(f"Invalid coordinates for {row.ident}")
        if not all([row.name, row.iso_region, row.iso_country, row.type]):
            raise ValueError(f"Missing required airport field: {row.ident}")
        records.append({
            "id": int(row.id), "ident": row.ident, "icao": row.icao_code or None,
            "gps": row.gps_code or None, "iata": row.iata_code or None, "local": row.local_code or None,
            "name": row.name, "lat": lat, "lon": lon, "elevationFt": number(row.elevation_ft, integer=True),
            "municipality": row.municipality or None, "region": row.iso_region, "country": row.iso_country,
            "type": row.type, "commentCount": comment_counts[row.id], **runway_summary(grouped.get(row.id, [])),
        })
        if schema == 3:
            records[-1]["runways"] = sorted((runway_record(r) for r in grouped.get(row.id, [])), key=lambda r: r["id"])
    return {"meta": {
        "schemaVersion": schema, "source": "OurAirports", "retrieved": retrieved,
        **({"country": country} if country else {}),
        "inputs": [{"url": BASE + name, "sha256": hashlib.sha256((directory / name).read_bytes()).hexdigest()}
                   for name in SOURCES],
        "regions": sorted(regions), "count": len(records),
        "byRegion": dict(sorted(Counter(r["region"] for r in records).items())),
        "byType": dict(sorted(Counter(r["type"] for r in records).items())),
        "inputAirportRows": len(airports), "inputRunwayRows": len(runways), "inputCommentRows": len(comments),
        "matchedCommentRows": sum(r["commentCount"] for r in records),
        "matchedRunwayRows": len(relevant), "missingElevation": sum(r["elevationFt"] is None for r in records),
        "withoutReportedLength": sum(r["longestFt"] is None for r in records),
        "notCollected": ["fuelAvailability", "publicAccess", "operatingHours", "suitability"],
    }, "airports": records}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, default=ROOT / "pipeline/regions.json")
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--input-dir", type=Path, help="Read archived airport, runway and comment CSVs instead of downloading")
    source.add_argument("--replay", action="store_true", help="Download and verify the pinned release inputs")
    parser.add_argument("--retrieved", type=date.fromisoformat, help="Actual UTC retrieval date of archived inputs")
    parser.add_argument("--output", type=Path, default=ROOT / "data/raw/candidate.json")
    args = parser.parse_args()
    if bool(args.input_dir) != bool(args.retrieved):
        parser.error("--input-dir and --retrieved must be used together")
    config = json.loads(args.config.read_text())
    regions = config["regions"]
    production = args.output.resolve() == (ROOT / "public/data/airports.json").resolve()
    if production and not args.replay:
        parser.error("Build a candidate outside public/data, compare it and review it before promotion.")
    if config.get("country") is not None and (not isinstance(config["country"], str) or len(config["country"]) != 2):
        parser.error("country must be a two-letter country code")
    if not isinstance(regions, list) or not all(isinstance(code, str) and code for code in regions):
        raise ValueError("regions must be a list of ISO region codes (empty = worldwide)")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=args.output.parent) as temp:
        directory = args.input_dir or Path(temp)
        lock = json.loads((ROOT / "pipeline/snapshot.lock.json").read_text()) if args.replay else None
        if not args.input_dir:
            for name in SOURCES:
                url = lock["baseUrl"] + name if lock else BASE + name
                with urlopen(url, timeout=90) as response:
                    payload = response.read()
                if lock and hashlib.sha256(payload).hexdigest() != lock["sha256"][name]:
                    raise ValueError(f"Pinned input checksum mismatch: {name}")
                (directory / name).write_bytes(payload)
        retrieved = date.fromisoformat(lock["retrieved"]) if lock else args.retrieved or datetime.now(timezone.utc).date()
        snapshot = transform(directory, regions, retrieved.isoformat(), config.get("country"),
                             lock.get("schemaVersion", 2) if lock else 3)
        validate(snapshot)
        # Stage next to the target to inherit its directory ACL on Windows.
        fd, candidate = tempfile.mkstemp(dir=args.output.parent, suffix=".json.tmp")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as stream:
                json.dump(snapshot, stream, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
            os.chmod(candidate, 0o644)
            if production and hashlib.sha256(Path(candidate).read_bytes()).hexdigest() != lock.get("snapshotSha256"):
                raise ValueError("Replay differs from reviewed release digest; production snapshot unchanged")
            os.replace(candidate, args.output)
        finally:
            Path(candidate).unlink(missing_ok=True)
        print(json.dumps(snapshot["meta"], indent=2))


if __name__ == "__main__":
    main()
