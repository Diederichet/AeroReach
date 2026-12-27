"""Reduce locally archived Natural Earth GeoJSON to lightweight regional context."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REGION = (-94, 24, -73, 41)


def coordinates(value):
    if not value:
        return
    if isinstance(value[0], (int, float)):
        yield value
    else:
        for item in value:
            yield from coordinates(item)


def simplify(value):
    if not value:
        return []
    if isinstance(value[0], (int, float)):
        return [round(n, 3) for n in value[:2]]
    return [simplify(child) for child in value]


def main():
    features = []
    for layer in ("states", "rivers", "places"):
        path = ROOT / "data/raw" / f"{layer}.geojson"
        for feature in json.loads(path.read_text(encoding="utf-8"))["features"]:
            geometry, props = feature["geometry"], feature["properties"]
            if not any(REGION[0] <= pt[0] <= REGION[2] and REGION[1] <= pt[1] <= REGION[3]
                       for pt in coordinates(geometry["coordinates"])):
                continue
            if layer == "places" and props["pop_max"] < 15000:
                continue
            features.append({"type": "Feature", "properties": {"layer": layer, "name": props["name"]},
                             "geometry": {"type": geometry["type"], "coordinates": simplify(geometry["coordinates"])}})
    (ROOT / "public/data/context.json").write_text(json.dumps({"type": "FeatureCollection", "features": features},
                                                    separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main()
