<?php

declare(strict_types=1);
require_once __DIR__.'/wordpress-boundary-fixture.php';
use Agency\Modules\EmailAgentPremium\PremiumConnection;
use Agency\Modules\EmailAgentPremium\PremiumApiClient;
use Agency\Modules\EmailAgentPremium\PremiumPluginFactory;
use Agency\Modules\EmailAgentPremium\WordPressPremiumStateRepository;
use Agency\Modules\EmailAgentPremium\WordPressWooPremiumCommerceSource;
use Agency\Modules\EmailAgentPremium\PremiumSnapshotProducer;
use Agency\Modules\EmailAgentPremium\PremiumFeedbackSynchronizer;
use Agency\Modules\EmailAgentPremium\PremiumScheduledJobs;
use Agency\Modules\EmailAgentPremium\PremiumCommandController;
use Agency\Modules\EmailAgentPremium\FixturePremiumTransport;
use function Agency\Modules\EmailAgentPremium\fixtureRecords;

$checks=0;
function check(bool $value,string $message): void { global $checks; if (!$value) { throw new RuntimeException($message); } $checks++; }
function rejects(callable $fn,string $message): void { try { $fn(); } catch (Throwable $e) { check(true,$message); return; } throw new RuntimeException($message); }
$factory=new PremiumPluginFactory(); $connection=$factory->connection();
$records=fixtureRecords(); $state=new WordPressPremiumStateRepository();
$state->save(array_replace($state->state(),['enabled'=>true]));
$transport=new FixturePremiumTransport(); $client=new PremiumApiClient($connection,$transport);
$producer=new PremiumSnapshotProducer($connection,$records,new WordPressWooPremiumCommerceSource(),180,'enabled');
$snapshot=$producer->collect($GLOBALS['premium_test_now']);
if (in_array('--snapshot',$argv,true)) { echo json_encode($snapshot,JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR)."\n"; exit; }
check($snapshot['tenant_id']==='wp-demo','Site-bound tenant missing');
check(count($snapshot['customers'])===3 && $snapshot['customers'][1]['marketing_consent']===null,'Unknown consent inferred');
check($snapshot['customers'][2]['marketing_consent']===false,'Withdrawal not exported');
check($snapshot['customers'][0]['consent_updated_at']==='2026-11-01T00:00:00Z','Native consent timestamp mismatch');
check($snapshot['orders'][0]['id']==='501' && $snapshot['orders'][0]['customer_id']==='1','Woo IDs not canonical');
check($snapshot['orders'][0]['total']==='24.00','Money not decimal string');
check($snapshot['products'][1]['inventory']===null,'Unknown inventory fabricated');
check(count($snapshot['messages'])===1,'Premium-owned messages double exported');
check($snapshot['messages'][0]['id']==='wordpress-email:message-1','Source message namespace missing');
check(in_array('delayed',array_column($snapshot['events'],'kind'),true),'Native delivery_delayed event dropped');
check(in_array('unsubscribed',array_column($snapshot['events'],'kind'),true),'Native suppressed event dropped');
check(!str_contains(json_encode($snapshot),'SECRET EMAIL BODY') && !str_contains(json_encode($snapshot),'PRIVATE TEXT'),'Raw email bodies exported');
$incomplete=new PremiumSnapshotProducer(new PremiumConnection('https://premium.example.test','wp-demo','operator-token-long-enough','feed-token-at-least-thirty-two-bytes-long',true,false),$records,new WordPressWooPremiumCommerceSource(),180,'unknown');
check(!$incomplete->collect($GLOBALS['premium_test_now'])['coverage']['messages'],'Incomplete ledger declared complete');
check(!$incomplete->collect($GLOBALS['premium_test_now'])['coverage']['events'],'Unknown tracking declared complete');
$small=new PremiumConnection('https://premium.example.test','wp-demo','operator-token-long-enough','feed-token-at-least-thirty-two-bytes-long',true,true,10);
for($i=0;$i<11;$i++) {$records->saveRecord('extra-'.$i,'premium-event','1',['id'=>'extra-'.$i,'kind'=>'subscribed','occurred_at'=>'2026-11-19T10:00:00Z','customer_id'=>'1']);}
rejects(fn()=>(new PremiumSnapshotProducer($small,$records,new WordPressWooPremiumCommerceSource()))->collect($GLOBALS['premium_test_now']),'Partial feed silently truncated');
$records=fixtureRecords();
$plugin=$factory->create($transport,$state,$records,new WordPressWooPremiumCommerceSource());
$good=new WP_REST_Request(['authorization'=>'Bearer fixture-independent-snapshot-token-at-least-32-bytes']);
$bad=new WP_REST_Request(['authorization'=>'Bearer incorrect']);
check($plugin->canReadSourceSnapshot($good),'Authenticated feed denied');
check(!$plugin->canReadSourceSnapshot($bad),'Unauthenticated feed allowed');
check($plugin->sourceSnapshot($bad)->status===403,'Callback forgot defense-in-depth auth');
check($plugin->sourceSnapshot($good)->status===200,'Canonical source failed');
$plugin->registerSourceRoute(); check(isset($GLOBALS['premium_test_routes']['agency-email-premium/v1/snapshot']['permission_callback']),'REST route permission callback missing');
$commands=new PremiumCommandController($connection,$state,$client);
$_POST=['_wpnonce'=>'fixture-nonce']; $GLOBALS['premium_test_role']='staff';
$commands->execute('approve',['id'=>'draft-one','actor'=>'spoofed-owner','tenant_id'=>'other']);
$last=end($transport->calls); check(str_contains($last['url'],'/wp-demo/campaigns/draft-one/approve'),'Caller controlled tenant');
check(json_decode($last['body'],true)['actor']==='wordpress-user:42','Approval actor spoofed');
rejects(fn()=>$commands->execute('settings-save',['settings'=>[],'expected_revision'=>'x']),'Staff changed owner settings');
rejects(fn()=>$commands->execute('worker',[]),'Staff ran live delivery worker');
$GLOBALS['premium_test_role']='visitor'; rejects(fn()=>$commands->execute('draft',[]),'Visitor mutated campaign');
$GLOBALS['premium_test_role']='owner'; $_POST=['_wpnonce'=>'bad']; rejects(fn()=>$commands->execute('queue',['id'=>'draft-one']),'Invalid nonce accepted');
$_POST=['_wpnonce'=>'fixture-nonce']; rejects(fn()=>$client->execute('https://attacker.example/path'),'Arbitrary HTTP proxy accepted');
rejects(fn()=>$client->execute('preview',['id'=>'../settings']),'Path traversal record accepted');
rejects(fn()=>new PremiumConnection('http://premium.example.test','wp-demo','long-enough-token','long-enough-feed-token-32bytes',true,false),'HTTP credential transmission accepted');
rejects(fn()=>new PremiumConnection('https://name:secret@premium.example.test','wp-demo','long-enough-token','long-enough-feed-token-32bytes',true,false),'Credential-bearing URL accepted');
$metadata=json_encode($connection->publicMetadata());check(!str_contains($metadata,'fixture-operator') && !str_contains($metadata,'independent-snapshot-token'),'Server secrets in browser metadata');
$transport->responses['capabilities']=['status'=>500,'body'=>'fixture-operator-token-secret'];
try {$client->execute('capabilities');} catch(Throwable $e) {check(!str_contains($e->getMessage(),'fixture-operator-token'),'Provider error leaked credential');}
unset($transport->responses['capabilities']);
$feedback=new PremiumFeedbackSynchronizer($client,$records,$state);
$sync=['suppressions'=>[['customer_id'=>'1','reason'=>'unsubscribed']],
'messages'=>[['id'=>'remote-1','customer_id'=>'1','campaign_id'=>'premium-campaign','sent_at'=>'2026-11-19T11:00:00Z','provider_id'=>'provider-premium','template_version'=>'hash-v1']],
'events'=>[['id'=>'remote-click','kind'=>'clicked','message_id'=>'remote-1','customer_id'=>'1','occurred_at'=>'2026-11-19T11:30:00Z']]];
$transport->responses['sync-state']=['status'=>200,'body'=>json_encode($sync)];
check($feedback->synchronize()['messages']===1,'Remote accepted message not stored');
check(get_user_meta(1,'agency_email_suppressed',true)==='yes' && get_user_meta(1,'agency_email_marketing_consent',true)==='no','Remote opt-out not applied locally');
check($records->findRecordById('email:premium:remote-1')['clicks']===1,'Remote click did not update history');
check($feedback->synchronize()['events']===0,'Remote feedback not idempotent');
check($records->findRecordById('email:premium:remote-1')['clicks']===1,'Duplicate click inflated history');
$sync['events'][0]['id']='mismatched-customer';$sync['events'][0]['customer_id']='2';
$transport->responses['sync-state']=['status'=>200,'body'=>json_encode($sync)];
check($feedback->synchronize()['events']===0 && $records->findRecordById('email:premium:remote-1')['clicks']===1,'Mismatched recipient feedback changed native history');
$transport->responses['sync-state']=['status'=>200,'body'=>json_encode(['suppressions'=>[],'messages'=>[],'events'=>[]])];
$jobs=new PremiumScheduledJobs($connection,$state,$client,$feedback);
$state->save(array_replace($state->state(),['enabled'=>true,'schedule_owner'=>'plugin','reviews_enabled'=>true,'worker_enabled'=>false,'jobs'=>[],'daily_hour'=>0]));
$transport->calls=[];$jobs->tick($GLOBALS['premium_test_now']);
check(count(array_filter($transport->calls,fn($r)=>str_ends_with($r['url'],'/run')))===1,'Daily report not triggered');
check(count(array_filter($transport->calls,fn($r)=>str_ends_with($r['url'],'/worker')))===0,'Report cron sent campaigns without worker opt-in');
$jobs->tick($GLOBALS['premium_test_now']+60);
check(count(array_filter($transport->calls,fn($r)=>str_ends_with($r['url'],'/run')))===1,'Daily report replayed');
$commands->execute('connection-save',['enabled'=>false]);
check(!$plugin->canReadSourceSnapshot($good),'Disabled source remained exposed');
$jobs->queuePrivacyErasure('1');$transport->calls=[];$jobs->tick($GLOBALS['premium_test_now']+120);
check(count(array_filter($transport->calls,fn($r)=>str_ends_with($r['url'],'/privacy/erase')))===1,'Disabled plugin did not propagate privacy request');
check(count(array_filter($transport->calls,fn($r)=>str_ends_with($r['url'],'/pause')))===1,'Disable did not propagate pause');
check(count(array_filter($transport->calls,fn($r)=>str_ends_with($r['url'],'/run')||str_ends_with($r['url'],'/worker')))===0,'Disabled ordinary jobs ran');
check($state->state()['privacy']===[],'Acknowledged privacy request retained customer ID');
$commands->execute('connection-save',['enabled'=>true]);
$plugin->recordVerifiedInteraction('birthday',1,[], 'birthday-2026');$plugin->recordVerifiedInteraction('birthday',1,[],'birthday-2026');
check(count($records->listRecords('premium-event','1'))===1,'Verified interaction dedupe failed');
$plugin->captureConsentChange(55,2,'agency_email_marketing_consent','no');
check($records->listRecords('premium-event','2')[0]['value']['kind']==='unsubscribed','Native consent withdrawal not captured');
$GLOBALS['premium_test_role']='owner';$_SERVER['REQUEST_METHOD']='GET';
$dashboard=new Agency\Modules\EmailAgentPremium\PremiumDashboardController($connection,$state,$client,$commands,$feedback);
$renderTab=function(string $tab) use ($dashboard): string { $_GET['tab']=$tab; ob_start(); $dashboard->render(); $out=(string)ob_get_clean(); unset($_GET['tab']); return $out; };
ob_start();$dashboard->render();$html=(string)ob_get_clean();
check(str_contains($html,'Observed value') && str_contains($html,'12.00%'),'Metrics are not readable');
foreach (['Reports','Journeys &amp; drafts','Audience','Experiments','Settings','Privacy'] as $label) { check(str_contains($html,'>'.$label.'</a>'),'Task tab missing: '.$label); }
check(str_contains($html,'nav-tab-active" aria-current="page" href="?page=agency-email-agent-premium&amp;tab=reports"'),'Reports is not the default task');
check(!str_contains($html,'Controlled experiments') && !str_contains($html,'Erase this customer'),'Default task rendered every panel');
$all='';foreach (array_keys(Agency\Modules\EmailAgentPremium\PremiumDashboardController::TABS) as $tab) { $all.=$renderTab($tab); }
check(str_contains($all,'Controlled experiments') && str_contains($all,'Create journey drafts') && str_contains($all,'Save reviewed tenant settings') && str_contains($all,'Erase this customer'),'Premium feature controls missing');
check(!str_contains($all,'fixture-operator-token') && !str_contains($all,'independent-snapshot-token'),'Rendered page leaked secrets');
check($renderTab('unknown')===$html,'Unknown task did not fall back to reports');
$journeys=$renderTab('journeys');
check(str_contains($journeys,'Refresh the audience') && !str_contains($journeys,'premium_customer_ids'),'Guided draft offered without an audience');
check(str_contains($journeys,'Advanced: structured campaign brief') && str_contains($journeys,'name="premium_payload"'),'Raw JSON draft path removed');
$_SERVER['REQUEST_METHOD']='POST';
$_POST=['_wpnonce'=>'fixture-nonce','premium_command'=>'draft','premium_payload'=>addslashes('{"brief":{"kind":"newsletter","objective":"Verified catalog","segment":"prospects","product_ids":["101"],"verified_facts":{}},"customer_ids":["1"]}')];
$transport->calls=[]; ob_start();$dashboard->render();ob_end_clean();
$draftCalls=array_values(array_filter($transport->calls,fn($call)=>$call['method']==='POST' && str_ends_with($call['url'],'/campaigns')));
check(count($draftCalls)===1,'Dashboard did not submit campaign');
$submitted=json_decode($draftCalls[0]['body']);
check($submitted->brief->verified_facts instanceof stdClass,'Dashboard converted empty facts object to list');
$_POST['premium_payload']='[]'; $transport->calls=[];
ob_start();$dashboard->render();$invalidHtml=(string)ob_get_clean();
check(str_contains($invalidHtml,'Use a JSON object') && count(array_filter($transport->calls,fn($call)=>$call['method']==='POST'))===0,'Dashboard accepted a list as command object');
// Guided draft (port of the Shopify draft-simple intent): cached audience, validation and mapping onto the draft command.
use Agency\Modules\EmailAgentPremium\PremiumCommandController as Commands;
$transport->responses['audience']=['status'=>200,'body'=>json_encode(['customers'=>[
    ['id'=>'1','first_name'=>'Consented','marketing_consent'=>true,'suppressed'=>false],
    ['id'=>'2','first_name'=>'Opted <b>In</b>','marketing_consent'=>true,'suppressed'=>false],
    ['id'=>'3','first_name'=>'Withdrawn','marketing_consent'=>false,'suppressed'=>false],
    ['id'=>'4','first_name'=>'Suppressed','marketing_consent'=>true,'suppressed'=>true],
    ['id'=>'gid://shopify/Customer/5','first_name'=>'Foreign','marketing_consent'=>true,'suppressed'=>false]],
    'segments'=>[['name'=>'returning_customers','customer_ids'=>['1','2'],'description'=>'Observed repeat purchase history.']],
    'products'=>[['id'=>'101','title'=>'Synthetic Ceramic Cup','price'=>'24.00','currency'=>'USD','inventory'=>12,'available'=>true],
        ['id'=>'102','title'=>'Sold out','price'=>'9.00','currency'=>'USD','inventory'=>0,'available'=>true],
        ['id'=>'103','title'=>'Hidden','price'=>'9.00','currency'=>'USD','inventory'=>5,'available'=>false]]])];
