import csv, os, re, sys
from concurrent.futures import ThreadPoolExecutor
from dvh import call, get, BASE
CSV = os.environ["HUB_CSV_DIR"]
def rows(n):
    with open(os.path.join(CSV, n), encoding="utf-8-sig", newline="") as f: return list(csv.DictReader(f))
SKIP = re.compile(r"unnamed|unknown|unidentified|one other|colleague|team \(|leader \(unnamed|service management", re.I)
ORGS = [(o.strip(), o.strip()) for o in os.environ.get("HUB_EXTERNAL_ORGS", "").split(";") if o.strip()]  # semicolon-separated vendor names
def slug(s): return "pe-" + re.sub(r"[^a-z0-9]+","-", s.lower()).strip("-")
def split(raw):
    m = re.match(r"^\s*([^()]+?)\s*(?:\((.*)\))?\s*$", raw)
    return (m.group(1).strip(), (m.group(2) or "").strip()) if m else (raw.strip(), "")

people = {}   # key slug -> dict
def person(name, ctx=""):
    k = slug(name)
    p = people.setdefault(k, {"name": name, "ctx": set(), "aliases": set(), "dates": [], "recs": set()})
    if ctx and ctx.lower() != "observer": p["ctx"].add(ctx)
    return p
recs = rows("recordings.csv")
for r in recs:
    for raw0 in [x.strip() for x in (r["participants"] or "").split(";") if x.strip()]:
      n0, ctx0 = split(raw0)
      for raw in ([f"{x.strip()} ({ctx0})" if ctx0 else x.strip() for x in n0.split(",") if x.strip()] if "," in n0 else [raw0]):
        if SKIP.search(raw): continue
        n, ctx = split(raw)
        p = person(n, ctx); p["dates"].append(r["date"]); p["recs"].add(r["hub_id"])
# merge bare first names into a unique full name with that first name
full = {k: p for k, p in people.items() if " " in p["name"]}
for k, p in list(people.items()):
    if " " in p["name"] or p["ctx"]: continue
    cands = [f for f in full.values() if f["name"].split()[0].lower() == p["name"].lower()]
    if len(cands) == 1:
        c = cands[0]; c["aliases"].add(p["name"]); c["dates"] += p["dates"]; c["recs"] |= p["recs"]; del people[k]
for p in people.values():
    if " " in p["name"]: p["aliases"].add(p["name"].split()[0])
def find(owner):
    n, _ = split(owner)
    k = slug(n)
    if k in people: return k
    hits = [k2 for k2, p in people.items() if n.lower() in {a.lower() for a in p["aliases"]}]
    return hits[0] if len(hits) == 1 else None
# owners not yet known become people too
for t in rows("tasks.csv"):
    o = t["owner"].strip()
    if not o or SKIP.search(o) or o.lower() in {x.strip().lower() for x in os.environ.get("HUB_EXTERNAL_ORGS", "").split(";") if x.strip()} or find(o): continue
    n, ctx = split(o); person(n, ctx)

def org(p):
    for needle, o in ORGS:
        if any(needle.lower() in c.lower() for c in p["ctx"]): return o
    return None
token_ok = get("ghdai_hubpersons?$select=ghdai_hubid&$top=1")
errs = []
def up(item):
    k, p = item
    body = {"ghdai_name": p["name"], "ghdai_aliases": "; ".join(sorted(p["aliases"])) or None,
            "ghdai_isme": k == slug(os.environ.get("HUB_ME_NAME", ""))}  # your full name as it appears in recordings
    if p["dates"]: body["ghdai_lastinteraction"] = max(p["dates"])
    if p["ctx"]: body["ghdai_notes"] = "From recordings: " + "; ".join(sorted(p["ctx"]))
    o = org(p)
    if o: body["ghdai_organisation"] = o
    try: call("PATCH", f"ghdai_hubpersons(ghdai_hubid='{k}')", body)
    except Exception as e: errs.append((k, str(e)[:300]))
with ThreadPoolExecutor(8) as ex: list(ex.map(up, people.items()))
print("people", len(people), "errors", errs[:3])

pid = {x["ghdai_hubid"]: x["ghdai_hubpersonid"] for x in get("ghdai_hubpersons?$select=ghdai_hubid")["value"]}
rid = {x["ghdai_hubid"]: x["ghdai_hubrecordingid"] for x in get("ghdai_hubrecordings?$select=ghdai_hubid")["value"]}
have = {(x["ghdai_hubpersonid"], x["ghdai_hubrecordingid"]) for x in get("ghdai_hubperson_hubrecordingset?$select=ghdai_hubpersonid,ghdai_hubrecordingid")["value"]}
pairs = [(pid[k], rid[h]) for k, p in people.items() for h in p["recs"] if (pid[k], rid[h]) not in have]
def link(pr):
    try: call("POST", f"ghdai_hubpersons({pr[0]})/ghdai_hubperson_hubrecording/$ref", {"@odata.id": f"{BASE}ghdai_hubrecordings({pr[1]})"})
    except Exception as e: errs.append(str(e)[:200])
with ThreadPoolExecutor(8) as ex: list(ex.map(link, pairs))
print("attendance links", len(pairs), "errors", len(errs))

tasks = rows("tasks.csv"); linked = 0
def own(t):
    global linked
    k = find(t["owner"].strip())
    if not k: return
    call("PATCH", f"ghdai_hubtasks(ghdai_hubid='{t['hub_id']}')", {"ghdai_ownerperson@odata.bind": f"/ghdai_hubpersons({pid[k]})"}); linked += 1
with ThreadPoolExecutor(8) as ex: list(ex.map(own, tasks))
print("task owners linked", linked, "of", len(tasks))

n = 0
for t in tasks:
    ev = (t["closed_by_evidence"] or "").strip()
    if not ev: continue
    body = {"ghdai_text": ev[:850], "ghdai_kind": 223790002, "ghdai_source": 223790001,
            "ghdai_occurredon": t["closed_at"] or None, "ghdai_task@odata.bind": f"/ghdai_hubtasks(ghdai_hubid='{t['hub_id']}')"}
    if t["closed_by_recording_hub_id"]: body["ghdai_sourcerecording@odata.bind"] = f"/ghdai_hubrecordings(ghdai_hubid='{t['closed_by_recording_hub_id']}')"
    call("PATCH", f"ghdai_hubtaskupdates(ghdai_hubid='tu-{t['hub_id']}-closed')", body); n += 1
print("closed-evidence updates", n)

