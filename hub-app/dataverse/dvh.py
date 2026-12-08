import json, os, time, requests, msal
URL = os.environ["DATAVERSE_URL"].rstrip("/")  # e.g. https://<org>.crm3.dynamics.com
TENANT = os.environ["TENANT_ID"]
UPN = os.environ.get("DATAVERSE_UPN")
BASE = URL + "/api/data/v9.2/"
# Power Platform CLI public client; on Windows the broker (WAM) reuses your signed-in account silently.
_app = msal.PublicClientApplication("9cee029c-6210-4654-90bb-17e6e9d36617", authority=f"https://login.microsoftonline.com/{TENANT}", enable_broker_on_windows=True)
_tok = {"t": None, "exp": 0}
def token():
    if time.time() > _tok["exp"] - 300:
        r = _app.acquire_token_interactive([URL + "//.default"], parent_window_handle=_app.CONSOLE_WINDOW_HANDLE, login_hint=UPN)
        _tok["t"] = r["access_token"]; _tok["exp"] = time.time() + int(r.get("expires_in", 3000))
    return _tok["t"]
S = requests.Session()
def hdr(solution=None, extra=None):
    h = {"Authorization": "Bearer " + token(), "Accept": "application/json", "Content-Type": "application/json; charset=utf-8", "OData-Version": "4.0", "OData-MaxVersion": "4.0"}
    if solution: h["MSCRM.SolutionUniqueName"] = solution
    if extra: h.update(extra)
    return h
def call(method, path, body=None, solution=None, extra=None, ok=(200,201,204), retries=4):
    for i in range(retries):
        r = S.request(method, path if path.startswith("http") else BASE + path, headers=hdr(solution, extra), data=None if body is None else json.dumps(body).encode("utf-8"))
        if r.status_code in (429, 503, 502) and i < retries-1:
            time.sleep(int(r.headers.get("Retry-After", 5))); continue
        break
    if r.status_code not in ok:
        raise RuntimeError(f"{method} {path} -> {r.status_code}: {r.text[:1500]}")
    return r
def get(path):
    return call("GET", path).json()

