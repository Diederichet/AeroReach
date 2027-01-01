"""Read-only release comparison. Writes review reports, never a release snapshot."""
import argparse
from collections import Counter
from datetime import date
import hashlib
import json
import math
from pathlib import Path
import re

REQUIRED = ("ident", "name", "type", "region", "country")
OPTIONAL = ("icao", "iata", "local", "gps", "municipality", "elevationFt", "longestFt", "lighted")
FIELDS = REQUIRED + OPTIONAL + ("lat", "lon", "surfaces", "runwayCount", "commentCount", "metadata")


def check(condition, message):
    if not condition:
        raise ValueError(message)


def counts(rows, field):
    return dict(sorted(Counter(r[field] for r in rows).items()))


def validate(snapshot):
    meta, rows = snapshot["meta"], snapshot["airports"]
    check(not meta.get("benchmarkOnly"), "Benchmark-only data is not eligible for release")
    check(meta["schemaVersion"] in (2, 3), "Unsupported snapshot schema")
    check(isinstance(rows, list) and rows and meta["count"] == len(rows), "Inventory count mismatch")
    date.fromisoformat(meta["retrieved"])
    urls = [i["url"] for i in meta["inputs"]]
    check(len(set(urls)) == len(urls) and all(any(url.endswith("/"+name) for url in urls)
          for name in ("airports.csv", "runways.csv", "airport-comments.csv")), "Missing or duplicate input provenance")
    check(meta["source"] and all(i["url"].startswith(("https://", "http://")) and
          re.fullmatch("[0-9a-f]{64}", i["sha256"]) for i in meta["inputs"]), "Invalid source provenance")
    for key in ("id", "ident"):
        check(len({r[key] for r in rows}) == len(rows), "Duplicate airport "+key)
    for key, field in (("byType","type"),("byRegion","region")):
        check(meta[key] == counts(rows, field), "Incorrect "+key)
    runway_ids = set()
    for a in rows:
        ident = a["ident"]
        check(not meta.get("regions") or a["region"] in meta["regions"], "Airport outside configured regions: "+ident)
        check(not meta.get("country") or a["country"]==meta["country"], "Airport outside configured country: "+ident)
        check(type(a["id"]) is int and a["id"] > 0, "Invalid airport ID")
        check(all(isinstance(a[k], str) and a[k].strip() for k in REQUIRED), "Missing required airport field")
        check(all(type(a[k]) in (float,int) and math.isfinite(a[k]) and abs(a[k]) <= limit
                  for k,limit in (("lat",90),("lon",180))), "Invalid coordinates: "+ident)
        check(all(k in a for k in OPTIONAL), "Missing nullable field: "+ident)
        for k in ("icao","iata","gps","local","municipality"):
            check(a[k] is None or isinstance(a[k],str) and a[k].strip(), "Invalid optional text: "+ident)
        check(a["elevationFt"] is None or type(a["elevationFt"]) is int,"Invalid elevation")
        for key, item in a.get("metadata",{}).items():
            check(key in ("publicUse","fuelTypes","fbo","website","transport","hours","landingFees","parkingFees"),"Unknown metadata field")
            check(all(isinstance(item.get(k),str) and item[k].strip() for k in ("value","sourceName","license","sourceUrl")), "Unattributed metadata")
            check(item["sourceUrl"].startswith(("https://","http://")), "Invalid metadata source URL")
            date.fromisoformat(item["retrieved"])
            if "asOf" in item:
                date.fromisoformat(item["asOf"])
        for k in ("commentCount","runwayCount"):
            check(type(a[k]) is int and a[k]>=0, "Invalid count: "+ident)
        check(a["lighted"] is None or type(a["lighted"]) is bool, "Invalid lighting")
        check(isinstance(a["surfaces"],list) and all(isinstance(s,str) and s for s in a["surfaces"]), "Invalid surfaces")
        check(a["longestFt"] is None or type(a["longestFt"]) is int and a["longestFt"]>=0, "Invalid length")
        if meta["schemaVersion"] == 2:
            continue
        check(isinstance(a.get("runways"),list), "Missing runway detail: "+ident)
        for r in a["runways"]:
            check(type(r["id"]) is int and r["id"]>0 and r["id"] not in runway_ids, "Invalid or duplicate runway ID")
            runway_ids.add(r["id"])
            for k in ("lengthFt","widthFt"):
                check(r[k] is None or type(r[k]) is int and r[k]>=0, "Invalid runway dimension")
            for k in ("closed","lighted"):
                check(r[k] is None or type(r[k]) is bool, "Invalid runway flag")
            for k in ("leIdent","heIdent","surface"):
                check(r[k] is None or isinstance(r[k],str) and r[k].strip(), "Invalid runway text")
        opened=[r for r in a["runways"] if r["closed"] is False]
        lights=[r["lighted"] for r in opened]
        lighting=True if True in lights else False if lights and all(v is False for v in lights) else None
        check((len(opened),max((r["lengthFt"] for r in opened if r["lengthFt"] is not None),default=None),
               sorted({r["surface"] for r in opened if r["surface"]}),lighting)==
              (a["runwayCount"],a["longestFt"],a["surfaces"],a["lighted"]), "Runway aggregate mismatch: "+ident)
    if meta["schemaVersion"]==3:
        check(len(runway_ids)==meta["matchedRunwayRows"], "Runway total mismatch")
    check(sum(a["commentCount"] for a in rows)==meta["matchedCommentRows"], "Comment total mismatch")