$_SERVER['REQUEST_METHOD']='POST';$_GET['tab']='audience';
$_POST=['_wpnonce'=>'fixture-nonce','premium_command'=>'audience'];
ob_start();$dashboard->render();$audienceHtml=(string)ob_get_clean();unset($_GET['tab']);
$cached=$GLOBALS['premium_test_options'][Commands::AUDIENCE_CACHE] ?? null;
check(is_array($cached) && array_column($cached['customers'],'id')===['1','2'],'Audience cache kept non-consented, suppressed or foreign customers');
check(array_column($cached['products'],'id')===['101'],'Audience cache kept unavailable products');
check(!isset($cached['customers'][0]['email']) && str_contains($audienceHtml,'Last audience'),'Audience cache stored more than the draft form needs');
$_SERVER['REQUEST_METHOD']='GET';
$journeys=$renderTab('journeys');
check(str_contains($journeys,'name="premium_customer_ids[]" value="2"') && !str_contains($journeys,'value="1"'),'Locally suppressed customer offered in guided draft');
check(str_contains($journeys,'Opted &lt;b&gt;In&lt;/b&gt;') && str_contains($journeys,'name="premium_product_ids[]" value="101"'),'Guided draft audience not escaped or products missing');
foreach (array_keys(Commands::DRAFT_KINDS) as $kind) { check(str_contains($journeys,'value="'.$kind.'"'),'Campaign kind missing: '.$kind); }
$_SERVER['REQUEST_METHOD']='POST';$_GET['tab']='journeys';
$_POST=['_wpnonce'=>'fixture-nonce','premium_command'=>'draft-simple','premium_kind'=>'cross_sell','premium_objective'=>'  Recommend the cup to returning customers. ',
    'premium_customer_ids'=>['2','2'],'premium_product_ids'=>['101'],'premium_scheduled_at'=>'2026-12-24T09:30'];
