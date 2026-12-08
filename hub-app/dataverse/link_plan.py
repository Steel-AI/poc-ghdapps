"""Dry run: decide an Entra link for every connected person; writes plan.json, changes nothing."""
import json, re, msal, requests, functools, difflib
from collections import Counter, defaultdict
app = msal.PublicClientApplication("04b07795-8ddb-461a-bbee-02f9e1bf7b46", authority="https://login.microsoftonline.com/" + __import__("os").environ["TENANT_ID"], enable_broker_on_windows=True)
tok = app.acquire_token_interactive(["https://graph.microsoft.com/.default"], parent_window_handle=app.CONSOLE_WINDOW_HANDLE, login_hint=__import__("os").environ.get("DATAVERSE_UPN"))["access_token"]
H = {"Authorization": "Bearer " + tok, "ConsistencyLevel": "eventual"}
SEL = "id,displayName,givenName,surname,mail,userPrincipalName,jobTitle,department,officeLocation,city,country,companyName,accountEnabled,userType,otherMails"
def g(url, all_pages=False, cap=2000):
    out, u = [], "https://graph.microsoft.com/v1.0/" + url
    while u and len(out) < cap:
        r = requests.get(u, headers=H)
        if r.status_code == 404: return []
        r.raise_for_status(); j = r.json()
        if "value" not in j: return j
        out += j["value"]; u = j.get("@odata.nextLink") if all_pages else None
    return out
q = lambda s: s.replace("'", "''")
@functools.lru_cache(None)
def user(id_): return g(f"users/{id_}?$select={SEL}")
@functools.lru_cache(None)
def mgr(id_):
    r = g(f"users/{id_}/manager?$select=id"); return r.get("id") if isinstance(r, dict) else None
@functools.lru_cache(None)
def reports(id_): return tuple(u["id"] for u in g(f"users/{id_}/directReports?$select=id&$top=100"))

S = json.load(open("state.json")); conn = set(json.load(open("connected_wide.json")))
pe = {p["ghdai_hubpersonid"]: p for p in S["pe"]}
title = {r["ghdai_hubrecordingid"]: r["ghdai_title"] for r in S["recs"]}
drop = {k for k, t in title.items() if re.search(r"drop.?in", t, re.I)}
recs_of = defaultdict(set); people_of = defaultdict(set)
for a in S["att"]:
    if a["ghdai_hubrecordingid"] in drop: continue
    recs_of[a["ghdai_hubpersonid"]].add(a["ghdai_hubrecordingid"]); people_of[a["ghdai_hubrecordingid"]].add(a["ghdai_hubpersonid"])
MANUAL, LINKED = 223790001, 223790000
# HUB_EXTERNAL_ORGS: "Org name=maildomainfragment;..." for vendors whose staff appear in meetings.
EXT_ORGS = dict(x.split("=", 1) for x in __import__("os").environ.get("HUB_EXTERNAL_ORGS", "").split(";") if "=" in x)
STOP = set("from recordings with team meeting call steel libby david catch weekly session about their they have will that this into ghd".split())
SYN = {"dmo": "data management", "is": "information services", "pmo": "project management", "uk": "united kingdom", "us": "united states", "nz": "zealand", "ph": "philippines", "au": "australia", "wa": "western australia"}
def words(s):
    s = (s or "").lower()
    for k, v in SYN.items(): s = re.sub(rf"\b{k}\b", v, s)
    return {w for w in re.findall(r"[a-z]{4,}", s) if w not in STOP}

# Seed: everyone already linked gives context.
known = {pid: p["ghdai_entraobjectid"] for pid, p in pe.items() if p.get("ghdai_entraobjectid")}
plan = {}
def decide(pid, status, u=None, note="", alts=()):
    plan[pid] = {"name": pe[pid]["ghdai_name"], "status": status, "id": u and u["id"], "upn": u and u["userPrincipalName"], "mail": u and u.get("mail"),
                 "title": u and u.get("jobTitle"), "dn": u and u["displayName"], "note": note, "alts": list(alts)}
    if u and status in ("exact", "guess"): known[pid] = u["id"]

