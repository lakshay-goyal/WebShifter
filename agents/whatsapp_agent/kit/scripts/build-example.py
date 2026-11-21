"""Build the invented, offline Northstar example. Never a source of client facts."""
from pathlib import Path
import json
r = Path(__file__).resolve().parents[2] / "examples/northstar-demo"
def put(path, data):
    p=r/path;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")
v="1.0.0"
facts={
"contact":"support@northstar.example",
"recovery":"Open the app sign-in page and choose Reset password. Use the secure email link; never share your password or verification code in chat.",
"app_steps":"Update the Northstar app, restart it, then retry. If the error remains, describe the screen and error text without sharing personal details.",
"billing_policy":"Payment disputes and duplicate charges are reviewed by the support team. Do not share card details in chat.",
"returns_policy":"For this fictional demo, return requests for unused physical goods can be reviewed within 14 days of delivery. Support confirms eligibility before approval.",
"faq_policy":"Northstar is a fictional demo store with a companion order-management app.",
"privacy_policy":"For this fictional demo, privacy and deletion requests are reviewed by support at support@northstar.example."
}
excerpt="\n".join(facts.values())
put("business-profile.json",{
"version":v,"client_id":"northstar-demo","name":"Northstar Demo (fictional)","platform":"shopify",
"website":"https://northstar.example","languages":["en","hi"],"default_language":"en","voice":"Clear, calm and concise",
"sources":[{"id":"demo_brief","location":"brief.md (fictional fixture)","captured_at":"2026-11-21T00:00:00Z","excerpt":excerpt}],
"facts":[{"id":k,"text":val,"source_id":"demo_brief","status":"confirmed"} for k,val in facts.items()],
"support":{"handoff_mode":"queue","contact_fact_id":"contact","timezone":"Asia/Kolkata"},
"unknowns":[{"id":"retention_policy","question":"What retention period should the future admin inbox use?","blocks":["admin.retention","live_deployment"]}]
})
(r/"brief.md").write_text("# Fictional test company\n\nNo real clients, accounts or customers are represented.\n\n"+excerpt+"\n")
articles=[]
for id in ["recovery","app_steps","billing_policy","returns_policy","faq_policy","privacy_policy"]:
    articles.append({"id":id,"topic":id,"question_variants":[id.replace("_"," ")],
        "answer":{"en":facts[id],"hi":facts[id]},"fact_ids":[id],"status":"confirmed"})
put("knowledge-base.json",{"version":v,"articles":articles})
intents=[
("account","App and account help","account_menu",["recovery","app_steps"],[]),
("order","Track an order","order_reference",[],["verify_identity","order_lookup"]),
("billing","Payment support","billing_menu",["billing_policy"],[]),
("returns","Returns support","returns_menu",["returns_policy"],[]),
("faq","About the business","faq",["faq_policy"],[]),
("privacy","Privacy requests","privacy_menu",["privacy_policy"],[]),
("human","Human support","human",[],[])
]
put("support-plan.json",{"version":v,"intents":[{"id":id,"title":title,"status":"included","reason":"Requested by fictional demo brief",
"entry_node":entry,"knowledge_ids":know,"capabilities":caps,
"acceptance":["Customer reaches an evidenced answer or a human without an unsupported operation claim."]} for id,title,entry,know,caps in intents]+[
{"id":"discounts","title":"Marketing offers","status":"excluded","reason":"Support-only demo; no promotion facts or marketing brief.",
"entry_node":"main","knowledge_ids":[],"capabilities":[],"acceptance":["No unsolicited promotions."]}],
"capabilities":[
{"id":"verify_identity","kind":"identity_verification","description":"Future secure-link verification bound to customer and order reference","availability":"planned","requires_identity":False,"identity_scope":"order:reference"},
{"id":"order_lookup","kind":"read","description":"Future tenant-scoped order status lookup with confirmed resource ownership","availability":"planned","requires_identity":True,"identity_scope":"order:reference"}],
"non_goals":["No runtime AI","No plugin or provider connection","No refunds or account mutations"]})
nodes=[];messages=[]
def msg(id,en,hi,kind="text",labels=None,fact_ids=None,variables=None):
    labels=labels or {}
    for lang,body in [("en",en),("hi",hi)]:
        m={"id":id,"locale":lang,"kind":kind,"body":body,"labels":{k:val[0 if lang=="en" else 1] for k,val in labels.items()},
           "variables":variables or [],"fact_ids":fact_ids or []}
        if kind=="list":m["list_button"]="Choose a topic" if lang=="en" else "विषय चुनें"
        messages.append(m)
