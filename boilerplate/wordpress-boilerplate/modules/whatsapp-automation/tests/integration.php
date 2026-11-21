<?php
/** Run only in an isolated, disposable WordPress database using the test Meta HTTP boundary. */
declare(strict_types=1);
use Agency\Modules\WhatsAppAutomation\{Store,Service,Provider,Engine,Admin,Plugin};
if (!defined('AGENCY_WHATSAPP_ISOLATED_TEST') || AGENCY_WHATSAPP_ISOLATED_TEST !== true || !defined('ABSPATH') || !str_contains(home_url(), '127.0.0.1:8899')) { throw new RuntimeException('Use the isolated local WhatsApp test site only'); }
$GLOBALS['wa_checks'] = 0;
function wa_check(bool $value, string $message): void { $GLOBALS['wa_checks']++; if (!$value) { throw new RuntimeException($message); } }
global $wpdb;
$wpdb->query('DELETE FROM ' . $wpdb->prefix . 'agency_whatsapp');
$store = new Store(); $service = new Service($store); $store->install();
$bundle = json_decode(file_get_contents(__DIR__ . '/fixture.json'), true, 512, JSON_THROW_ON_ERROR);
$draft = $service->saveDraft($bundle, $store->get('draft')['etag'] ?? '');
$revision = $service->publish($draft['etag']);
$c = ['appId'=>'111111','wabaId'=>'222222','phoneId'=>'333333','apiVersion'=>'v27.0','token'=>'TEST_TOKEN_NO_REAL_CREDENTIALS_123','appSecret'=>str_repeat('a',32),'verifyToken'=>'local-verify-token'];
$service->saveConnection($c, 30);
$connection=$store->get('connection');
wa_check(!str_contains($connection['credentials'],$c['token']),'Credentials encrypted');
wa_check(Provider::decrypt($connection['credentials'])===$c,'Credentials decrypt');
wa_check(Provider::verify($c)==='+1 555 000 1111','Actual provider adapter uses verified mocked Meta HTTP');
$connection['verifiedAt']=Engine::now();$connection['subscribedAt']=Engine::now();$connection['webhookVerifiedAt']=Engine::now();$store->put('connection','connection','',$connection);
$secureUrl=static fn($url)=>str_replace('http://','https://',$url);
add_filter('rest_url',$secureUrl);
$service->activate(true);
remove_filter('rest_url',$secureUrl);
$contact='IN.LocalTestUser';
$event=static function(string $id,string $text='Hello')use($c,$contact):array{
    $value=['messaging_product'=>'whatsapp','metadata'=>['phone_number_id'=>$c['phoneId']],'messages'=>[['id'=>$id,'from_user_id'=>$contact,'timestamp'=>(string)time(),'type'=>'text','text'=>['body'=>$text]]]];
    return ['object'=>'whatsapp_business_account','entry'=>[['id'=>$c['wabaId'],'changes'=>[['field'=>'messages','value'=>$value]]]]];
};
$body=$event('integration-first');
wa_check($service->ingest($body,$c)===1,'Inbound persists');
wa_check($service->ingest($body,$c)===0,'Inbound deduplicates');
$work=$service->work();
wa_check($work['accepted']===1,'Actual service and durable queue accept one mocked send');
$id=Service::conversationId($contact,$c['wabaId'].':'.$c['phoneId']);
$chat=$store->get($id);
wa_check($chat['revision']===$revision['id'],'Published revision pinned');
wa_check(count($store->rows('message',$id))===2,'Customer and bot history persisted');
$service->chatAction($id,'takeover','1');
$service->ingest($event('integration-followup','Can a person help?'),$c);
wa_check($service->work()['accepted']===0,'No bot reply during human ownership');
$service->chatAction($id,'reply','1','A human can help you.');
$service->chatAction($id,'resolve','1','Resolved in the local test');
wa_check($service->work()['accepted']===1,'Human reply uses durable outbox');
$messages=$store->rows('message',$id);
wa_check(count(array_filter($messages,static fn($r)=>$r['value']['actor']==='human'))===1,'Human message retained');
wa_check(count(array_filter($store->rows('query',$id),static fn($r)=>$r['value']['status']==='open'))===0,'Resolving updates open queries');
$edited=$draft['bundle'];foreach($edited['messages']as&$m){if($m['id']==='main'&&$m['locale']==='en')$m['body']='Changed by the client in the integration test';}unset($m);
$nextDraft=$service->saveDraft($edited,$draft['etag']);$nextRevision=$service->publish($nextDraft['etag']);
$service->ingest($event('integration-reopen'),$c);$service->work();
wa_check($store->get($id)['revision']===$nextRevision['id'],'Reopened session uses new published version');
$rows=$store->rows('message',$id);wa_check(count(array_filter($rows,static fn($r)=>$r['value']['body']==='Changed by the client in the integration test'))===1,'Edited copy reaches real PHP runtime');
$service->ingest($event('integration-stop','STOP'),$c);$service->work();wa_check($store->get($id)['status']==='suppressed','STOP is stored');
try{$service->chatAction($id,'resume','1');throw new RuntimeException('Suppressed contact resumed');}catch(RuntimeException $e){wa_check(str_contains($e->getMessage(),'Opted-out'),'Suppression cannot be bypassed');}
$service->erase($id);wa_check($store->get($id)===null && !$store->rows('message',$id),'Erasure clears history');
wa_check($service->ingest($body,$c)===0,'Content-free tombstone prevents retry replay after erasure');
$plugin=new Plugin($service);
$request=new WP_REST_Request('POST',Plugin::ROUTE);$raw=wp_json_encode($event('signed-http'));$request->set_body($raw);$request->set_header('x-hub-signature-256','sha256='.hash_hmac('sha256',$raw,$c['appSecret']));
wa_check($plugin->webhookPermission($request),'Positive webhook permission');
$request->set_header('x-hub-signature-256','sha256='.str_repeat('0',64));wa_check(!$plugin->webhookPermission($request),'Negative webhook permission');
wp_set_current_user(0);wa_check(!Admin::allowed(),'Unauthenticated admin rejected');
$admin=get_user_by('login','wa_test_admin');wp_set_current_user($admin->ID);wa_check(Admin::allowed(),'Administrator authorized');
$subscriber=wp_insert_user(['user_login'=>'wa_test_subscriber','user_pass'=>'LocalSubscriber123!','role'=>'subscriber']);if(is_wp_error($subscriber))$subscriber=get_user_by('login','wa_test_subscriber')->ID;
wp_set_current_user($subscriber);wa_check(!Admin::allowed(),'Subscriber rejected');
wp_set_current_user($admin->ID);
echo 'WordPress integration: ' . $GLOBALS['wa_checks'] . " persistence, queue, editing and permission assertions passed\n";
