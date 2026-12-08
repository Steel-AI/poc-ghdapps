import csv, sys, os
from concurrent.futures import ThreadPoolExecutor
from dvh import call, get, token, BASE
CSV = os.environ["HUB_CSV_DIR"]  # the csv folder from the hub export
O = 223790000
CH = {
 "pkind": ["admin","build","enablement","engagement","governance","learning","personal","programme"],
 "pstatus": ["active","suggested","archived"], "origin": ["backfill","manual"],
 "rkind": ["consultation","introduction","one-to-one","reasoning note","team meeting","vendor meeting","working session"],
 "prio": ["high","normal"], "tstatus": ["open","done"], "qstatus": ["open","answered"],
 "by": ["backfill","manual","run"], "conf": ["high","medium","low"], "closedby": ["manual","transcript"],
}
def ch(kind, v):
    v = (v or "").strip().lower()
    return None if not v else O + CH[kind].index(v)
def rows(name): 
    with open(os.path.join(CSV, name), encoding="utf-8-sig", newline="") as f: return list(csv.DictReader(f))

# spec: csv, entity set, field list [(csvcol, attr, type)], lookups [(csvcol, nav, targetset)]
T = lambda c,a: (c,a,"s"); I = lambda c,a: (c,a,"i"); C = lambda c,a,k: (c,a,k)
SPECS = [
 ("projects.csv","ghdai_hubprojects",[T("name","ghdai_name"),T("description","ghdai_description"),C("kind","ghdai_kind","pkind"),C("status","ghdai_status","pstatus"),C("origin","ghdai_origin","origin"),
   T("keywords","ghdai_keywords"),T("last_activity","ghdai_lastactivity"),T("created","ghdai_hubcreated"),T("updated","ghdai_hubupdated"),T("note","ghdai_note"),T("related_json","ghdai_relatedjson")], []),
 ("recordings.csv","ghdai_hubrecordings",[T("title","ghdai_title"),T("date","ghdai_date"),I("duration_min","ghdai_durationmin"),C("kind","ghdai_kind","rkind"),T("participants","ghdai_participants"),T("summary","ghdai_summary"),
   I("tasks_count","ghdai_taskscount"),I("questions_count","ghdai_questionscount"),I("insights_count","ghdai_insightscount"),I("closed_count","ghdai_closedcount"),T("processed_at","ghdai_processedat")], []),
 ("project_updates.csv","ghdai_hubprojectupdates",[T("text","ghdai_text"),T("date","ghdai_date"),T("logged_at","ghdai_loggedat")],
   [("project_hub_id","ghdai_project","ghdai_hubprojects"),("recording_hub_id","ghdai_recording","ghdai_hubrecordings")]),
 ("tasks.csv","ghdai_hubtasks",[T("text","ghdai_text"),T("owner","ghdai_owner"),T("due","ghdai_due"),C("priority","ghdai_priority","prio"),C("status","ghdai_status","tstatus"),T("evidence","ghdai_evidence"),
   C("project_by","ghdai_projectby","by"),C("project_confidence","ghdai_projectconfidence","conf"),T("source_date","ghdai_sourcedate"),T("created","ghdai_hubcreated"),T("updated","ghdai_hubupdated"),
   T("closed_at","ghdai_closedat"),C("closed_by_kind","ghdai_closedbykind","closedby"),T("closed_by_evidence","ghdai_closedbyevidence"),T("related_json","ghdai_relatedjson")],
   [("project_hub_id","ghdai_project","ghdai_hubprojects"),("source_recording_hub_id","ghdai_sourcerecording","ghdai_hubrecordings"),
    ("closed_by_recording_hub_id","ghdai_closedbyrecording","ghdai_hubrecordings"),("last_seen_recording_hub_id","ghdai_lastseenrecording","ghdai_hubrecordings")]),
 ("questions.csv","ghdai_hubquestions",[T("text","ghdai_text"),T("why","ghdai_why"),C("status","ghdai_status","qstatus"),T("answer","ghdai_answer"),
   C("project_by","ghdai_projectby","by"),C("project_confidence","ghdai_projectconfidence","conf"),T("source_date","ghdai_sourcedate"),T("created","ghdai_hubcreated")],
   [("project_hub_id","ghdai_project","ghdai_hubprojects"),("source_recording_hub_id","ghdai_sourcerecording","ghdai_hubrecordings")]),
 ("insights.csv","ghdai_hubinsights",[T("text","ghdai_text"),T("context","ghdai_context"),T("themes","ghdai_themes"),
   C("project_by","ghdai_projectby","by"),C("project_confidence","ghdai_projectconfidence","conf"),T("source_date","ghdai_sourcedate"),T("created","ghdai_hubcreated"),T("related_json","ghdai_relatedjson")],
   [("project_hub_id","ghdai_project","ghdai_hubprojects"),("source_recording_hub_id","ghdai_sourcerecording","ghdai_hubrecordings")]),
]
def build(r, fields, lookups):
    b = {}
    for c,a,k in fields:
        v = (r.get(c) or "").strip()
        if not v: continue
        b[a] = v if k=="s" else int(v) if k=="i" else ch(k, v)
    for c,nav,tset in lookups:
        v = (r.get(c) or "").strip()
        if v: b[f"{nav}@odata.bind"] = f"/{tset}(ghdai_hubid='{v}')"
    return b
token()
only = sys.argv[1:]
for fn, es, fields, lookups in SPECS:
    if only and fn not in only: continue
    data = rows(fn); errs = []
    def up(r):
        try: call("PATCH", f"{es}(ghdai_hubid='{r['hub_id']}')", build(r, fields, lookups))
        except Exception as e: errs.append((r["hub_id"], str(e)[:400]))
    with ThreadPoolExecutor(8) as ex: list(ex.map(up, data))
    print(fn, "rows", len(data), "errors", len(errs)); [print("  ", e) for e in errs[:5]]
# N:N recording <-> project
if not only or "nn" in only:
    pid = {p["ghdai_hubid"]: p["ghdai_hubprojectid"] for p in get("ghdai_hubprojects?$select=ghdai_hubid")["value"]}
    rid = {p["ghdai_hubid"]: p["ghdai_hubrecordingid"] for p in get("ghdai_hubrecordings?$select=ghdai_hubid")["value"]}
    existing = set()
    for x in get("ghdai_hubrecording_hubprojectset?$select=ghdai_hubrecordingid,ghdai_hubprojectid")["value"]:
        existing.add((x["ghdai_hubrecordingid"], x["ghdai_hubprojectid"]))
    pairs = []
    for r in rows("recordings.csv"):
        for p in [s.strip() for s in (r["project_hub_ids"] or "").split(";") if s.strip()]:
            if (rid[r["hub_id"]], pid[p]) not in existing: pairs.append((rid[r["hub_id"]], pid[p]))
    errs = []
    def link(pr):
        try: call("POST", f"ghdai_hubrecordings({pr[0]})/ghdai_hubrecording_hubproject/$ref", {"@odata.id": f"{BASE}ghdai_hubprojects({pr[1]})"})
        except Exception as e: errs.append(str(e)[:300])
    with ThreadPoolExecutor(8) as ex: list(ex.map(link, pairs))
    print("nn links added", len(pairs), "errors", len(errs)); [print("  ", e) for e in errs[:5]]

