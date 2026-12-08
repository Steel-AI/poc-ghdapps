import sys, time
from dvh import get, call
SOL = "GHDEnablementHub"; P = "ghdai_"; OPT = 223790000

def L(t): return {"LocalizedLabels":[{"@odata.type":"Microsoft.Dynamics.CRM.LocalizedLabel","Label":t,"LanguageCode":1033}]}
def req(r=False): return {"Value": "ApplicationRequired" if r else "None", "CanBeChanged": True, "ManagedPropertyLogicalName": "canmodifyrequirementlevelsettings"}

def s(name, label, maxlen=100, desc=""):
    return {"@odata.type":"Microsoft.Dynamics.CRM.StringAttributeMetadata","SchemaName":P+name,"DisplayName":L(label),"Description":L(desc),"RequiredLevel":req(),"MaxLength":maxlen,"FormatName":{"Value":"Text"}}
def m(name, label, maxlen=4000, desc=""):
    return {"@odata.type":"Microsoft.Dynamics.CRM.MemoAttributeMetadata","SchemaName":P+name,"DisplayName":L(label),"Description":L(desc),"RequiredLevel":req(),"MaxLength":maxlen,"Format":"TextArea"}
def i(name, label):
    return {"@odata.type":"Microsoft.Dynamics.CRM.IntegerAttributeMetadata","SchemaName":P+name,"DisplayName":L(label),"Description":L(""),"RequiredLevel":req(),"MinValue":0,"MaxValue":100000,"Format":"None"}
def d(name, label, dateonly):
    a = {"@odata.type":"Microsoft.Dynamics.CRM.DateTimeAttributeMetadata","SchemaName":P+name,"DisplayName":L(label),"Description":L(""),"RequiredLevel":req(),"Format":"DateOnly" if dateonly else "DateAndTime"}
    a["DateTimeBehavior"] = {"Value": "DateOnly" if dateonly else "UserLocal"}
    return a
def opts(values):
    return [{"Value":OPT+k,"Label":L(v)} for k,v in enumerate(values)]
def c(name, label, values=None, glob=None):
    a = {"@odata.type":"Microsoft.Dynamics.CRM.PicklistAttributeMetadata","SchemaName":P+name,"DisplayName":L(label),"Description":L(""),"RequiredLevel":req()}
    if glob: a["GlobalOptionSet@odata.bind"] = "/GlobalOptionSetDefinitions(" + get(f"GlobalOptionSetDefinitions(Name='{glob}')")["MetadataId"] + ")"
    else: a["OptionSet"] = {"@odata.type":"Microsoft.Dynamics.CRM.OptionSetMetadata","IsGlobal":False,"OptionSetType":"Picklist","Options":opts(values)}
    return a

# global choices
GLOBALS = {P+"hubassignedby": ("Hub assigned by", ["Backfill","Manual","Run"]),
           P+"hubconfidence": ("Hub match confidence", ["High","Medium","Low"])}
for n,(lbl,vals) in GLOBALS.items():
    try:
        get(f"GlobalOptionSetDefinitions(Name='{n}')"); print("global exists", n)
    except RuntimeError:
        call("POST","GlobalOptionSetDefinitions",{"@odata.type":"Microsoft.Dynamics.CRM.OptionSetMetadata","Name":n,"DisplayName":L(lbl),"Description":L(""),"IsGlobal":True,"OptionSetType":"Picklist","Options":opts(vals)}, solution=SOL); print("global created", n)

