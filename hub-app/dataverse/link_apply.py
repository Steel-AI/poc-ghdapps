import json
from concurrent.futures import ThreadPoolExecutor
from dvh import call
S = json.load(open("state.json")); pe = {p["ghdai_hubpersonid"]: p for p in S["pe"]}
plan = json.load(open("plan.json"))
CODE = {"exact": 223790000, "external_linked": 223790000, "guess": 223790006, "external": 223790004, "nomatch": 223790003}
errs = []
def apply(item):
    pid, v = item; p = pe[pid]
    assert p.get("ghdai_entramatch") != 223790001
    note = v["note"]
    if v["status"] == "guess" and v["alts"]: note += " Other candidates: " + "; ".join(v["alts"]) + "."
    if v["status"] == "nomatch" and v["alts"]: note += " Closest accounts: " + "; ".join(v["alts"]) + "."
    if v["status"] == "external_linked": note = "Guest account. " + note
    body = {"ghdai_entramatch": CODE[v["status"]], "ghdai_entramatchnote": note[:1000]}
    if v["id"]:
        body.update({"ghdai_entraobjectid": v["id"], "ghdai_upn": v["upn"]})
        if not p.get("ghdai_email") and v.get("mail"): body["ghdai_email"] = v["mail"]
        if not p.get("ghdai_title") and v.get("title"): body["ghdai_title"] = v["title"][:200]
    try: call("PATCH", f"ghdai_hubpersons({pid})", body)
    except Exception as e: errs.append((v["name"], str(e)[:200]))
with ThreadPoolExecutor(8) as ex: list(ex.map(apply, plan.items()))
print("applied", len(plan), "errors", errs)
