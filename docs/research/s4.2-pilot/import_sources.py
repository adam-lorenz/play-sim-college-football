"""Rebuild vocabulary.csv from the five public extracts pinned in SOURCES.md."""

import csv
import hashlib
import io
import sys
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

root = Path(sys.argv[1])
here = Path(__file__).resolve().parent
checksums = {
    "full-states.zip": "6e2bc6809c87d7d31b68174faa1ed52e91f66f372d19075117b76ae12baca767",
    "territories.txt": "ac491b2b236f11cad369dbeda2d40f84e6d7e857fbc3d2b26a371f2785520b9e",
    "surnames.csv": "6b4933178060b4e5ac8dd9a611ec15472d35eab98fe9027474bc5ccc5b7a8708",
    "nsw.csv": "1335e7311868520ea172a1de107a1a1d5d655909c77afa531c1d92fbee1e37c2",
    "canada.zip": "c2c4a0b9c40c1116bf4229b97ae0680af4ffdd3721834533c31d4145ed56f420",
}
for filename, expected in checksums.items():
    if hashlib.sha256((root / filename).read_bytes()).hexdigest() != expected:
        raise ValueError(f"Input hash differs: {filename}")

pools = defaultdict(Counter)
years = {str(year) for year in range(2005, 2010)}


def load_ssa(rows, expected):
    for region, sex, year, name, count in csv.reader(rows):
        assert region == expected
        if year in years and sex == "M":
            pools[region][name] += int(count)


with zipfile.ZipFile(root / "full-states.zip") as archive:
    for state in ("HI", "NV", "CA", "TX", "MO", "IL", "IA", "LA", "KY"):
        with archive.open(f"namesbystate_{state}.TXT") as source:
            load_ssa(io.TextIOWrapper(source, encoding="utf-8"), state)
with (root / "territories.txt").open(encoding="utf-8") as source:
    load_ssa(source, "TR")

with zipfile.ZipFile(root / "canada.zip") as archive:
    with archive.open("17100147.csv") as source:
        for row in csv.DictReader(io.TextIOWrapper(source, encoding="utf-8-sig")):
            if (row["REF_DATE"] in years and row["Sex at birth"] == "Male"
                    and row["Indicator"] == "Frequency" and row["GEO"] == "Canada"
                    and row["VALUE"].isdigit() and int(row["VALUE"]) > 0):
                name = row["First name at birth"]
                if name == name.upper() and all(c.isalpha() or c in " -'â€™" for c in name):
                    pools["CAN"][name.title()] += int(row["VALUE"])

with (root / "nsw.csv").open(encoding="utf-8-sig") as source:
    for row in csv.DictReader(source):
        if row["Year"] in years and row["Gender"] == "Male":
            pools["NSW"][row["Name"].title()] += int(row["Number"])

with (root / "surnames.csv").open(encoding="utf-8-sig") as source:
    for row in csv.DictReader(source):
        if row["rank"].isdigit() and 1 <= int(row["rank"]) <= 4096:
            display = {"MCKAY": "McKay", "MCCARTHY": "McCarthy"}.get(row["name"].upper(), row["name"].title())
            pools["FAMILY"][display] += int(row["count"])

with (here / "vocabulary.csv").open("w", newline="", encoding="utf-8") as output:
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(("pool", "name", "count"))
    for pool, counts in sorted(pools.items()):
        order = (lambda entry: entry[0].title()) if pool == "FAMILY" else None
        for name, count in sorted(counts.items(), key=order):
            if name.casefold() in {"baby", "babyboy", "babygirl", "boy", "infant", "unknown", "unnamed", "noname"}:
                continue
            assert "," not in name and '"' not in name and count > 0
            writer.writerow((pool, name, count))
