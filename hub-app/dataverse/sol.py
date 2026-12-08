from dvh import get, call
pub = get("publishers?$select=publisherid&$filter=uniquename eq 'GHDAIEnablement'")["value"][0]["publisherid"]
ex = get("solutions?$select=solutionid&$filter=uniquename eq 'GHDEnablementHub'")["value"]
if ex: print("exists", ex[0]["solutionid"])
else:
    r = call("POST", "solutions", {"uniquename":"GHDEnablementHub","friendlyname":"GHD Enablement Hub","version":"1.0.0.0","description":"Enablement hub: projects, recordings, tasks, questions and insights, plus the hub code app.","publisherid@odata.bind":f"/publishers({pub})"})
    print("created", r.headers.get("OData-EntityId"))