def menu(id,en,hi,options,kind="buttons"):
    nodes.append({"id":id,"type":"menu","message_id":id,"options":[{"id":x[0],"to":x[3]} for x in options]})
    msg(id,en,hi,kind,{x[0]:(x[1],x[2]) for x in options})
def text(id,en,hi,next="resolution",fact_ids=None,variables=None):
    nodes.append({"id":id,"type":"message","message_id":id,"next":next});msg(id,en,hi,fact_ids=fact_ids,variables=variables)
def terminal(id,kind,en,hi,fact_ids=None,variables=None):
    nodes.append({"id":id,"type":kind,"message_id":id});msg(id,en,hi,fact_ids=fact_ids,variables=variables)
def inp(id,en,hi,next,validation="reference"):
    nodes.append({"id":id,"type":"input","message_id":id,"capture":{"field":id,"validation":validation,"max_length":80 if validation=="reference" else 300},
      "next":next,"max_attempts":2,"outcomes":{"invalid":id,"exhausted":"human"}});msg(id,en,hi)
menu("main","Welcome to Northstar support. Choose a topic. You can type MENU, HUMAN or STOP at any time.",
"नॉर्थस्टार सहायता में आपका स्वागत है। विषय चुनें। कभी भी मेनू, इंसान या बंद लिखें।",[
("account","App/account help","ऐप और खाता","account_menu"),("order","Track order","ऑर्डर की स्थिति","order_reference"),
("billing","Payment help","भुगतान सहायता","billing_menu"),("returns","Returns","वापसी","returns_menu"),
("faq","About us","हमारे बारे में","faq"),("privacy","Privacy","गोपनीयता","privacy_menu"),
("help","Talk to a person","व्यक्ति से बात","human"),("done","Finish","समाप्त","closed")],"list")
menu("account_menu","What do you need help with?","आपको किसमें सहायता चाहिए?",[
("recovery","Reset password","पासवर्ड रीसेट","recovery"),("app","App issue","ऐप की समस्या","app_steps"),("menu","Main menu","मुख्य मेनू","main")])
text("recovery",facts["recovery"],"ऐप के साइन-इन पेज पर Reset password चुनें और ईमेल में मिला सुरक्षित लिंक खोलें। पासवर्ड या सत्यापन कोड चैट में साझा न करें।",fact_ids=["recovery"])
text("app_steps",facts["app_steps"],"नॉर्थस्टार ऐप अपडेट करें, दोबारा शुरू करें और फिर प्रयास करें। समस्या रहे तो निजी जानकारी हटाकर स्क्रीन और त्रुटि का विवरण दें।",fact_ids=["app_steps"])
inp("order_reference","Enter your order reference only. Ownership will need verification through a secure link. Do not send passwords or codes.",
"केवल ऑर्डर संदर्भ लिखें। सुरक्षित लिंक से स्वामित्व सत्यापन आवश्यक होगा। पासवर्ड या कोड न भेजें।","verify_order")
nodes.append({"id":"verify_order","type":"lookup","capability":"verify_identity","outcomes":{"verified":"lookup_order","not_verified":"human","expired":"human","error":"human","unavailable":"human"}})
nodes.append({"id":"lookup_order","type":"lookup","capability":"order_lookup","outcomes":{"success":"order_result","not_found":"human","unauthorized":"human","error":"human","unavailable":"human"}})
text("order_result","Your order status is {{order_state}}. Do you need anything else?","आपके ऑर्डर की स्थिति: {{order_state}}। क्या और सहायता चाहिए?",
variables=[{"name":"order_state","source":"runtime","runtime_key":"verified_order.display_status","example":"processing (synthetic example)","max_length":80,"sensitive":False}])
menu("billing_menu","Choose a payment topic.","भुगतान का विषय चुनें।",[
("policy","Payment guidance","भुगतान जानकारी","billing_policy"),("dispute","Charge dispute","भुगतान विवाद","human"),("menu","Main menu","मुख्य मेनू","main")])
text("billing_policy",facts["billing_policy"],"भुगतान विवाद और दोहरे शुल्क की जाँच सहायता टीम करती है। कार्ड विवरण चैट में साझा न करें।",fact_ids=["billing_policy"])
menu("returns_menu","What would you like to do? A request is not an approved return.","आप क्या करना चाहेंगे? अनुरोध का अर्थ स्वीकृत वापसी नहीं है।",[
("policy","Return policy","वापसी नीति","returns_policy"),("request","Request a return","वापसी अनुरोध","return_reference"),("menu","Main menu","मुख्य मेनू","main")])
text("returns_policy",facts["returns_policy"],"इस काल्पनिक डेमो में, अप्रयुक्त भौतिक सामान के वापसी अनुरोध की समीक्षा डिलीवरी के 14 दिनों के भीतर की जा सकती है। सहायता टीम पात्रता की पुष्टि करेगी।",fact_ids=["returns_policy"])
inp("return_reference","Enter the order reference for a human to review. This does not approve a return.","समीक्षा के लिए ऑर्डर संदर्भ लिखें। इससे वापसी स्वीकृत नहीं होती।","human")
text("faq",facts["faq_policy"],"नॉर्थस्टार एक काल्पनिक डेमो स्टोर है जिसके साथ ऑर्डर प्रबंधन ऐप है।",fact_ids=["faq_policy"])
menu("privacy_menu","Choose a privacy topic.","गोपनीयता का विषय चुनें।",[
("policy","Privacy information","गोपनीयता जानकारी","privacy_policy"),("erase","Deletion request","डेटा हटाने का अनुरोध","human"),("menu","Main menu","मुख्य मेनू","main")])
text("privacy_policy",facts["privacy_policy"],"इस काल्पनिक डेमो में गोपनीयता और डेटा हटाने के अनुरोध की समीक्षा support@northstar.example पर सहायता टीम करती है।",fact_ids=["privacy_policy"])
menu("resolution","Did this resolve your question?","क्या आपका प्रश्न हल हुआ?",[
("yes","Yes, finish","हाँ, समाप्त","closed"),("no","Still need help","अभी सहायता चाहिए","issue_summary"),("menu","Main menu","मुख्य मेनू","main")])
inp("issue_summary","Describe the issue briefly without passwords, codes, payment or personal details. A person will review it.",
"पासवर्ड, कोड, भुगतान या निजी जानकारी के बिना समस्या संक्षेप में लिखें। एक व्यक्ति इसकी समीक्षा करेगा।","human","short_text")
contactvar=[{"name":"support_contact","source":"fact","fact_id":"contact","example":facts["contact"],"max_length":80,"sensitive":False}]
terminal("human","handoff","This needs a person to review. Contact {{support_contact}} for help.",
"इसके लिए व्यक्ति की समीक्षा आवश्यक है। सहायता के लिए {{support_contact}} पर संपर्क करें।",["contact"],contactvar)
terminal("after_hours","handoff","This needs a person. Contact {{support_contact}}. No response time is confirmed.",
"व्यक्ति की सहायता आवश्यक है। {{support_contact}} पर संपर्क करें। उत्तर का समय निश्चित नहीं है।",["contact"],contactvar)
menu("unknown","I could not match that reply. Choose an option or ask a person.","मैं उत्तर समझ नहीं पाया। विकल्प चुनें या व्यक्ति से सहायता लें।",[
("menu","Main menu","मुख्य मेनू","main"),("human","Human support","व्यक्ति की सहायता","human"),("done","Finish","समाप्त","closed")])
text("unsupported","This chatbot cannot interpret that media. Please choose a topic or ask a person.",
"यह चैटबॉट इस मीडिया को समझ नहीं सकता। विषय चुनें या व्यक्ति से सहायता लें।","unknown")
terminal("timeout","end","This session has paused. Send a new message when you need help.","सत्र रुक गया है। सहायता के लिए नया संदेश भेजें।")
terminal("expired","end","Internal expired-window marker; this message is never sent.","आंतरिक समाप्त-सत्र संकेत; यह संदेश भेजा नहीं जाता।")
terminal("stop","end","You have opted out. Automated messages are stopped.","आपने संदेश बंद करने का विकल्प चुना है। स्वचालित संदेश बंद हैं।")
terminal("closed","end","Thank you. This support conversation is closed.","धन्यवाद। सहायता वार्तालाप समाप्त है।")
put("workflows/chatbot.json",{"version":v,"entry":"main","handlers":{k:val for k,val in [
("menu","main"),("human","human"),("stop","stop"),("unknown","unknown"),("timeout","timeout"),("expired","expired"),("after_hours","after_hours"),("unsupported","unsupported")]},
"keywords":{"menu":["menu","मेनू"],"human":["human","agent","इंसान"],"stop":["stop","बंद"]},"nodes":nodes,"max_auto_steps":30})
put("messages/catalogue.json",{"version":v,"messages":messages})
for article in articles:
    message_id="faq" if article["id"]=="faq_policy" else article["id"]
    article["answer"]["hi"]=next(m["body"] for m in messages if m["id"]==message_id and m["locale"]=="hi")
