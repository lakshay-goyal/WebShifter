<?php
declare(strict_types=1);
require __DIR__.'/memory-store.php';require dirname(__DIR__).'/links.php';require dirname(__DIR__).'/incoming.php';
use Agency\Modules\MarketingData\{Ledger,AccountLinks,Incoming};
$meta=[];function agency_setting($module,$key,$fallback=null){return $fallback;}function update_user_meta($id,$key,$value){$GLOBALS['meta'][$id][$key]=$value;}
$n=0;function verify_test(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);$GLOBALS['n']++;echo "PASS: $label\n";}
$store=new MarketingTestStore();$ledger=new Ledger($store);$id=str_repeat('a',64);$now=1800000000000;
$ledger->begin(['id'=>$id,'customerId'=>'1','workflowId'=>'welcome','stepId'=>'send','templateId'=>'hello','revision'=>'v1','to'=>'buyer@example.test','subject'=>'Snapshot subject','html'=>'<p>Original body</p>','text'=>'Original body']);
$early=['id'=>'early','providerId'=>'provider-1','type'=>'opened','at'=>$now,'receivedAt'=>$now,'link'=>'','messageId'=>''];$ledger->receive($early);verify_test(count($store->rows('receipt'))===1,'Early event retained until provider mapping exists');
$ledger->accepted($id,'provider-1');verify_test($store->get('email:'.$id)['opens']===1,'Early event reconciles after send acceptance');
$ledger->receive($early);verify_test($store->get('email:'.$id)['opens']===1,'Duplicate event cannot inflate open counts');
$ledger->receive(array_merge($early,['id'=>'earlier-open','at'=>$now-1000]));$ledger->receive(array_merge($early,['id'=>'delivered','type'=>'delivered','at'=>$now-2000]));
$m=$store->get('email:'.$id);verify_test($m['firstOpenedAt']===$now-1000&&$m['status']==='opened','Out-of-order delivery does not downgrade open state');verify_test($m['html']==='<p>Original body</p>','Exact published message body retained');verify_test(Ledger::metrics($m)['readingDurationSeconds']===null,'Reading duration remains unknown');
$ledger->receive(array_merge($early,['id'=>'bounce','type'=>'bounced']));verify_test($meta[1]['agency_email_suppressed']==='yes','Bounce feedback suppresses future marketing');
$secret='whsec_'.base64_encode(str_repeat('k',32));$raw=json_encode(['type'=>'email.opened','created_at'=>gmdate('c',(int)($now/1000)),'data'=>['email_id'=>'provider-1']]);$headers=['svix-id'=>'event_1','svix-timestamp'=>(string)($now/1000),'svix-signature'=>'v1,'.base64_encode(hash_hmac('sha256','event_1.'.($now/1000).'.'.$raw,str_repeat('k',32),true))];
verify_test(Ledger::verify($raw,$headers,$secret,$now),'Valid signed raw payload accepted');verify_test(!Ledger::verify($raw.' ',$headers,$secret,$now),'Modified signed payload rejected');verify_test(!Ledger::verify($raw,$headers,$secret,$now+400000),'Expired signature rejected');
$ledger->eraseCustomer('1');$ledger->receive(array_merge($early,['id'=>'late-after-erase']));verify_test(!$store->rows('email')&&!$store->rows('event'),'Erasure removes content and late receipts cannot recreate it');
$links=new AccountLinks($store);$issued=$links->issue('1',$now);$conversation='conversation:'.str_repeat('b',64);verify_test($links->consume($conversation,'LINK '.$issued['code'],$now)['linked'],'Account code links customer and contact');verify_test(!$links->consume($conversation,'LINK '.$issued['code'],$now)['linked'],'Account code is single-use');$expired=$links->issue('1',$now+61000);verify_test(!$links->consume($conversation,'LINK '.$expired['code'],$now+700000)['linked'],'Expired account code rejected');
$incoming=new Incoming($store);$body=['type'=>'email.received','created_at'=>gmdate('c',(int)($now/1000)),'data'=>['email_id'=>'inbound-1','from'=>'sender@example.test','to'=>['support@example.test'],'subject'=>'Customer question']];$incoming->receive($body);$incoming->receive($body);verify_test(count($store->rows('incoming'))===1,'Incoming queries are durable and deduplicated');verify_test($store->rows('incoming')[0]['value']['senderVerified']===false,'Incoming sender does not authenticate a customer');
echo "Marketing ledger: $n assertions passed\n";
