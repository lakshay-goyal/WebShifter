<?php
declare(strict_types=1);
use Agency\Modules\WhatsAppAgentPremium\PremiumWordPressPluginFactory;
use Agency\Modules\WhatsAppAutomation\{WhatsAppConversationRecordRepository,WhatsAppConversationOrchestrator};
if (DB_NAME !== 'whatsapp_premium_bridge_test_20261122' || !str_contains(home_url(),'127.0.0.1:8899')) { throw new RuntimeException('Disposable database required'); }
function premiumRuntimeCheck(bool $condition,string $label):void { if (!$condition) { throw new RuntimeException($label); } echo "PASS: $label\n"; }
premiumRuntimeCheck(class_exists(PremiumWordPressPluginFactory::class),'Generated selected loader boots Premium module');
foreach(['API_URL'=>'https://premium.example.com','TENANT_ID'=>'client','VIEWER_TOKEN'=>str_repeat('v',40),'OPERATOR_TOKEN'=>str_repeat('o',40),'FEED_TOKEN'=>str_repeat('f',40)] as $key=>$value){putenv('AGENCY_WHATSAPP_AGENT_PREMIUM_'.$key.'='.$value);}
$store=new WhatsAppConversationRecordRepository();$store->ensureDatabaseTableExists();
$store->saveRecord('connection','connection','',['accountKey'=>'123:456']);
$store->saveRecord('conversation:abc','conversation','',['id'=>'conversation:abc','account'=>'123:456','phone'=>'919876543210','status'=>'human_active','lastCustomerAt'=>1769900000000]);
update_option('agency_whatsapp_premium_enabled',true,false);
$plugin=PremiumWordPressPluginFactory::createPlugin();
$good=new WP_REST_Request('GET','/agency-whatsapp-premium/v1/feed');$good->set_param('tenant_id','client');$good->set_header('authorization','Bearer '.str_repeat('f',40));
premiumRuntimeCheck($plugin->authorizeDataFeedRequest($good),'Correct feed token and tenant accepted');
$bad=clone $good;$bad->set_param('tenant_id','other');premiumRuntimeCheck(!$plugin->authorizeDataFeedRequest($bad),'Cross-tenant feed rejected');
$bad=clone $good;$bad->set_header('authorization','Bearer '.str_repeat('o',40));premiumRuntimeCheck(!$plugin->authorizeDataFeedRequest($bad),'Operator credential cannot substitute for independent feed token');
$feed=$plugin->serveDataFeedPage($good);premiumRuntimeCheck($feed->get_status()===200 && $feed->get_data()['records'][0]['value']->id==='conversation:abc','Actual WordPress repository exports expected conversation');
$bad=clone $good;$bad->set_param('cursor','99:0');premiumRuntimeCheck($plugin->serveDataFeedPage($bad)->get_status()===400,'Invalid page rejected');
add_filter('pre_wp_mail', static fn () => true); // Never send mail from the synthetic test site.
$product=new WC_Product_Simple();$product->set_name('Synthetic Premium Product');$product->set_regular_price('42');$product->set_status('publish');$productId=$product->save();
$order=wc_create_order();$order->add_product($product,1);$order->calculate_totals();$order->set_status('completed');$order->save();
$good->set_param('cursor','7:0');$products=$plugin->serveDataFeedPage($good)->get_data()['products'];premiumRuntimeCheck(in_array((string)$productId,array_column($products,'id'),true),'WooCommerce product facts use real CRUD records');
$good->set_param('cursor','8:0');$orders=$plugin->serveDataFeedPage($good)->get_data()['orders'];premiumRuntimeCheck(in_array((string)$order->get_id(),array_column($orders,'id'),true),'WooCommerce order evidence uses real CRUD records');
try{(new WhatsAppConversationOrchestrator($store))->queueReviewedWhatsAppTemplateCampaign('not-reviewed','test');throw new RuntimeException('Native marketing queue bypassed ownership');}catch(RuntimeException $e){premiumRuntimeCheck(str_contains($e->getMessage(),'Premium owns'),'Native marketing queue refuses Premium ownership');}
$admin=get_user_by('login','premium_test');wp_set_current_user($admin->ID);
ob_start();$plugin->renderAdminDashboard();$html=ob_get_clean();premiumRuntimeCheck(str_contains($html,'Weekly improvement report') && !str_contains($html,str_repeat('o',40)),'Admin dashboard renders Premium services without credentials');
file_put_contents('/tmp/whatsapp-premium-dashboard.html',$html);
update_option('agency_whatsapp_premium_enabled',false,false);premiumRuntimeCheck(!$plugin->authorizeDataFeedRequest($good),'Disabling connection revokes feed access');
wp_set_current_user(0);premiumRuntimeCheck(!current_user_can('manage_options'),'Anonymous user lacks Premium dashboard permission');
echo "Premium WordPress runtime verification complete\n";
