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


def b(name, label):
    return {"@odata.type":"Microsoft.Dynamics.CRM.BooleanAttributeMetadata","SchemaName":P+name,"DisplayName":L(label),"Description":L(""),"RequiredLevel":req(),
            "OptionSet":{"TrueOption":{"Value":1,"Label":L("Yes")},"FalseOption":{"Value":0,"Label":L("No")}},"DefaultValue":False}
def email(name, label):
    a = s(name, label, 200); a["FormatName"] = {"Value":"Email"}; return a

def exists(logical):
    try: get(f"EntityDefinitions(LogicalName='{logical}')?$select=LogicalName"); return True
    except RuntimeError: return False
def attr_exists(ent, logical):
    try: get(f"EntityDefinitions(LogicalName='{ent}')/Attributes(LogicalName='{logical}')?$select=LogicalName"); return True
    except RuntimeError: return False

if __name__ == "__main__":
  HUBID = lambda: s("hubid","Hub ID",100,"Stable ID for upserts. Alternate key.")
TABLES = [
 ("hubperson","Hub person","Hub people","People I interact with.", s("name","Name",200), [
    HUBID(), email("email","Email"), s("title","Role or title",200), s("organisation","Organisation",200),
    m("funfacts","Fun facts",4000,"Small-talk material, one per line."), m("notes","Notes",10000),
    m("talkingpoints","Talking points",4000,"Things to raise next time, one per line."),
    s("aliases","Aliases",500,"Other names used in recordings and task owners, separated by semicolons."),
    d("lastinteraction","Last interaction",True), b("isme","Is me")]),
 ("hubtaskupdate","Hub task update","Hub task updates","Comments and progress updates on hub tasks.", s("text","Text",850), [
    HUBID(), d("occurredon","Occurred on",False),
    c("kind","Kind",["Comment","Progress","Closed evidence"]),
    c("source","Source",["App","Transcript automation","Agent"])]),
 ("hubcommitment","Hub commitment","Hub commitments","Promises made to or by people.", s("text","Commitment",850), [
    HUBID(), d("due","Due",True), c("status","Status",["Open","Done","Dropped"]),
    c("direction","Direction",["I owe them","They owe me"]),
    d("madeon","Made on",True), d("closedat","Closed at",False), m("evidence","Evidence",2000),
    c("source","Source",["App","Transcript automation","Agent"])]),
 ("hubprojectmember","Hub project member","Hub project members","A person's role on a hub project.", s("name","Name",300), [
    HUBID(), s("role","Role on project",200), m("notes","Notes",2000)]),
]
for (n,disp,plural,desc,prim,cols) in TABLES:
    ent = P+n
    if not exists(ent):
        prim["RequiredLevel"] = req(True); prim["IsPrimaryName"] = True
        call("POST","EntityDefinitions",{"@odata.type":"Microsoft.Dynamics.CRM.EntityMetadata","SchemaName":ent,"DisplayName":L(disp),"DisplayCollectionName":L(plural),"Description":L(desc),
                "OwnershipType":"UserOwned","HasActivities":False,"HasNotes":False,"IsActivity":False,"Attributes":[prim]},solution=SOL); print("table", ent)
    for a in cols:
        ln = a["SchemaName"].lower()
        if attr_exists(ent, ln): continue
        call("POST",f"EntityDefinitions(LogicalName='{ent}')/Attributes",a,solution=SOL); print("  col", ln)

# project: out of scope, and make description roomier
ent = P+"hubproject"
if not attr_exists(ent, P+"outofscope"):
    call("POST",f"EntityDefinitions(LogicalName='{ent}')/Attributes",m("outofscope","Out of scope",10000),solution=SOL); print("  col ghdai_outofscope")
desc = get(f"EntityDefinitions(LogicalName='{ent}')/Attributes(LogicalName='ghdai_description')/Microsoft.Dynamics.CRM.MemoAttributeMetadata")
if desc["MaxLength"] < 20000:
    desc["MaxLength"] = 20000; desc["@odata.type"] = "Microsoft.Dynamics.CRM.MemoAttributeMetadata"; desc.pop("@odata.context", None)
    call("PUT",f"EntityDefinitions(LogicalName='{ent}')/Attributes(LogicalName='ghdai_description')",desc,solution=SOL,extra={"MSCRM.MergeLabels":"true"}); print("  description -> 20000")
print("done")


