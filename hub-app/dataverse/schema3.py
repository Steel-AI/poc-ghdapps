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
  ent = P + "hubperson"
cols = [
  s("entraobjectid", "Entra object ID", 100, "Microsoft Entra ID object ID. The reliable link to the directory profile and photo."),
  s("upn", "User principal name", 200, "Entra user principal name (sign-in name)."),
  c("entramatch", "Entra match", ["Linked", "Linked manually", "Ambiguous", "No match", "External", "Needs review"]),
  s("entramatchnote", "Entra match note", 1000, "Why a person is not linked, and candidate accounts to review."),
]
for a in cols:
    ln = a["SchemaName"].lower()
    if not attr_exists(ent, ln):
        call("POST", f"EntityDefinitions(LogicalName='{ent}')/Attributes", a, solution=SOL); print("col", ln)
call("POST", "PublishXml", {"ParameterXml": f"<importexportxml><entities><entity>{ent}</entity></entities></importexportxml>"}); print("published")