put("knowledge-base.json",{"version":v,"articles":articles})
put("templates/catalogue.json",{"version":v,"templates":[
{"id":"support_update","locale":lang,"name":"support_update","category":"UTILITY","purpose":"Proposed support-case update; only after a real update and separate template approval/eligibility checks",
"body":body,"variables":[],"fact_ids":[],"provider_status":"draft","consent_required":True,"resume_node":"main"}
for lang,body in [("en","An update is available for your support request. Reply to continue."),("hi","आपके सहायता अनुरोध पर नई जानकारी है। जारी रखने के लिए उत्तर दें।")]]})
entities={
"conversation":["tenant_id","conversation_id","contact_id","status","assigned_to","workflow_version","current_node","last_customer_message_at","locale","created_at","updated_at"],
"message":["tenant_id","conversation_id","message_id","provider_message_id","direction","actor","body_redacted","occurred_at","received_at","delivery_status","reply_to_message_id","content_type","media_reference"],
"query":["tenant_id","conversation_id","query_id","intent_id","status","resolution","assigned_to","opened_at","resolved_at"],
"event":["tenant_id","conversation_id","event_id","type","actor","occurred_at","payload_redacted"]}
put("admin/contract.json",{"version":v,"implementation_status":"contract_only","targets":["shopify","wordpress","woocommerce","custom"],
"tenant_keys":["tenant_id","conversation_id"],"entities":[{"name":k,"fields":val} for k,val in entities.items()],
"events":["message.received","message.sent","message.status","query.opened","query.resolved","conversation.assigned","handoff.started","handoff.ended","consent.changed","data.deleted","workflow.transition"],
"roles":[{"name":"viewer","permissions":["read_redacted_history"]},{"name":"support_agent","permissions":["read_redacted_history","reply","assign_self","manage_query"]},
{"name":"supervisor","permissions":["read_redacted_history","reply","assign","manage_query","resume_bot"]},
{"name":"administrator","permissions":["manage_access","manage_retention","export","erase","audit"]}],
"retention":{"status":"needs_confirmation","deletion":"Future adapter erases/redacts records and media under the confirmed policy; preserve only non-content audit records."},
"identity":{"method":"secure_link","scope":"tenant + customer + conversation + order reference","expiry":"Short-lived verified grant; recheck expiry and ownership before each private read."},
"controls":["tenant_isolation","role_access","bot_pause_on_handoff","webhook_deduplication","out_of_order_statuses","redaction","export","erasure","audit_log","session_window","workflow_version_pin","identity_scope_binding"],
"gaps":["No WhatsApp provider or approved templates","No Shopify/WordPress plugin or admin inbox","No live database or transactional outbox","No signed webhook processing","No secure identity verifier or order API","Retention policy needs client confirmation"]})
cases=[]
def event(kind,value=None,node=None):
    out={"kind":kind}
    if value is not None:out["value"]=value
    if node is not None:out["node"]=node
    return out