todo = [pid for pid in conn if pe[pid].get("ghdai_entramatch") != MANUAL and not pe[pid].get("ghdai_entraobjectid")]
# Pass 1: email, then unique exact display name.
for pid in todo:
    p = pe[pid]; name = p["ghdai_name"].strip(); e = (p.get("ghdai_email") or "").strip()
    if e:
        hits = g(f"users?$filter=mail eq '{q(e)}' or userPrincipalName eq '{q(e)}' or otherMails/any(x:x eq '{q(e)}') or proxyAddresses/any(x:x eq 'smtp:{q(e)}')&$select={SEL}&$count=true")
        if len(hits) == 1:
            decide(pid, "exact" if hits[0].get("userType") != "Guest" else "external_linked", hits[0], f"Matched by email {e}."); continue
    if " " in name:
        hits = [u for u in g(f"users?$filter=displayName eq '{q(name)}'&$select={SEL}&$count=true") if u.get("accountEnabled") is not False]
        if len(hits) == 1:
            decide(pid, "exact" if hits[0].get("userType") != "Guest" else "external_linked", hits[0], "Unique exact display-name match."); continue

# Context for best guesses.
first_names = defaultdict(set)
for k in known: first_names[pe[k]["ghdai_name"].split()[0].lower()].add(k)
def context(pid):
    co = Counter()
    for r in recs_of[pid]:
        for o in people_of[r]:
            if o != pid and o in known: co[known[o]] += 1
    # People named in the notes ("Alex's team", "Sam / me") count as strong context.
    for nm in re.findall(r"\b([A-Z][a-z]{2,})\b", pe[pid].get("ghdai_notes") or ""):
        ks = first_names.get(nm.lower(), set())
        if len(ks) == 1: co[known[next(iter(ks))]] += 2
    depts, offices, hood = Counter(), Counter(), set()
    for uid, n in co.most_common(25):
        u = user(uid)
        if not isinstance(u, dict): continue
        if u.get("department"): depts[u["department"]] += n
        if u.get("officeLocation"): offices[u["officeLocation"]] += n
        m = mgr(uid)
        if m: hood.add(m)
        hood.update(reports(uid))
    return co, depts, offices, hood

def score(u, p, ctx):
    co, depts, offices, hood = ctx
    s, why = 0.0, []
    kw = words(p.get("ghdai_notes")) | words(p.get("ghdai_title")) | words(p.get("ghdai_organisation"))
    cw = words(" ".join(filter(None, [u.get("jobTitle"), u.get("department"), u.get("officeLocation"), u.get("city"), u.get("country"), u.get("companyName")])))
    ov = kw & cw
    if ov: s += 3 * len(ov); why.append("notes match " + ", ".join(sorted(ov)))
    if u.get("department") and depts.get(u["department"]): s += 2 + min(3, depts[u["department"]]); why.append(f"same department as {depts[u['department']]} co-attendee link(s) ({u['department']})")
    if u.get("officeLocation") and offices.get(u["officeLocation"]): s += 1; why.append(f"same office as co-attendees ({u['officeLocation']})")
    if u["id"] in hood: s += 5; why.append("manager or direct report of a co-attendee")
    if u["id"] in co: s += 6; why.append("already linked co-attendee")
    elif u["id"] in set(known.values()): s += 4; why.append("already linked to another person in the hub, so probably the same person")
    if u.get("userType") == "Guest": s -= 1
    return s, why

