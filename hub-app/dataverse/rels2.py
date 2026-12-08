from dvh import get, call
SOL="GHDEnablementHub"; P="ghdai_"
def L(t): return {"LocalizedLabels":[{"@odata.type":"Microsoft.Dynamics.CRM.LocalizedLabel","Label":t,"LanguageCode":1033}]}
def req(): return {"Value":"None","CanBeChanged":True,"ManagedPropertyLogicalName":"canmodifyrequirementlevelsettings"}
RELS = [
 ("hubtask_hubtaskupdate_task","hubtask","hubtaskupdate","task","Task"),
 ("hubrecording_hubtaskupdate_source","hubrecording","hubtaskupdate","sourcerecording","Source recording"),
 ("hubperson_hubtaskupdate_author","hubperson","hubtaskupdate","author","Author"),
 ("hubperson_hubcommitment_person","hubperson","hubcommitment","person","Person"),
 ("hubtask_hubcommitment_task","hubtask","hubcommitment","task","Task"),
 ("hubproject_hubcommitment_project","hubproject","hubcommitment","project","Project"),
 ("hubrecording_hubcommitment_source","hubrecording","hubcommitment","sourcerecording","Source recording"),
 ("hubperson_hubprojectmember_person","hubperson","hubprojectmember","person","Person"),
 ("hubproject_hubprojectmember_project","hubproject","hubprojectmember","project","Project"),
 ("hubperson_hubtask_ownerperson","hubperson","hubtask","ownerperson","Owner (person)"),
]
def rel_exists(n):
    return bool(get(f"RelationshipDefinitions?$select=SchemaName&$filter=SchemaName eq '{n}'")["value"])
for (n,ref,refing,lk,lbl) in RELS:
    n = P+n
    if rel_exists(n): continue
    cascade_delete = "Cascade" if n.endswith(("hubtaskupdate_task","hubprojectmember_person")) else "RemoveLink"
    call("POST","RelationshipDefinitions",{
      "@odata.type":"Microsoft.Dynamics.CRM.OneToManyRelationshipMetadata","SchemaName":n,
      "ReferencedEntity":P+ref,"ReferencingEntity":P+refing,
      "CascadeConfiguration":{"Assign":"NoCascade","Delete":cascade_delete,"Merge":"NoCascade","Reparent":"NoCascade","Share":"NoCascade","Unshare":"NoCascade"},
      "Lookup":{"@odata.type":"Microsoft.Dynamics.CRM.LookupAttributeMetadata","SchemaName":P+lk,"DisplayName":L(lbl),"Description":L(""),"RequiredLevel":req()}}, solution=SOL)
    print("rel", n)
nn = P+"hubperson_hubrecording"
if not rel_exists(nn):
    call("POST","RelationshipDefinitions",{"@odata.type":"Microsoft.Dynamics.CRM.ManyToManyRelationshipMetadata","SchemaName":nn,
      "Entity1LogicalName":P+"hubperson","Entity2LogicalName":P+"hubrecording","IntersectEntityName":nn,
      "Entity1AssociatedMenuConfiguration":{"Behavior":"UseLabel","Group":"Details","Label":L("Recordings attended"),"Order":10000},
      "Entity2AssociatedMenuConfiguration":{"Behavior":"UseLabel","Group":"Details","Label":L("Attendees"),"Order":10000}}, solution=SOL)
    print("nn", nn)
for t in ["hubperson","hubtaskupdate","hubcommitment","hubprojectmember"]:
    ent = P+t
    if not get(f"EntityDefinitions(LogicalName='{ent}')/Keys?$select=SchemaName")["value"]:
        call("POST",f"EntityDefinitions(LogicalName='{ent}')/Keys",{"SchemaName":P+t+"_hubid_key","DisplayName":L("Hub ID"),"KeyAttributes":[P+"hubid"]}, solution=SOL)
        print("key", ent)

