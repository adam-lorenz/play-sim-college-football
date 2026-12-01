"""Build exhibit exclusions from cached ESPN NFL and AP Top 25 roster JSON."""
import hashlib
import json
import sys
import unicodedata
from pathlib import Path

root = Path(sys.argv[1])
def read(name):
    return json.loads((root / name).read_bytes())

def key(name):
    return "".join(c for c in unicodedata.normalize("NFKD", name).lower()
                   if unicodedata.category(c)[0] not in "MPZ" and c not in "ʻʼ")

teams = {"nfl": [r["team"] for r in read("nfl-teams.json")["sports"][0]["leagues"][0]["teams"]]}
poll = next(p for p in read("fbs-ranked.json")["rankings"] if p["name"] == "AP Top 25")
teams["college-football"] = [r["team"] for r in poll["ranks"]]
assert len(teams["nfl"]) == 32 and len(teams["college-football"]) == 25
hashes = set()
manifest = []
for league, rows in teams.items():
    for team in rows:
        identifier = team["id"]
        stem = f"{league}-{identifier}.json"
        roster = read(stem)
        assert roster["season"]["year"] == 2026 and roster["team"]["id"] == identifier
        players = {p["id"]: p for group in roster["athletes"] for p in group["items"]}
        assert len(players) >= 40, stem
        for player in players.values():
            for name in (player["fullName"], player["firstName"] + " " + player["lastName"], player["displayName"]):
                hashes.add(hashlib.sha256(key(name).encode()).hexdigest())
        manifest.append([league, identifier, roster["team"]["displayName"], len(players),
                         hashlib.sha256((root / stem).read_bytes()).hexdigest()])
out = {"pollDate": poll["date"], "teams": manifest, "excludedHashes": sorted(hashes)}
Path(__file__).with_name("current-roster-screen.json").write_bytes(
    (json.dumps(out, ensure_ascii=False, indent=2) + "\n").encode())
print("Team appearances:", {k: sum(row[3] for row in manifest if row[0] == k) for k in teams})
print("Distinct normalized hashes:", len(hashes))