def choice(value,node=None):return event("choice",value,node)
def text_event(value):return event("text",value)
def case(id,events,end,status="waiting",intent=None,mocks=None,visited=None):
    item={"id":id,"description":id.replace("_"," "),"events":events,"mocks":mocks or {},"expected_node":end,"expected_status":status}
    if intent:item["intent_id"]=intent
    if visited:item["expected_visited"]=visited
    cases.append(item)
case("login_recovery",[choice("account"),choice("recovery"),choice("yes")],"closed","closed","account",visited=["account_menu","recovery"])
case("app_troubleshooting",[choice("account"),choice("app"),choice("no"),text_event("Demo screen fails")],"human","handed_off",visited=["app_steps","issue_summary"])
path=[choice("order"),text_event("DEMO-100")]
case("verified_tracking",path+[choice("yes")],"closed","closed","order",{"verify_order":"verified","lookup_order":"success"},["order_reference","verify_order","lookup_order","order_result"])
case("no_integrations",path,"human","handed_off",mocks={},visited=["verify_order"])
for outcome in ["not_verified","expired","error","unavailable"]:
    case("verify_"+outcome,path,"human","handed_off",mocks={"verify_order":outcome})
for outcome in ["not_found","error","unavailable","unauthorized"]:
    case("lookup_"+outcome,path,"human","handed_off",mocks={"verify_order":"verified","lookup_order":outcome})
