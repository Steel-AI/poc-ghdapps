import json, msal, requests
from concurrent.futures import ThreadPoolExecutor
from dvh import get, call
app = msal.PublicClientApplication("04b07795-8ddb-461a-bbee-02f9e1bf7b46", authority="https://login.microsoftonline.com/" + __import__("os").environ["TENANT_ID"], enable_broker_on_windows=True)
tok = app.acquire_token_interactive(["https://graph.microsoft.com/.default"], parent_window_handle=app.CONSOLE_WINDOW_HANDLE, login_hint=__import__("os").environ.get("DATAVERSE_UPN"))["access_token"]
H = {"Authorization": "Bearer " + tok, "ConsistencyLevel": "eventual"}
SEL = "id,displayName,mail,userPrincipalName,jobTitle,accountEnabled,userType"
q = lambda s: s.replace("'", "''")
def g(u):
    r = requests.get("https://graph.microsoft.com/v1.0/" + u, headers=H); r.raise_for_status(); return r.json()["value"]
rows, url = [], "ghdai_hubpersons?$select=ghdai_hubpersonid,ghdai_name,ghdai_email,ghdai_title,ghdai_entramatch&$filter=ghdai_entraobjectid eq null"
while url:
    r = get(url); rows += r["value"]; url = r.get("@odata.nextLink")
n = {"email": 0, "name": 0}
def one(p):
    if p.get("ghdai_entramatch") == 223790001: return
    e, name = (p.get("ghdai_email") or "").strip(), p["ghdai_name"].strip()
    hits, how = [], ""
    if e:
        hits = g(f"users?$filter=mail eq '{q(e)}' or userPrincipalName eq '{q(e)}'&$select={SEL}&$count=true"); how = "email"
    if len(hits) != 1 and " " in name:
        hits = [u for u in g(f"users?$filter=displayName eq '{q(name)}'&$select={SEL}&$count=true") if u.get("accountEnabled") is not False]; how = "name"
    if len(hits) != 1: return
    u = hits[0]
    body = {"ghdai_entraobjectid": u["id"], "ghdai_upn": u["userPrincipalName"], "ghdai_entramatch": 223790000,
            "ghdai_entramatchnote": ("Guest account. " if u.get("userType") == "Guest" else "") + ("Matched by email." if how == "email" else "Unique exact display-name match.")}
    if not e and u.get("mail"): body["ghdai_email"] = u["mail"]
    if not p.get("ghdai_title") and u.get("jobTitle"): body["ghdai_title"] = u["jobTitle"][:200]
    call("PATCH", f"ghdai_hubpersons({p['ghdai_hubpersonid']})", body); n[how] += 1
with ThreadPoolExecutor(6) as ex: list(ex.map(one, rows))
print("unlinked rows", len(rows), "newly linked", n)
