import json
from collections import defaultdict
from dvh import get, call, BASE
F = "ghdai_hubpersonid,ghdai_name,ghdai_hubid,ghdai_entraobjectid,ghdai_entramatch,ghdai_entramatchnote,ghdai_aliases,ghdai_funfacts,ghdai_notes,ghdai_talkingpoints,ghdai_email,ghdai_title,ghdai_organisation,ghdai_lastinteraction,ghdai_isme"
def all_(url):
    out = []
    while url:
        r = get(url); out += r["value"]; url = r.get("@odata.nextLink")
    return out
people = all_(f"ghdai_hubpersons?$select={F}")
byid = {p["ghdai_hubpersonid"]: p for p in people}
att = all_("ghdai_hubperson_hubrecordingset?$select=ghdai_hubpersonid,ghdai_hubrecordingid")
nrec = defaultdict(set)
for a in att: nrec[a["ghdai_hubpersonid"]].add(a["ghdai_hubrecordingid"])
groups = defaultdict(list)
for p in people:
    if p.get("ghdai_entraobjectid"): groups[p["ghdai_entraobjectid"]].append(p)
groups = [g for g in groups.values() if len(g) > 1]
# Optional explicit merges: HUB_MERGE="Survivor name=Alias one|Alias two;..." for rows that share no Entra profile.
named = {p["ghdai_name"]: p for p in people}
for spec in [s for s in __import__("os").environ.get("HUB_MERGE", "").split(";") if "=" in s]:
    keep_name, rest = spec.split("=", 1)
    extra = [named[n] for n in rest.split("|") if n in named]
    if keep_name in named and extra:
        g = next((g for g in groups if named[keep_name] in g), None)
        if g: g.extend(extra)
        else: groups.append([named[keep_name], *extra])
RANK = {223790001: 0, 223790000: 1, 223790006: 2}
log = []
for g in groups:
    g.sort(key=lambda p: (RANK.get(p.get("ghdai_entramatch"), 3), -len(nrec[p["ghdai_hubpersonid"]]), -len(p["ghdai_name"])))
    keep, drop = g[0], g[1:]
    kid = keep["ghdai_hubpersonid"]
    aliases = {a.strip() for a in (keep.get("ghdai_aliases") or "").split(";") if a.strip()}
    body = {}
    for f in ("ghdai_funfacts", "ghdai_notes", "ghdai_talkingpoints"):
        parts = [keep.get(f)] + [d.get(f) for d in drop]
        merged = "\n".join(dict.fromkeys(x.strip() for x in parts if x and x.strip()))
        if merged != (keep.get(f) or ""): body[f] = merged[:10000 if f == "ghdai_notes" else 4000]
    for f in ("ghdai_email", "ghdai_title", "ghdai_organisation"):
        if not keep.get(f):
            v = next((d.get(f) for d in drop if d.get(f)), None)
            if v: body[f] = v
    dates = [x for x in [keep.get("ghdai_lastinteraction")] + [d.get("ghdai_lastinteraction") for d in drop] if x]
    if dates and max(dates) != keep.get("ghdai_lastinteraction"): body["ghdai_lastinteraction"] = max(dates)
    for d in drop:
        did = d["ghdai_hubpersonid"]
        aliases.add(d["ghdai_name"]); aliases |= {a.strip() for a in (d.get("ghdai_aliases") or "").split(";") if a.strip()}
        for r in nrec[did] - nrec[kid]:
            call("POST", f"ghdai_hubpersons({kid})/ghdai_hubperson_hubrecording/$ref", {"@odata.id": f"{BASE}ghdai_hubrecordings({r})"})
            nrec[kid].add(r)
        for es, nav, col in [("ghdai_hubtasks", "ghdai_ownerperson", "_ghdai_ownerperson_value"), ("ghdai_hubcommitments", "ghdai_person", "_ghdai_person_value"),
                             ("ghdai_hubtaskupdates", "ghdai_author", "_ghdai_author_value"), ("ghdai_hubprojectmembers", "ghdai_person", "_ghdai_person_value")]:
            key = es[:-1] + "id"
            for row in all_(f"{es}?$select={key}&$filter={col} eq {did}"):
                call("PATCH", f"{es}({row[key]})", {f"{nav}@odata.bind": f"/ghdai_hubpersons({kid})"})
        call("DELETE", f"ghdai_hubpersons({did})")
    aliases.discard(keep["ghdai_name"])
    body["ghdai_aliases"] = "; ".join(sorted(aliases))[:500] or None
    if any(d.get("ghdai_entramatch") == 223790000 for d in drop) and keep.get("ghdai_entramatch") == 223790006:
        body["ghdai_entramatch"] = 223790000
    note = (keep.get("ghdai_entramatchnote") or "")
    body["ghdai_entramatchnote"] = (note + (" " if note else "") + "Merged duplicate rows: " + ", ".join(d["ghdai_name"] for d in drop) + ".")[:1000]
    call("PATCH", f"ghdai_hubpersons({kid})", body)
    log.append(f"{keep['ghdai_name']} <- {', '.join(d['ghdai_name'] for d in drop)}")
json.dump(log, open("merge_log.json", "w"), indent=1)
print("\n".join(log))