linked_names = {pe[k]["ghdai_name"].lower(): k for k in known}
for pid in todo:
    if pid in plan: continue
    p = pe[pid]; name = p["ghdai_name"].strip(); org = p.get("ghdai_organisation") or ""
    first = name.split()[0]
    ext = next((d for o, d in EXT_ORGS.items() if o.lower() in org.lower() or o.lower() in (p.get("ghdai_notes") or "").lower()), None)
    if ext:
        guests = [u for u in g(f"users?$search=\"displayName:{q(first)}\"&$filter=userType eq 'Guest'&$select={SEL}&$count=true&$top=50")
                  if ext in ((u.get("mail") or "") + u["userPrincipalName"]).lower()]
        if len(guests) == 1:
            decide(pid, "guess" if " " not in name else "external_linked", guests[0], f"Only {org} guest account named {first}."); continue
        decide(pid, "external", note=f"External ({org or ext}); no matching guest account in the tenant." + (f" Candidates: {', '.join(u['displayName'] for u in guests[:4])}" if guests else "")); continue
    if " " in name:
        cands = [u for u in g(f"users?$search=\"displayName:{q(name)}\"&$select={SEL}&$count=true&$top=25") if u.get("accountEnabled") is not False]
        if not cands:
            sur = name.split()[-1]
            pool = g(f"users?$search=\"surname:{q(sur)}\" OR \"displayName:{q(sur)}\"&$select={SEL}&$count=true&$top=100")
            pool += g(f"users?$filter=startswith(givenName,'{q(first[:3])}') and startswith(surname,'{q(sur[:3])}')&$select={SEL}&$count=true&$top=50")
            seen = set(); cands = []
            for u in pool:
                if u["id"] in seen or u.get("accountEnabled") is False: continue
                seen.add(u["id"])
                gn = (u.get("givenName") or u["displayName"].split()[0]).lower()
                fn_ok = gn.startswith(first.lower()[:3]) or first.lower().startswith(gn[:3]) or difflib.SequenceMatcher(None, first.lower(), gn).ratio() >= 0.6
                if fn_ok and difflib.SequenceMatcher(None, name.lower(), u["displayName"].lower()).ratio() >= 0.72: cands.append(u)
    else:
        cands = [u for u in g(f"users?$filter=givenName eq '{q(first)}' and accountEnabled eq true&$select={SEL}&$count=true&$top=999", all_pages=True, cap=1500)]
        cands += [u for u in g(f"users?$filter=startswith(displayName,'{q(first)} ') and accountEnabled eq true&$select={SEL}&$count=true&$top=999", cap=1000) if u["id"] not in {c["id"] for c in cands}]
    cands = [u for u in cands if u.get("userType") != "Guest" or True]
    if not cands:
        decide(pid, "nomatch", note="No directory account with a similar name."); continue
    ctx = context(pid)
    scored = sorted(((score(u, p, ctx), u) for u in cands), key=lambda x: -x[0][0])
    (best_s, best_why), best = scored[0]
    runner = scored[1][0][0] if len(scored) > 1 else -99
    alts = [f"{u['displayName']} ({u.get('jobTitle') or 'no title'}, {u.get('department') or u.get('officeLocation') or '-'})" for _, u in scored[1:4]]
    full_single = len(cands) == 1
    if full_single:
        decide(pid, "guess", best, ("Only directory account with a close spelling of the name" if " " in name else f"Only directory account with the first name {first}") + (": " + "; ".join(best_why) if best_why else "."), alts); continue
    if best_s <= 0 or best_s == runner:
        decide(pid, "nomatch", note=f"{len(cands)} directory accounts named like {name}, and nothing in the meetings separates them.", alts=[f"{u['displayName']} ({u.get('jobTitle') or 'no title'})" for _, u in scored[:4]]); continue
    decide(pid, "guess", best, f"Chosen from {len(cands)} accounts: " + "; ".join(best_why) + f" (score {best_s:g}, next {runner:g}).", alts)
json.dump(plan, open("plan.json", "w"), indent=1)
print(Counter(v["status"] for v in plan.values()), "manual/linked untouched:", len(conn) - len(todo))