def difference(before, after, keys):
    changes={}
    for k in keys:
        old,new=before.get(k),after.get(k)
        if old!=new:
            changes[k]={"before":old,"after":new}
            if (old in (None,"",[])) != (new in (None,"",[])):
                changes[k]["missingness"]="now missing" if new in (None,"",[]) else "now reported"
    return changes


def compare(before,after):
    for snapshot in (before,after):
        validate(snapshot)
    old,new=({a["id"]:a for a in s["airports"]} for s in (before,after))
    changes=[]
    warnings=[]
    for id_ in sorted(old.keys() & new.keys()):
        a,b=old[id_],new[id_]
        diff=difference(a,b,FIELDS)
        if "runways" in a and "runways" in b:
            left,right=({r["id"]:r for r in x["runways"]} for x in (a,b))
            runways={}
            for rid in sorted(left.keys()|right.keys()):
                if left.get(rid)!=right.get(rid):
                    runways[rid]=difference(left.get(rid,{}),right.get(rid,{}),sorted(set(left.get(rid,{}))|set(right.get(rid,{}))))
            if runways:
                diff["runways"]=runways
        if diff:
            changes.append({"id":id_,"ident":b["ident"],"changes":diff})
    added,removed=sorted(new.keys()-old.keys()),sorted(old.keys()-new.keys())
    if added or removed:
        warnings.append("Inventory membership changed")
    if before["meta"]["schemaVersion"]!=after["meta"]["schemaVersion"]:
        warnings.append("Schema changed; runway detail is not comparable across schemas")
    frequencies=Counter(k for row in changes for k in row["changes"])
    if frequencies:
        warnings.append("Review field changes: "+", ".join(f"{k} ({v})" for k,v in sorted(frequencies.items())))
    if before["meta"]["inputs"]!=after["meta"]["inputs"]:
        warnings.append("Source inputs changed; verify archive and replay digests")
    if any(before["meta"].get(k)!=after["meta"].get(k) for k in ("regions","country")):
        warnings.append("Configured geographic scope changed")
    def missing(rows):
        return {region:{k:sum(a.get(k) in (None,"",[]) for a in group) for k in OPTIONAL+("surfaces",)}
                for region,group in ((reg,[a for a in rows if a["region"]==reg]) for reg in sorted({a["region"] for a in rows}))}
    return {"reportVersion":1,"baseline":before["meta"],"candidate":after["meta"],"addedIds":added,"removedIds":removed,
            "changes":changes,"missingByRegion":{"baseline":missing(before["airports"]),"candidate":missing(after["airports"])},
            "materialWarnings":warnings,"decision":"Manual review required; no files promoted"}


