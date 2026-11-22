<?php

declare(strict_types=1);
// Synthetic WordPress/WooCommerce boundaries; never loaded by the module entry.
namespace {
    if (!defined('ABSPATH')) { define('ABSPATH','/synthetic-wordpress/'); }
    $GLOBALS['premium_test_options'] ??= [];
    $GLOBALS['premium_test_role'] ??= 'owner';
    $GLOBALS['premium_test_nonce'] ??= 'fixture-nonce';
    $GLOBALS['premium_test_now'] ??= strtotime('2026-11-20T12:05:00Z');
    $GLOBALS['premium_test_meta'] ??= [1=>['agency_email_marketing_consent'=>'yes','agency_email_consent_updated_at'=>strtotime('2026-11-01T00:00:00Z')],2=>[],3=>['agency_email_marketing_consent'=>'no']];
    $GLOBALS['premium_test_hooks'] ??= [];
    $GLOBALS['premium_test_config'] ??= ['enabled'=>true,'service_url'=>'https://premium.example.test','tenant_id'=>'wp-demo','operator_token'=>'fixture-operator-token-32-bytes-long','snapshot_token'=>'fixture-independent-snapshot-token-at-least-32-bytes','complete_email_ledger'=>true,'record_limit'=>5000,'history_days'=>180,'tracking_state'=>'enabled'];
    function agency_setting($module,$key,$default=null) { return $GLOBALS['premium_test_config'][$key] ?? $default; }
    function agency_config($module,$key,$default=null) { return agency_setting($module,$key,$default); }
    function agency_log(...$args) {}
    function get_option($key,$default=false) { return $GLOBALS['premium_test_options'][$key] ?? $default; }
    function update_option($key,$value,$autoload=null) { $GLOBALS['premium_test_options'][$key]=$value; return true; }
    function add_option($key,$value,$deprecated='',$autoload=null) { if (array_key_exists($key,$GLOBALS['premium_test_options'])) { return false; } $GLOBALS['premium_test_options'][$key]=$value; return true; }
    function delete_option($key) { unset($GLOBALS['premium_test_options'][$key]); return true; }
    function add_action($hook,$callback,$priority=10,$args=1) { $GLOBALS['premium_test_hooks'][$hook][]=$callback; }
    function add_filter(...$args) { add_action(...$args); }
    function wp_next_scheduled($hook) { return $GLOBALS['premium_test_scheduled'][$hook] ?? false; }
    function wp_schedule_event($at,$schedule,$hook) { $GLOBALS['premium_test_scheduled'][$hook]=$at; return true; }
    function wp_clear_scheduled_hook($hook) { unset($GLOBALS['premium_test_scheduled'][$hook]); }
    function register_rest_route($namespace,$path,$args) { $GLOBALS['premium_test_routes'][$namespace.$path]=$args; }
    function current_user_can($cap) { return $GLOBALS['premium_test_role']==='owner' || ($GLOBALS['premium_test_role']==='staff' && $cap==='manage_agency_marketing'); }
    function get_current_user_id() { return 42; }
    function wp_verify_nonce($value,$action) { return $value === $GLOBALS['premium_test_nonce'] && $action === 'agency_email_agent_premium'; }
    function wp_nonce_field($action) { echo '<input type="hidden" name="_wpnonce" value="'.esc_attr($GLOBALS['premium_test_nonce']).'">'; }
    function esc_html($value) { return htmlspecialchars((string)$value,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8'); }
    function esc_attr($value) { return esc_html($value); }
    function esc_textarea($value) { return esc_html($value); }
    function esc_url($value) { return esc_html($value); }
    function wp_unslash($value) { return stripslashes($value); }
    function wp_json_encode($value,$flags=0) { return json_encode($value,$flags|JSON_THROW_ON_ERROR); }
    function sanitize_text_field($value) { return strip_tags((string)$value); }
    function wp_die($message,$title='',$args=[]) { throw new RuntimeException((string)$message); }
    function rest_url($path='') { return 'https://wordpress.example.test/wp-json/'.$path; }
    function wp_date($format,$now=null) { return gmdate($format,$now ?? time()); }
    function add_management_page(...$args) { $GLOBALS['premium_test_menu']=$args; }
    class WP_REST_Request {
        public function __construct(private array $headers=[]) {}
        public function get_header($key) { return $this->headers[strtolower($key)] ?? ''; }
    }
    class WP_REST_Response {
        public function __construct(public mixed $data=null,public int $status=200,public array $headers=[]) {}
    }
    class PremiumFixtureUser {
        public function __construct(public int $ID,public string $user_email,public string $first_name) {}
    }
    function get_users($args=[]) { return array_slice([new PremiumFixtureUser(1,'consented@example.test','Consented'),new PremiumFixtureUser(2,'unknown@example.test','Unknown'),new PremiumFixtureUser(3,'withdrawn@example.test','Withdrawn')],0,$args['number'] ?? 100); }
    function get_user_by($field,$value) { foreach(get_users() as $user) { if (($field==='email' && $user->user_email===$value) || ($field==='id' && $user->ID===(int)$value)) { return $user; } } return false; }
    function get_user_meta($id,$key,$single=true) { return $GLOBALS['premium_test_meta'][(int)$id][$key] ?? ''; }
    function update_user_meta($id,$key,$value) { $GLOBALS['premium_test_meta'][(int)$id][$key]=$value; }
    function get_woocommerce_currency() { return 'USD'; }
    function wp_get_post_terms(...$args) { return ['drinkware']; }
    class PremiumFixtureProduct {
        public function __construct(private int $id) {}
        public function is_type($type) { return false; }
        public function get_id() { return $this->id; }
        public function get_price() { return $this->id===101 ? '24.00' : '36.00'; }
        public function get_stock_quantity() { return $this->id===101 ? 12 : null; }
        public function get_name() { return $this->id===101 ? 'Synthetic Ceramic Cup' : 'Synthetic Gift Set'; }
        public function get_permalink() { return 'https://wordpress.example.test/products/'.$this->id; }
        public function is_purchasable() { return true; }
        public function is_in_stock() { return true; }
        public function get_meta($key,$single=true) { return $key==='agency_email_premium_replenishment_days' ? '30' : ''; }
    }
    function wc_get_products($args=[]) { return [new PremiumFixtureProduct(101),new PremiumFixtureProduct(102)]; }
    function wc_get_product($id) { return in_array((int)$id,[101,102],true) ? new PremiumFixtureProduct((int)$id) : false; }
    class PremiumFixtureOrder {
        public function get_id() { return 501; }
        public function get_customer_id() { return 1; }
        public function get_date_created() { return new DateTimeImmutable('2026-11-19T10:00:00Z'); }
        public function get_items() { return [new class { public function get_variation_id(){return 0;} public function get_product_id(){return 101;} }]; }
        public function get_status() { return 'completed'; }
        public function is_paid() { return true; }
        public function get_total() { return '24.00'; }
        public function get_total_refunded() { return '0.00'; }
        public function get_discount_total() { return '0.00'; }
        public function get_currency() { return 'USD'; }
    }
    function wc_get_orders($args=[]) { return [new PremiumFixtureOrder()]; }
}
namespace Agency\Modules\EmailAgentPremium {
    require_once __DIR__.'/../src/premium-wordpress-plugin.php';
    require_once __DIR__.'/../../marketing-data/tests/in-memory-marketing-history-repository.php';
    final class FixturePremiumTransport implements PremiumHttpTransport {
        public array $calls=[];
        public array $responses=[];
        public ?string $failOperation=null;
        public function request(string $method,string $url,array $headers,?string $body): array {
            $path=parse_url($url,PHP_URL_PATH); $operation=basename($path);
            $this->calls[]=['method'=>$method,'url'=>$url,'headers'=>$headers,'body'=>$body];
            if ($this->failOperation===$operation) { throw new \RuntimeException('Synthetic network timeout'); }
            if (isset($this->responses[$operation])) { return $this->responses[$operation]; }
            $result=match($operation) {
                'sync-state'=>['suppressions'=>[],'messages'=>[],'events'=>[]],
                'run'=>['status'=>'completed','report_id'=>'weekly-fixture'],
                'settings'=>['settings'=>['live_sending'=>false,'timezone'=>'UTC','approved_facts'=>(object)[]],'revision'=>'fixture-revision'],
                'audience'=>['customers'=>[['id'=>'1','first_name'=>'Consented','marketing_consent'=>true,'suppressed'=>false]],'segments'=>[['name'=>'returning_customers','customer_ids'=>['1'],'description'=>'Observed repeat purchase history.']],'recommendations'=>['1'=>['101']],'products'=>[['id'=>'101','title'=>'Synthetic Ceramic Cup','price'=>'24.00','currency'=>'USD','inventory'=>12]],'limitations'=>['Synthetic fixture; no live store accessed.']],
                'preview'=>['html'=>'<!doctype html><h1>Synthetic campaign preview</h1><p>Verified product information.</p>','text'=>'Synthetic campaign preview','subject'=>'Synthetic campaign'],
                'dashboard'=>['operations'=>['outbox'=>['pending'=>2,'accepted'=>5],'drafts'=>2,'pending_approvals'=>1,'ai_usage'=>[]],
                    'reports'=>[['id'=>'weekly-fixture','cadence'=>'weekly','period'=>['start'=>'2026-11-13T00:00:00Z','end'=>'2026-11-20T00:00:00Z']]],
                    'campaigns'=>[['id'=>'campaign-fixture','subject'=>'Synthetic product newsletter','status'=>'draft','scheduled_at'=>'2026-11-21T12:00:00Z']],
                    'experiments'=>[['experiment_id'=>'subject-test','status'=>'prepared','spec_digest'=>'fixture-digest']],
                    'latest_report'=>['analysis'=>['metrics'=>['sent'=>24,'delivered'=>22,'click_rate'=>0.12,'attributed_revenue'=>'48.00','reading_duration'=>null],
                        'limitations'=>['Observed opens are privacy affected; attributed revenue is not incremental revenue.']],
                        'insights'=>['summary'=>'Synthetic weekly report: delivery remains stable; review the next campaign experiment.','next_actions'=>['Test the approved subject variant against a control group.']]]],
                default=>['status'=>'completed','id'=>'campaign-fixture']};
            return ['status'=>200,'body'=>json_encode($result,JSON_THROW_ON_ERROR)];
        }
    }
    function fixtureRecords(): \MarketingTestStore {
        $records=new \MarketingTestStore();
        $records->saveRecord('email:message-1','email','1',['id'=>'message-1','customerId'=>'1','workflowId'=>'welcome-v1','revision'=>'published-v1','sentAt'=>strtotime('2026-11-19T08:00:00Z')*1000,'providerId'=>'provider-1','legalClass'=>'commercial','html'=>'SECRET EMAIL BODY','text'=>'PRIVATE TEXT','to'=>'consented@example.test']);
        foreach (['delivered','delivery_delayed','suppressed'] as $index=>$kind) {
            $records->saveRecord('event-'.$index,'event','message-1',['id'=>'event-'.$index,'messageId'=>'message-1','type'=>$kind,'at'=>strtotime('2026-11-19T09:00:00Z')*1000]);
        }
        $records->saveRecord('email:premium:remote','email','1',['id'=>'premium:remote','customerId'=>'1','origin'=>'email_agent_premium','sentAt'=>strtotime('2026-11-19T08:00:00Z')*1000]);
        return $records;
    }
}
