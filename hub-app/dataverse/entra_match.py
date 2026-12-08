import msal, os, requests, json, re
from dvh import get, call
O = 223790000
M = {"linked": O, "manual": O+1, "ambiguous": O+2, "nomatch": O+3, "external": O+4, "review": O+5}
app = msal.PublicClientApplication("04b07795-8ddb-461a-bbee-02f9e1bf7b46", authority=f"https://login.microsoftonline.com/{os.environ['TENANT_ID']}", enable_broker_on_windows=True)
tok = app.acquire_token_interactive(["https://graph.microsoft.com/.default"], parent_window_handle=app.CONSOLE_WINDOW_HANDLE, login_hint=os.environ.get("DATAVERSE_UPN"))["access_token"]
H = {"Authorization": "Bearer " + tok, "ConsistencyLevel": "eventual"}
SEL = "id,displayName,mail,userPrincipalName,jobTitle,companyName,accountEnabled,userType"
def g(url):
    r = requests.get("https://graph.microsoft.com/v1.0/" + url, headers=H); r.raise_for_status(); return r.json().get("value", [])
q = lambda s: s.replace("'", "''")
EXTERNAL = {o.strip() for o in os.environ.get("HUB_EXTERNAL_ORGS", "").split(";") if o.strip()}
people = get("ghdai_hubpersons?$select=ghdai_hubpersonid,ghdai_name,ghdai_email,ghdai_title,ghdai_organisation,ghdai_entraobjectid,ghdai_entramatch,ghdai_aliases")["value"]
names = [p["ghdai_name"] for p in people]
rep = {k: [] for k in M}
def describe(u): return f"{u.get('mail') or u['userPrincipalName']} ({u.get('jobTitle') or u.get('userType') or 'no title'})"
for p in people:
    pid, name = p["ghdai_hubpersonid"], p["ghdai_name"].strip()
    if p.get("ghdai_entramatch") == M["manual"]: continue  # never overwrite a manual link
    body, status, note = {}, None, None
    hits = []
    if p.get("ghdai_email"):
        e = p["ghdai_email"]
        hits = g(f"users?$filter=mail eq '{q(e)}' or userPrincipalName eq '{q(e)}'&$select={SEL}")
    if not hits and " " in name:
        hits = [u for u in g(f"users?$filter=displayName eq '{q(name)}'&$select={SEL}&$count=true") if u.get("accountEnabled") is not False]
    external = p.get("ghdai_organisation") in EXTERNAL
    if len(hits) == 1:
        u = hits[0]
        status = "external" if (u.get("userType") == "Guest") else "linked"
        body.update({"ghdai_entraobjectid": u["id"], "ghdai_upn": u["userPrincipalName"], "ghdai_entramatchnote": None})
        if not p.get("ghdai_email") and u.get("mail"): body["ghdai_email"] = u["mail"]
        if not p.get("ghdai_title") and u.get("jobTitle"): body["ghdai_title"] = u["jobTitle"][:200]
        if status == "external": note = "Guest account in the GHD tenant."
    elif len(hits) > 1:
        status, note = "ambiguous", "Several directory accounts match: " + "; ".join(describe(u) for u in hits[:5])
    elif external:
        status, note = "external", f"External ({p['ghdai_organisation']}); no guest account found."
    elif " " not in name:
        dupes = [n for n in names if n != name and n.split()[0].lower().startswith(name.lower()[:4]) and n.lower() != name.lower()]
        status = "review"
        note = "First name only, so it can't be matched safely." + (f" Possibly the same person as: {', '.join(dupes)}." if dupes else "")
    else:
        status, note = "nomatch", "No directory account with this exact display name."
    body["ghdai_entramatch"] = M[status]
    if note is not None: body["ghdai_entramatchnote"] = note[:1000]
    call("PATCH", f"ghdai_hubpersons({pid})", body)
    rep[status].append(f"{name}" + (f": {note}" if note and status != "linked" else ""))
json.dump(rep, open("entra_review.json", "w", encoding="utf-8"), indent=1)
for k, v in rep.items(): print(k, len(v))