def markdown(r):
    def value(v):
        if v is None:
            return "unknown"
        return json.dumps(v, ensure_ascii=False, sort_keys=True).replace("|", "\\|")

    lines = ["# Airport snapshot comparison", "", r["decision"], "",
             f"Added IDs: {r['addedIds']}", f"Removed IDs: {r['removedIds']}",
             f"Changed airports: {len(r['changes'])}", "", "## Review flags", "",
             *("- " + w for w in r["materialWarnings"] or ["No material field changes."])]
    for index, key in enumerate(("baseline", "candidate")):
        meta = r[key]
        lines.extend(["", "## " + key.title(), "",
                      f"{meta['source']} · {meta['retrieved']} UTC · schema {meta['schemaVersion']} · {meta['count']} airports", ""])
        if "snapshotSha256" in r:
            lines.append("Snapshot SHA-256: " + r["snapshotSha256"][index])
        lines.extend(["", "| Source URL | Input SHA-256 |", "| --- | --- |"])
        lines.extend(f"| {i['url']} | {i['sha256']} |" for i in meta["inputs"])

    for key, title in (("byRegion", "Region"), ("byType", "Airport type")):
        left, right = r["baseline"][key], r["candidate"][key]
        lines.extend(["", f"| {title} | Before | After | Change |", "| --- | ---: | ---: | ---: |"])
        for label in sorted(left.keys() | right.keys()):
            a, b = left.get(label, 0), right.get(label, 0)
            lines.append(f"| {label} | {a} | {b} | {b-a:+d} |")

    lines.extend(["", "## Missingness by region", ""])
    left, right = (r["missingByRegion"][k] for k in ("baseline", "candidate"))
    changed = []
    for region in sorted(left.keys() | right.keys()):
        for field in OPTIONAL + ("surfaces",):
            a, b = left.get(region, {}).get(field, 0), right.get(region, {}).get(field, 0)
            if a != b:
                changed.append(f"- {region}, {field}: {a} → {b} missing.")
    lines.extend(changed or ["No change in missing counts. Exact counts are in the JSON report."])
    lines.extend(["", "## Changed records", ""])
    for row in r["changes"]:
        lines.extend([f"### {row['id']} · {row['ident']}", ""])
        for k, d in row["changes"].items():
            if k == "runways":
                for rid, fields in d.items():
                    for field, delta in fields.items():
                        lines.append(f"- Runway {rid}, {field}: {value(delta['before'])} → {value(delta['after'])}")
            else:
                lines.append(f"- {k}: {value(d['before'])} → {value(d['after'])}")
        lines.append("")
    if not r["changes"]:
        lines.append("No changes to comparable airport fields.")
    return "\n".join(lines) + "\n"


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("baseline",type=Path)
    p.add_argument("candidate",type=Path)
    p.add_argument("--reports",type=Path,required=True,help="Directory for comparison.json and comparison.md")
    args=p.parse_args()
    outputs=[args.reports/name for name in ("comparison.json","comparison.md")]
    sources=[args.baseline,args.candidate]
    check(not {p.resolve() for p in outputs}&{p.resolve() for p in sources}, "Report would overwrite input")
    blobs=[p.read_bytes() for p in sources]
    r=compare(*(json.loads(blob) for blob in blobs))
    r["snapshotSha256"]=[hashlib.sha256(blob).hexdigest() for blob in blobs]
    args.reports.mkdir(parents=True,exist_ok=True)
    outputs[0].write_text(json.dumps(r,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    outputs[1].write_text(markdown(r),encoding="utf-8")
    print(r["decision"],r["materialWarnings"])


if __name__=="__main__":
    main()
