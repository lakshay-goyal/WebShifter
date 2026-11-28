"""Maintainer utility: generate only the schema subset implemented in lib/schema.mjs."""
import json
from pathlib import Path
root = Path(__file__).parent / "schemas"
root.mkdir(exist_ok=True)
S = {"type":"string","minLength":1}
# Identifier and limit values follow agents/contracts/whatsapp/runtime-profile.v2.json.
ID = {**S,"pattern":"^[a-z][a-z0-9_-]*$","maxLength":80}
KEYWORD = {**S,"maxLength":40}
B = {"type":"boolean"}
def arr(item, minimum=0, maximum=None):
    out={"type":"array","items":item,"minItems":minimum}
    if maximum is not None: out["maxItems"]=maximum
    return out
def enum(*values): return {"type":"string","enum":list(values)}
def obj(properties, optional=()):
    return {"type":"object","properties":properties,"required":[k for k in properties if k not in optional],"additionalProperties":False}
def mapping(value): return {"type":"object","additionalProperties":value}
def doc(name, schema):
    schema={"$schema":"https://json-schema.org/draft/2020-12/schema","title":name,**schema}
    (root / f"{name}.schema.json").write_text(json.dumps(schema,indent=2)+"\n")
version={"type":"string","const":"1.0.0"}
fact=obj({"id":ID,"text":S,"source_id":ID,"status":enum("confirmed","needs_confirmation")})
doc("profile",obj({
    "version":version,"client_id":ID,"name":S,"platform":enum("shopify","wordpress","woocommerce","custom","unknown"),
    "website":S,"languages":arr(S,1),"default_language":S,"voice":S,
    "sources":arr(obj({"id":ID,"location":S,"captured_at":S,"excerpt":S}),1),
    "facts":arr(fact),"support":obj({"handoff_mode":enum("queue","contact"),"contact_fact_id":ID,
      "hours_fact_id":ID,"timezone":S},("hours_fact_id",)),
    "unknowns":arr(obj({"id":ID,"question":S,"blocks":arr(S,1)}))
}))
doc("knowledge",obj({"version":version,"articles":arr(obj({
    "id":ID,"topic":S,"question_variants":arr(S,1),"answer":mapping(S),
    "fact_ids":arr(ID,1),"status":enum("confirmed","needs_confirmation")
}))}))
cap=obj({"id":ID,"description":S,"availability":enum("available","planned","unavailable"),
         "requires_identity":B,"identity_scope":S,"kind":enum("identity_verification","read","request"),
         "runtime_lookup":enum("order_status")},("identity_scope","runtime_lookup"))
doc("plan",obj({"version":version,"intents":arr(obj({
    "id":ID,"title":S,"status":enum("included","excluded","blocked"),"reason":S,"entry_node":ID,
    "knowledge_ids":arr(ID),"capabilities":arr(ID),"acceptance":arr(S,1)
}),1),"capabilities":arr(cap),"non_goals":arr(S,1)}))
option=obj({"id":ID,"to":ID,"locale":S},("locale",))
node=obj({
    "id":ID,"type":enum("message","menu","input","lookup","decision","handoff","end"),
    "message_id":ID,"next":ID,"options":arr(option,1,10),"outcomes":mapping(ID),
    "capture":obj({"field":ID,"validation":enum("reference","short_text"),"max_length":{"type":"integer","minimum":1,"maximum":500}}),
    "capability":ID,"max_attempts":{"type":"integer","minimum":1,"maximum":5},
    "lookup":enum("order_status"),"inputs":obj({"order_number":ID,"email":ID},("email",))
},("message_id","next","options","outcomes","capture","capability","max_attempts","lookup","inputs"))
handlers={k:ID for k in ["menu","human","stop","unknown","timeout","expired","after_hours","unsupported"]}
doc("workflow",obj({"version":version,"entry":ID,"handlers":obj(handlers),
    "keywords":obj({k:arr(KEYWORD,1,20) for k in ["menu","human","stop","opt_in"]},("opt_in",)),
    "nodes":arr(node,1,200),"max_auto_steps":{"type":"integer","minimum":1,"maximum":50}}))
variable=obj({"name":ID,"source":enum("fact","runtime"),"fact_id":ID,"runtime_key":S,"example":S,
    "max_length":{"type":"integer","minimum":1,"maximum":500},"sensitive":B},("fact_id","runtime_key"))
message=obj({"id":ID,"locale":S,"kind":enum("text","buttons","list"),"body":S,
    "list_button":{**S,"maxLength":20},"labels":mapping(S),"variables":arr(variable),"fact_ids":arr(ID)
},("list_button",))
doc("messages",obj({"version":version,"messages":arr(message,1)}))
doc("templates",obj({"version":version,"templates":arr(obj({
    "id":ID,"locale":S,"name":{**S,"pattern":"^[a-z][a-z0-9_]*$","maxLength":512},
    "category":enum("UTILITY","MARKETING","AUTHENTICATION"),"purpose":S,"body":{**S,"maxLength":1024},
    "variables":arr(variable),"fact_ids":arr(ID),"provider_status":enum("draft"),
    "consent_required":B,"resume_node":ID
}))}))
doc("admin",obj({"version":version,"implementation_status":enum("contract_only"),
    "targets":arr(enum("shopify","wordpress","woocommerce","custom"),1),
    "tenant_keys":arr(S,1),"entities":arr(obj({"name":ID,"fields":arr(S,1)}),1),
    "events":arr(S,1),"roles":arr(obj({"name":ID,"permissions":arr(S,1)}),1),
    "retention":obj({"status":enum("needs_confirmation","confirmed"),"days":{"type":"integer","minimum":1},
      "source_fact_id":ID,"deletion":S},("days","source_fact_id")),
    "identity":obj({"method":enum("secure_link"),"scope":S,"expiry":S}),
    "controls":arr(S,1),"gaps":arr(S,1)}))
event=obj({"kind":enum("text","choice","timeout","expired","after_hours","unsupported"),
    "value":S,"node":ID},("value","node"))
case=obj({"id":ID,"description":S,"intent_id":ID,"events":arr(event),
    "mocks":mapping(enum("found","not_found","error","unavailable")),"expected_node":ID,
    "expected_status":enum("waiting","handed_off","closed","suppressed"),
    "expected_visited":arr(ID),"context":obj({"customer_first_name":S,"locale":S},("customer_first_name","locale")),
    "settings":{"type":"object"}},("intent_id","expected_visited","context","settings"))
doc("scenarios",obj({"version":version,"cases":arr(case,1)}))
