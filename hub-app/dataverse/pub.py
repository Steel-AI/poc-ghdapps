from dvh import get, call
import time
ents = ["hubproject","hubrecording","hubprojectupdate","hubtask","hubquestion","hubinsight"]
xml = "<importexportxml><entities>" + "".join(f"<entity>ghdai_{e}</entity>" for e in ents) + "</entities><optionsets><optionset>ghdai_hubassignedby</optionset><optionset>ghdai_hubconfidence</optionset></optionsets></importexportxml>"
call("POST","PublishXml",{"ParameterXml":xml}); print("published")
for _ in range(30):
    st = {e: get(f"EntityDefinitions(LogicalName='ghdai_{e}')/Keys?$select=EntityKeyIndexStatus")["value"][0]["EntityKeyIndexStatus"] for e in ents}
    print(st)
    if all(v=="Active" for v in st.values()): break
    time.sleep(20)
sid = get("solutions?$select=solutionid&$filter=uniquename eq 'GHDEnablementHub'")["value"][0]["solutionid"]
comps = get(f"solutioncomponents?$select=componenttype&$filter=_solutionid_value eq {sid}")["value"]
from collections import Counter; print(Counter(c["componenttype"] for c in comps))
for e in ents:
    print(e, get(f"EntityDefinitions(LogicalName='ghdai_{e}')?$select=EntitySetName")["EntitySetName"])
