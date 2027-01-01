import json
import tempfile
import unittest
from collections import namedtuple
from pathlib import Path

from pipeline.build import ROOT, number, runway_summary, transform

Runway = namedtuple("Runway", "closed length_ft surface lighted")


class RunwayTests(unittest.TestCase):
    def test_closure_and_unknowns(self):
        rows = [Runway("1", "9000", "CON", "1"), Runway("", "8000", "ASP", "1"),
                Runway("0", "1500", "GRS", "0"), Runway("0", "", "", "")]
        self.assertEqual(runway_summary(rows), {"runwayCount": 2, "longestFt": 1500,
                                               "surfaces": ["GRS"], "lighted": None})
        self.assertIsNone(runway_summary([])["longestFt"])
        self.assertEqual(runway_summary([Runway("0", "", "", "0")])["lighted"], False)
        self.assertEqual(runway_summary([Runway("0", "", "", "1")])["lighted"], True)

    def test_invalid_numbers(self):
        for value in ["nan", "inf", "bad"]:
            with self.assertRaises(ValueError):
                number(value)
        self.assertIsNone(number(""))
        self.assertEqual(number("0"), 0)

    def test_join_scope_missing_and_duplicates(self):
        with tempfile.TemporaryDirectory(dir=ROOT) as directory:
            root = Path(directory)
            header = "id,ident,icao_code,gps_code,iata_code,local_code,name,latitude_deg,longitude_deg,elevation_ft,municipality,iso_region,iso_country,type\n"
            first = "1,TEST,,,,,Test facility,12,34,,,XX-A,XX,small_airport\n"
            second = "2,OTHER,,,,,Other facility,12,35,,,XX-B,XX,heliport\n"
            (root / "airports.csv").write_text(header + first + second)
            (root / "airport-comments.csv").write_text('"id", "airportRef"\n20,1\n21,1\n22,9\n')
            (root / "runways.csv").write_text("id,airport_ref,airport_ident,length_ft,surface,lighted,closed,le_ident,he_ident,width_ft\n8,1,OLD-CODE,2500,GRS,0,0,04,22,\n9,2,TEST,9000,ASPH,1,0,,,100\n")
            snapshot = transform(root, ["XX-A"], "2026-01-02")
            row, = snapshot["airports"]
            self.assertEqual(row["commentCount"], 2)
            self.assertEqual(snapshot["meta"]["matchedCommentRows"], 2)
            self.assertEqual(transform(root, ["XX-B"], "2026-01-02")["airports"][0]["commentCount"], 0)
            self.assertEqual(row["longestFt"], 2500)
            self.assertIsNone(row["elevationFt"])
            self.assertIsNone(row["icao"])
            self.assertEqual(row["runways"][0]["leIdent"],"04")
            self.assertIsNone(row["runways"][0]["widthFt"])
            replay = transform(root, ["XX-A"], "2026-01-02")
            self.assertEqual(json.dumps(snapshot,ensure_ascii=False).encode(),json.dumps(replay,ensure_ascii=False).encode())
            self.assertEqual(snapshot["meta"]["byRegion"], {"XX-A": 1})
            self.assertEqual(snapshot["meta"]["inputs"][0]["sha256"], transform(root, [], "2026-01-02")["meta"]["inputs"][0]["sha256"])
            (root / "airports.csv").write_text(header + first + first)
            with self.assertRaisesRegex(ValueError, "duplicate"):
                transform(root, [], "2026-01-02")

    def test_bundled_snapshot_has_provenance(self):
        snapshot = json.loads((ROOT / "public/data/airports.json").read_text(encoding="utf-8"))
        self.assertEqual(len(snapshot["meta"]["inputs"]), 3)
        self.assertEqual(snapshot["meta"]["schemaVersion"], 3)
        self.assertEqual(sum(row["commentCount"] for row in snapshot["airports"]), snapshot["meta"]["matchedCommentRows"])
        self.assertEqual(sum(snapshot["meta"]["byType"].values()), len(snapshot["airports"]))