$transport->calls=[];ob_start();$dashboard->render();$guidedHtml=(string)ob_get_clean();unset($_GET['tab']);
$draftCalls=array_values(array_filter($transport->calls,fn($call)=>$call['method']==='POST' && str_ends_with($call['url'],'/campaigns')));
check(count($draftCalls)===1 && !str_contains($guidedHtml,'notice-error'),'Guided draft was not submitted');
$guided=json_decode($draftCalls[0]['body']);
check($guided->brief->kind==='cross_sell' && $guided->brief->objective==='Recommend the cup to returning customers.' && $guided->brief->segment==='operator_selection','Guided brief not mapped');
check($guided->customer_ids===['2'] && $guided->brief->product_ids===['101'],'Guided ids not canonical and unique');
check($guided->brief->verified_facts instanceof stdClass && $guided->scheduled_at==='2026-12-24T09:30:00Z','Guided facts or schedule wrong');
$base=['kind'=>'newsletter','objective'=>'Share approved store news.','customer_ids'=>['2'],'product_ids'=>[]];
check(Commands::guidedDraft($base)['customer_ids']===['2'] && !isset(Commands::guidedDraft($base)['scheduled_at']),'Minimal guided draft rejected');
rejects(fn()=>Commands::guidedDraft(['kind'=>'coupon_blast']+$base),'Unknown campaign kind accepted');
rejects(fn()=>Commands::guidedDraft(['objective'=>"  \n "]+$base),'Empty objective accepted');
rejects(fn()=>Commands::guidedDraft(['objective'=>str_repeat('x',2001)]+$base),'Objective over 2000 characters accepted');
rejects(fn()=>Commands::guidedDraft(['customer_ids'=>[]]+$base),'Draft without customers accepted');
rejects(fn()=>Commands::guidedDraft(['customer_ids'=>['1']]+$base),'Locally suppressed customer accepted');
rejects(fn()=>Commands::guidedDraft(['customer_ids'=>['99']]+$base),'Unknown WordPress user accepted');
rejects(fn()=>Commands::guidedDraft(['customer_ids'=>['gid://shopify/Customer/2']]+$base),'Non-integer customer id accepted');
rejects(fn()=>Commands::guidedDraft(['customer_ids'=>['02']]+$base),'Non-canonical customer id accepted');
rejects(fn()=>Commands::guidedDraft(['customer_ids'=>array_map('strval',range(1,1001))]+$base),'More than 1000 customers accepted');
rejects(fn()=>Commands::guidedDraft(['product_ids'=>['999']]+$base),'Unknown WooCommerce product accepted');
rejects(fn()=>Commands::guidedDraft(['product_ids'=>'101']+$base),'Product id string instead of list accepted');
rejects(fn()=>Commands::guidedDraft(['scheduled_at'=>'2026-02-30T10:00']+$base),'Impossible schedule accepted');
$GLOBALS['premium_test_meta'][2]['agency_email_marketing_consent']='no';
rejects(fn()=>Commands::guidedDraft($base),'Customer who withdrew consent accepted');
check(!str_contains($renderTab('journeys'),'name="premium_customer_ids[]" value="2"'),'Withdrawn customer still offered from cached audience');
unset($GLOBALS['premium_test_meta'][2]['agency_email_marketing_consent']);
$_SERVER['REQUEST_METHOD']='POST';$_POST['premium_customer_ids']=['99'];$transport->calls=[];
ob_start();$dashboard->render();$rejectedHtml=(string)ob_get_clean();
check(str_contains($rejectedHtml,'does not exist') && count(array_filter($transport->calls,fn($call)=>$call['method']==='POST'))===0,'Invalid guided draft reached the premium service');
$GLOBALS['premium_test_role']='staff';$_POST['premium_customer_ids']=['2'];$transport->calls=[];
ob_start();$dashboard->render();ob_end_clean();
check(count(array_filter($transport->calls,fn($call)=>str_ends_with($call['url'],'/campaigns')))===1,'Marketing staff could not create a guided draft');
$_POST['_wpnonce']='bad';$transport->calls=[];
ob_start();$dashboard->render();ob_end_clean();
check(count(array_filter($transport->calls,fn($call)=>$call['method']==='POST'))===0,'Guided draft accepted an invalid nonce');
$_SERVER['REQUEST_METHOD']='GET';
check(str_contains($renderTab('settings'),'An administrator manages') && !str_contains($renderTab('privacy'),'Erase this customer'),'Staff saw owner-only tasks');
$GLOBALS['premium_test_role']='owner';
$_SERVER['REQUEST_METHOD']='POST';$_POST=['_wpnonce'=>'fixture-nonce','premium_command'=>'erase','premium_payload'=>'{"customer_id":"2","confirm":"2"}'];
ob_start();$dashboard->render();ob_end_clean();
check(!isset($GLOBALS['premium_test_options'][Commands::AUDIENCE_CACHE]),'Privacy erasure kept the cached audience');
Commands::cacheAudience(['customers'=>[['id'=>'2','first_name'=>'Old','marketing_consent'=>true,'suppressed'=>false]]],time()-Commands::AUDIENCE_TTL-1);
check(Commands::cachedAudience()===null,'Stale audience used for a draft');
$dashboard->register(); Commands::cacheAudience(['customers'=>[]]);
foreach ($GLOBALS['premium_test_hooks']['wp_privacy_personal_data_erased'] ?? [] as $callback) { $callback(); }
check(!isset($GLOBALS['premium_test_options'][Commands::AUDIENCE_CACHE]),'WordPress privacy erasure kept the cached audience');
$_SERVER['REQUEST_METHOD']='GET';
$GLOBALS['premium_test_role']='visitor';rejects(fn()=>$dashboard->render(),'Visitor viewed dashboard');
echo "$checks premium integration checks passed\n";
