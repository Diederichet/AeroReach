import copy
import hashlib
import json
import unittest
from pipeline.build import ROOT
from pipeline.compare import compare, markdown, validate


class ReviewTests(unittest.TestCase):
    def setUp(self):
        self.full=json.loads((ROOT/"public/data/airports.json").read_bytes())
        a=next(a for a in self.full["airports"] if a["ident"]=="KLQK")
        self.base={"meta":dict(self.full["meta"],count=1,byRegion={a["region"]:1},byType={a["type"]:1},
                              matchedRunwayRows=len(a["runways"]),matchedCommentRows=a["commentCount"]), "airports":[a]}

    def test_release_digest_and_schema_compatibility(self):
        release=(ROOT/"public/data/airports.json").read_bytes()
        self.assertEqual(hashlib.sha256(release).hexdigest(),json.loads((ROOT/"pipeline/snapshot.lock.json").read_text())["snapshotSha256"])
        validate(self.full)
        legacy=copy.deepcopy(self.base)
        legacy["meta"]["schemaVersion"]=2
        del legacy["airports"][0]["runways"]
        r=compare(legacy,self.base)
        self.assertFalse(r["changes"])
        self.assertIn("Schema changed",markdown(r))
        self.assertEqual(compare(self.base,self.base)["materialWarnings"],[])

    def test_membership_and_field_changes_by_id(self):
        candidate=copy.deepcopy(self.base)
        r=candidate["airports"][0]
        r.update(name="Renamed",ident="NEW",lat=r["lat"]+.02,municipality=None)
        runway=r["runways"][0]
        runway["widthFt"]=None
        report=compare(self.base,candidate)
        fields=report["changes"][0]["changes"]
        self.assertEqual(fields["municipality"]["missingness"],"now missing")
        self.assertIn("runways",fields)
        self.assertEqual(fields["ident"]["after"],"NEW")
        self.assertEqual(fields["lat"]["before"],self.base["airports"][0]["lat"])
        r["id"]+=1
        report=compare(self.base,candidate)
        self.assertEqual(report["removedIds"],[self.base["airports"][0]["id"]])
        self.assertEqual(report["addedIds"],[r["id"]])

    def test_invalid_candidates_fail_closed(self):
        for mutate in (lambda d:d["airports"][0].update(lat=95),
                       lambda d:d["airports"][0].update(longestFt=100000),
                       lambda d:d["airports"][0].update(metadata={"hours":{"value":"24/7"}}),
                       lambda d:d["meta"].update(benchmarkOnly=True),
                       lambda d:d["meta"].update(country="ZZ"),
                       lambda d:d["meta"].update(byRegion={})):
            d=copy.deepcopy(self.base)
            mutate(d)
            with self.assertRaises(ValueError):
                validate(d)

    def test_reclassification_and_runway_missingness_are_auditable(self):
        candidate = copy.deepcopy(self.base)
        airport = candidate["airports"][0]
        airport.update(type="small_airport", region="US-NC", longestFt=None,
                       surfaces=["GRS"], lighted=False)
        # Use a distinct classification regardless of how the fixture is classified.
        airport["type"] = "large_airport" if self.base["airports"][0]["type"] != "large_airport" else "small_airport"
        for runway in airport["runways"]:
            runway.update(lengthFt=None, surface="GRS", lighted=False)
        candidate["meta"].update(byType={airport["type"]:1}, byRegion={"US-NC":1})
        review = compare(self.base, candidate)
        fields = review["changes"][0]["changes"]
        self.assertTrue({"region","type","longestFt","surfaces","lighted","runways"} <= fields.keys())
        self.assertFalse(fields["lighted"]["after"])
        self.assertNotIn("missingness", fields["lighted"])
        self.assertEqual(fields["longestFt"]["missingness"], "now missing")
        self.assertEqual(review["missingByRegion"]["candidate"]["US-NC"]["longestFt"],1)
