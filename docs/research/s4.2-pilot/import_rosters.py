"""Extract published first-name counts from cached official 2025 team pages.

Usage: python import_rosters.py C:/path/to/cached/html
Fetch each https://HOST/sports/football/roster/2025 to HOST.html first.
"""
from collections import Counter
from pathlib import Path
import hashlib
import html
import json
import re
import sys
import unicodedata

teams = {
    "fightingillini.com": "FBS", "uhcougars.com": "FBS",
    "utrockets.com": "FBS", "hawaiiathletics.com": "FBS",
    "hubison.com": "FCS/HBCU", "gojsutigers.com": "FCS/HBCU",
    "nccueaglepride.com": "FCS/HBCU", "gsutigers.com": "FCS/HBCU",
    "famuathletics.com": "FCS/HBCU", "gorhody.com": "FCS",
    "ucdavisaggies.com": "FCS",
}
holdout = {"utrockets.com", "famuathletics.com", "ucdavisaggies.com"}
counts = {"train": Counter(), "holdout": Counter()}
blocked = set()
manifest = {}
for host, group in teams.items():
    raw = (Path(sys.argv[1]) / (host + ".html")).read_bytes()
    page = raw.decode("utf8")
    assert re.search(r"<title>\s*2025 Football Roster", page, re.I), host
    rows = re.findall(r'<span class="sidearm-roster-player-first-name">([^<]+)</span>\s*'
                      r'<span class="sidearm-roster-player-last-name">([^<]+)</span>', page)
    if not rows:
        data = json.loads(re.search(r'id="__NUXT_DATA__">(.+?)</script>', page, re.S)[1])
        players = {data[obj["rosterPlayerId"]]: obj for obj in data
                   if isinstance(obj, dict) and {"rosterPlayerId", "firstName", "lastName"} <= obj.keys()}
        rows = [(data[obj["firstName"]], data[obj["lastName"]]) for obj in players.values()]
    assert len(rows) >= 75 and len(rows) == len(set(rows)), host
    split = "holdout" if host in holdout else "train"
    for first, last in rows:
        first, last = [unicodedata.normalize("NFC", " ".join(html.unescape(s).split())) for s in (first,last)]
        assert first and last and len(first) < 50
        counts[split][first] += 1
        full = unicodedata.normalize("NFKD", (first + last)).lower()
        key = "".join(c for c in full if unicodedata.category(c)[0] not in "MPZ" and c not in "ʻʼ")
        blocked.add(hashlib.sha256(key.encode()).hexdigest())
    manifest[host] = [group, split, len(rows), hashlib.sha256(raw).hexdigest()]
out = {"teams": manifest, **{split: dict(sorted(v.items())) for split,v in counts.items()},
       "excludedHashes": sorted(blocked)}
Path(__file__).with_name("football-rosters.json").write_bytes(
    (json.dumps(out, ensure_ascii=False, indent=2) + "\n").encode())
print([(split, sum(v.values()), len(v), v.most_common(12)) for split,v in counts.items()])
