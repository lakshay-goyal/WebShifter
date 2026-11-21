<?php
declare(strict_types=1);
require __DIR__ . '/runtime.php';
use Agency\Modules\EmailAutomation\EditorModel;
use Agency\Modules\EmailAutomation\EditorService;
use Agency\Modules\EmailAutomation\EditorAdmin;
use Agency\Modules\EmailAutomation\Plugin;
function current_user_can($cap) {
    return $GLOBALS['owner']??true;
}
function wp_die($message,$title='', $args=[]) {
    throw new RuntimeException('HTTP '.($args['response']??403));
}
function check_admin_referer($action) {
    throw new RuntimeException('Invalid nonce');
}
function wp_cache_delete(...$args) {
}
function add_filter(...$args) {
}
function remove_filter(...$args) {
}
$options=[];
$scheduled=[];
$sent=[];
$current=1;
$meta[1]['agency_email_marketing_consent']='yes';
$meta[1]['agency_email_suppressed']='no';
$source=['schema'=>'agency-email-bundle/v1','workflows'=>[$workflow],'emails'=>['hello'=>$email]];
$source['workflows'][0]['trigger']['event']='customer.login';
$service=new EditorService();
$s=$service->import(0,$source,false);
$doc=$s['document'];
$doc['delivery']=['storeName'=>'Merchant store','storeUrl'=>'https://store.example.org','fromName'=>'Merchant sender','fromAddress'=>'sender@example.org','replyTo'=>'reply@example.org','postalAddress'=>'Synthetic merchant address','preferencesUrl'=>'https://store.example.org/account','inactivitySeconds'=>900];
$doc['templates']['hello']['mode']='designer';
$doc['templates']['hello']['subject']='Merchant subject';
$doc['templates']['hello']['design']['accent']='#772244';
$doc['templates']['hello']['blocks']=[['id'=>'headline','type'=>'heading','text'=>'Hello {{ customer.first_name | default: "there" }}'],['id'=>'message','type'=>'paragraph','text'=>'Edited merchant body'],['id'=>'button','type'=>'button','text'=>'Visit','url'=>'{{ store.url | url }}']];
$s=$service->save($s['version'],$doc);
check($service->state()['document']['templates']['hello']['subject']==='Merchant subject','editor save and reload preserve merchant changes');
try {
    $service->save(0,$doc);
    check(false,'stale save');
}
catch(RuntimeException $e) {
    check(str_contains($e->getMessage(),'another tab'),'stale editor saves are rejected');
}
$s=$service->publish($s['version']);
check($s['active']===false&&count($s['history'])===1,'publication creates history and pauses sending');
$revision=$s['publishedRevision'];
$s=$service->activate(true,$s['version']);
$plugin=new Plugin(new \Agency\Modules\MarketingData\Ledger(new \MarketingTestStore()));
$plugin->onLogin('buyer',new WP_User(1));
$job=$scheduled[0]['job'];
$changed=$s['document'];
$changed['templates']['hello']['subject']='Second subject';
$s=$service->save($s['version'],$changed);
check($service->state()['publishedRevision']===$revision,'saving drafts does not replace the live revision');
$s=$service->publish($s['version']);
$plugin->run($job);
check(!$sent,'old queued versions cannot send after publication');
$s=$service->restore($s['version'],$revision);
check($s['document']['templates']['hello']['subject']==='Merchant subject','published versions restore into the draft');
check($s['active']===false,'restore never activates sending');
$changed=$s['document'];
$changed['flows'][0]['trigger']='order.placed';
$s=$service->save($s['version'],$changed);
$s=$service->publish($s['version']);
$s=$service->activate(true,$s['version']);
$scheduled=[];
$plugin=new Plugin(new \Agency\Modules\MarketingData\Ledger(new \MarketingTestStore()));
$plugin->onCustomEvent('order.placed',1,'order:42',['order.id'=>'42']);
check(count($scheduled)===1,'edited trigger enrolls through the actual runtime');
$plugin->run($scheduled[0]['job']);
check(count($sent)===1&&str_contains($sent[0][2],'Edited merchant body')&&str_contains($sent[0][2],'#772244')&&str_contains($sent[0][2],'Synthetic merchant address'),'published content, design and sender values propagate to actual mail rendering');
foreach(array_keys($options) as $key)if(str_starts_with($key,'agency_email_step_'))unset($options[$key]);
$sent=[];$settings['disable_emails']=true;$plugin->run($scheduled[0]['job']);check(!$sent,'global Email Delivery disable switch stops marketing transport');unset($settings['disable_emails']);
try {
    $service->import($s['version'],$source,false);
    check(false,'import overwrite');
}
catch(RuntimeException $e) {
    check(str_contains($e->getMessage(),'preserved'),'agent imports cannot silently overwrite merchant drafts');
}
$bad=$s['document'];
$bad['templates']['hello']['mode']='html';
$bad['templates']['hello']['html'].='<script>alert(1)</script>';
try {
    EditorModel::compile($bad);
    check(false,'unsafe HTML');
}
catch(RuntimeException) {
    check(true,'active HTML is rejected');
}
$bad=$s['document'];
$bad['flows'][0]['steps']=[['id'=>'wait','type'=>'wait','seconds'=>0],...$bad['flows'][0]['steps']];
try {
    EditorModel::compile($bad);
    check(false,'bad wait');
}
catch(RuntimeException) {
    check(true,'invalid sequence waits are rejected');
}
$GLOBALS['owner']=false;
check(!EditorAdmin::allowed(),'non-administrators cannot use the editor');
try {
    (new EditorAdmin())->post();
    check(false,'non-owner post');
}
catch(RuntimeException $e) {
    check($e->getMessage()==='HTTP 403','unauthorized editor writes are denied');
}
$GLOBALS['owner']=true;
try {
    (new EditorAdmin())->post();
    check(false,'invalid nonce');
}
catch(RuntimeException $e) {
    check($e->getMessage()==='Invalid nonce','editor writes require a valid nonce');
}
$bad=EditorModel::fromBundle($source);
$bad['templates']['hello']['html'].='<a href="{{ customer.first_name }}">Unsafe</a>';
try {
    EditorModel::compile($bad);
    check(false,'unsafe variable URL');
}
catch(RuntimeException $e) {
    check(str_contains($e->getMessage(),'URL filter'),'URL placeholders require the URL filter');
}
$bad=EditorModel::fromBundle($source);
$bad['base']['workflows'][0]['variables'][]=['path'=>'cart.recovery_url','type'=>'url','required'=>true];
$bad['templates']['hello']['html'].='<a href="{{ cart.recovery_url | url }}">Cart</a>';
try {
    EditorModel::compile($bad);
    check(false,'incompatible variable');
}
catch(RuntimeException $e) {
    check(str_contains($e->getMessage(),'compatible trigger'),'templates cannot use another event scope');
}
