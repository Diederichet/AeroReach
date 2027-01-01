"""Build an isolated US measurement input; never promote this output."""
import hashlib
import csv
import json
import shutil
import tempfile
from pathlib import Path

from pipeline.build import ROOT, SOURCES, transform


def main():
    raw = ROOT / "data/raw"
    lock = json.loads((ROOT / "pipeline/snapshot.lock.json").read_text())
    for name in SOURCES:
        if hashlib.sha256((raw / name).read_bytes()).hexdigest() != lock["sha256"][name]:
            raise ValueError("Benchmark requires pinned " + name)
    with tempfile.TemporaryDirectory(dir=raw) as tmp:
        folder = Path(tmp)
        for name in SOURCES:
            shutil.copyfile(raw / name, folder / name)
        runway = folder / "runways.csv"
        with (raw/"airports.csv").open(encoding="utf-8",newline="") as stream:
            us={r["id"] for r in csv.DictReader(stream) if r["iso_country"]=="US"}
        exceptions=[]
        with (raw/"runways.csv").open(encoding="utf-8",newline="") as source, runway.open("w",encoding="utf-8",newline="") as target:
            reader=csv.DictReader(source)
            writer=csv.DictWriter(target,fieldnames=reader.fieldnames)
            writer.writeheader()
            for row in reader:
                if row["airport_ref"] in us:
                    for k in ("length_ft","width_ft"):
                        if row[k] and float(row[k])<0:
                            exceptions.append({"runwayId":row["id"],"field":k,"reported":row[k],"benchmarkValue":None})
                            row[k]=""
                writer.writerow(row)
        config=json.loads((ROOT/"pipeline/us.json").read_text())
        data = transform(folder, config["regions"], lock["retrieved"], config["country"])
        data["meta"]["benchmarkOnly"] = True
        data["meta"]["exceptions"] = exceptions
        data["meta"]["originalHashes"] = lock["sha256"]
        (raw/"us.json").write_text(json.dumps(data,separators=(",",":"),ensure_ascii=False),encoding="utf-8")
        print(data["meta"]["count"], "US records")


if __name__=="__main__":
    main()