case("payment_guidance",[choice("billing"),choice("policy"),choice("yes")],"closed","closed","billing",visited=["billing_menu","billing_policy"])
case("charge_dispute",[choice("billing"),choice("dispute")],"human","handed_off")
case("return_policy",[choice("returns"),choice("policy"),choice("yes")],"closed","closed","returns",visited=["returns_menu","returns_policy"])
case("return_request",[choice("returns"),choice("request"),text_event("DEMO-100")],"human","handed_off",visited=["return_reference"])
case("faq_answer",[choice("faq"),choice("yes")],"closed","closed","faq",visited=["faq"])
case("privacy_policy",[choice("privacy"),choice("policy"),choice("yes")],"closed","closed","privacy",visited=["privacy_menu","privacy_policy"])
case("privacy_erasure",[choice("privacy"),choice("erase")],"human","handed_off")
case("human_menu",[choice("help")],"human","handed_off","human",visited=["human"])
case("stop_global",[text_event("STOP"),choice("order")],"stop","closed")
case("human_global",[text_event("HUMAN"),text_event("More help"),choice("order")],"human","handed_off")
case("menu_global",[choice("billing"),text_event("MENU")],"main",visited=["billing_menu","main"])
case("unknown_text",[text_event("Explain something outside the knowledge")],"unknown")
case("unknown_choice",[choice("invented")],"unknown")
case("stale_choice",[choice("order","returns_menu")],"unknown")
case("invalid_reference",[choice("order"),text_event("bad input")],"order_reference")
case("retry_exhaustion",[choice("order"),text_event("bad input"),text_event("still bad")],"human","handed_off")
case("unsupported_media",[event("unsupported")],"unknown",visited=["unsupported"])
case("session_timeout",[event("timeout")],"timeout","closed")
case("after_hours_queue",[event("after_hours")],"after_hours","handed_off")
case("expired_window",[event("expired"),text_event("MENU")],"expired","suppressed")
case("unknown_to_menu",[text_event("unclear"),choice("menu")],"main")
case("unknown_to_human",[text_event("unclear"),choice("human")],"human","handed_off")
case("unknown_finish",[text_event("unclear"),choice("done")],"closed","closed")
case("finish_main",[choice("done")],"closed","closed")
case("menu_revisit",[choice("returns"),choice("menu"),choice("account"),choice("menu"),choice("privacy"),choice("menu")],"main")
case("resolution_menu",[choice("faq"),choice("menu")],"main")
put("tests/scenarios.json",{"version":v,"cases":cases})
put("manifest.json",{"version":v,"client_id":"northstar-demo","stages":{},"review":None})
print(f"Built {len(nodes)} nodes, {len(messages)} localized messages, {len(cases)} scenarios")