HUBID = lambda: s("hubid","Hub ID",100,"ID from the original hub. Alternate key.")
TABLES = [
 ("hubproject","Hub project","Hub projects","Projects from the enablement hub.", s("name","Name",200), [
    HUBID(), m("description","Description",4000),
    c("kind","Kind",["Admin","Build","Enablement","Engagement","Governance","Learning","Personal","Programme"]),
    c("status","Status",["Active","Suggested","Archived"]),
    c("origin","Origin",["Backfill","Manual"]),
    s("keywords","Keywords",1000), d("lastactivity","Last activity",True),
    d("hubcreated","Hub created",False), d("hubupdated","Hub updated",False),
    m("note","Note",4000), m("relatedjson","Related (JSON)",4000)]),
 ("hubrecording","Hub recording","Hub recordings","Meeting and note recordings processed by the hub.", s("title","Title",300), [
    HUBID(), d("date","Date",True), i("durationmin","Duration (min)"),
    c("kind","Kind",["Consultation","Introduction","One-to-one","Reasoning note","Team meeting","Vendor meeting","Working session"]),
    s("participants","Participants",1000), m("summary","Summary",10000),
    i("taskscount","Tasks count"), i("questionscount","Questions count"), i("insightscount","Insights count"), i("closedcount","Closed count"),
    d("processedat","Processed at",False)]),
 ("hubprojectupdate","Hub project update","Hub project updates","Dated updates on a hub project.", s("text","Text",850), [
    HUBID(), d("date","Date",True), d("loggedat","Logged at",False)]),
 ("hubtask","Hub task","Hub tasks","Tasks extracted from recordings.", s("text","Text",850), [
    HUBID(), s("owner","Owner",100), d("due","Due",True),
    c("priority","Priority",["High","Normal"]), c("status","Status",["Open","Done"]),
    m("evidence","Evidence",2000), c("projectby","Project assigned by",glob=P+"hubassignedby"), c("projectconfidence","Project confidence",glob=P+"hubconfidence"),
    d("sourcedate","Source date",True), d("hubcreated","Hub created",False), d("hubupdated","Hub updated",False),
    d("closedat","Closed at",False), c("closedbykind","Closed by",["Manual","Transcript"]), m("closedbyevidence","Closing evidence",2000),
    m("relatedjson","Related (JSON)",4000)]),
 ("hubquestion","Hub question","Hub questions","Open questions extracted from recordings.", s("text","Text",850), [
    HUBID(), m("why","Why it matters",2000), c("status","Status",["Open","Answered"]), m("answer","Answer",4000),
    c("projectby","Project assigned by",glob=P+"hubassignedby"), c("projectconfidence","Project confidence",glob=P+"hubconfidence"),
    d("sourcedate","Source date",True), d("hubcreated","Hub created",False)]),
 ("hubinsight","Hub insight","Hub insights","Insights extracted from recordings.", s("text","Text",850), [
    HUBID(), m("context","Context",2000), s("themes","Themes",500),
    c("projectby","Project assigned by",glob=P+"hubassignedby"), c("projectconfidence","Project confidence",glob=P+"hubconfidence"),
    d("sourcedate","Source date",True), d("hubcreated","Hub created",False), m("relatedjson","Related (JSON)",4000)]),
]

def exists(logical):
    try: get(f"EntityDefinitions(LogicalName='{logical}')?$select=LogicalName"); return True
    except RuntimeError: return False
def attr_exists(ent, logical):
    try: get(f"EntityDefinitions(LogicalName='{ent}')/Attributes(LogicalName='{logical}')?$select=LogicalName"); return True
    except RuntimeError: return False

if __name__ == "__main__":
  for (n,disp,plural,desc,prim,cols) in TABLES:
    ent = P+n
    if not exists(ent):
        prim["RequiredLevel"] = req(True); prim["IsPrimaryName"] = True
        body = {"@odata.type":"Microsoft.Dynamics.CRM.EntityMetadata","SchemaName":ent,"DisplayName":L(disp),"DisplayCollectionName":L(plural),"Description":L(desc),
                "OwnershipType":"UserOwned","HasActivities":False,"HasNotes":False,"IsActivity":False,"Attributes":[prim]}
        call("POST","EntityDefinitions",body,solution=SOL); print("table", ent)
    for a in cols:
        ln = a["SchemaName"].lower()
        if attr_exists(ent, ln): continue
        call("POST",f"EntityDefinitions(LogicalName='{ent}')/Attributes",a,solution=SOL); print("  col", ln)
print("done")


