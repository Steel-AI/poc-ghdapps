from dvh import get, call
SOL="GHDEnablementHub"; P="ghdai_"
def L(t): return {"LocalizedLabels":[{"@odata.type":"Microsoft.Dynamics.CRM.LocalizedLabel","Label":t,"LanguageCode":1033}]}
def req(): return {"Value":"None","CanBeChanged":True,"ManagedPropertyLogicalName":"canmodifyrequirementlevelsettings"}
RELS = [  # (schema name, referenced, referencing, lookup schema, lookup label)
 ("hubproject_hubprojectupdate_project","hubproject","hubprojectupdate","project","Project"),
 ("hubrecording_hubprojectupdate_recording","hubrecording","hubprojectupdate","recording","Recording"),
 ("hubproject_hubtask_project","hubproject","hubtask","project","Project"),
 ("hubrecording_hubtask_source","hubrecording","hubtask","sourcerecording","Source recording"),
 ("hubrecording_hubtask_closedby","hubrecording","hubtask","closedbyrecording","Closed by recording"),
 ("hubrecording_hubtask_lastseen","hubrecording","hubtask","lastseenrecording","Last seen recording"),
 ("hubproject_hubquestion_project","hubproject","hubquestion","project","Project"),
 ("hubrecording_hubquestion_source","hubrecording","hubquestion","sourcerecording","Source recording"),
 ("hubproject_hubinsight_project","hubproject","hubinsight","project","Project"),
 ("hubrecording_hubinsight_source","hubrecording","hubinsight","sourcerecording","Source recording"),
 ("hubrecording_hubproject_suggestedby","hubrecording","hubproject","suggestedbyrecording","Suggested by recording"),
]
def rel_exists(n):
    return bool(get(f"RelationshipDefinitions?$select=SchemaName&$filter=SchemaName eq '{n}'")["value"])
for (n,ref,refing,lk,lbl) in RELS:
    n = P+n
    if rel_exists(n): continue
    call("POST","RelationshipDefinitions",{
      "@odata.type":"Microsoft.Dynamics.CRM.OneToManyRelationshipMetadata","SchemaName":n,
      "ReferencedEntity":P+ref,"ReferencingEntity":P+refing,
      "CascadeConfiguration":{"Assign":"NoCascade","Delete":"RemoveLink","Merge":"NoCascade","Reparent":"NoCascade","Share":"NoCascade","Unshare":"NoCascade"},
      "Lookup":{"@odata.type":"Microsoft.Dynamics.CRM.LookupAttributeMetadata","SchemaName":P+lk,"DisplayName":L(lbl),"Description":L(""),"RequiredLevel":req()}}, solution=SOL)
    print("rel", n)
nn = P+"hubrecording_hubproject"
if not rel_exists(nn):
    call("POST","RelationshipDefinitions",{"@odata.type":"Microsoft.Dynamics.CRM.ManyToManyRelationshipMetadata","SchemaName":nn,
      "Entity1LogicalName":P+"hubrecording","Entity2LogicalName":P+"hubproject","IntersectEntityName":nn,
      "Entity1AssociatedMenuConfiguration":{"Behavior":"UseLabel","Group":"Details","Label":L("Hub projects"),"Order":10000},
      "Entity2AssociatedMenuConfiguration":{"Behavior":"UseLabel","Group":"Details","Label":L("Hub recordings"),"Order":10000}}, solution=SOL)
    print("nn", nn)
for t in ["hubproject","hubrecording","hubprojectupdate","hubtask","hubquestion","hubinsight"]:
    ent = P+t
    keys = get(f"EntityDefinitions(LogicalName='{ent}')/Keys?$select=SchemaName")["value"]
    if not keys:
        call("POST",f"EntityDefinitions(LogicalName='{ent}')/Keys",{"SchemaName":P+t+"_hubid_key","DisplayName":L("Hub ID"),"KeyAttributes":[P+"hubid"]}, solution=SOL)
        print("key", ent)

