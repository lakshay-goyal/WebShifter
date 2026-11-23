<?php
/** Pure regression for authorization, validation, persistence and native authority. */
define('ABSPATH', '/fixture/');
class WP_Error { public function __construct(public string $code, ...$args) {} }
$options = []; $allowed = true; $events = [];
function current_user_can($capability) { return $GLOBALS['allowed']; }
function get_option($key, $default = false) { return $GLOBALS['options'][$key] ?? $default; }
function update_option($key, $value, $autoload = null) { $GLOBALS['options'][$key] = $value; return true; }
function do_action(...$args) { $GLOBALS['events'][] = $args; }
function sanitize_textarea_field($value) { return strip_tags($value); }
function wp_json_encode($value, $flags = 0) { return json_encode($value, $flags); }
function agency_manifest() { return ['modules' => ['core' => ['settings' => [
 'support_email' => ['type'=>'string','default'=>''], 'secret' => ['type'=>'string','default'=>'','sensitive'=>true],
 'enabled' => ['type'=>'boolean','default'=>true], 'limit' => ['type'=>'integer','default'=>10,'minimum'=>1,'maximum'=>100],
 'palette' => ['type'=>'string','default'=>'light','enum'=>['light','dark']],
]]]]; }
require dirname(__DIR__, 2) . '/modules/core/ClientSettings.php';
use Agency\Core\ClientSettings as Settings;
$check = static function ($condition, $message) { if (!$condition) throw new RuntimeException($message); };
$allowed = false;
$check(Settings::save('core', ['support_email'=>'test@example.test']) instanceof WP_Error, 'Unauthorized save must fail.');
$check($options === [], 'Unauthorized save must not persist.');
$allowed = true;
$check(Settings::save('core', ['secret'=>'no']) instanceof WP_Error, 'Sensitive settings must remain server-only.');
$check(Settings::save('core', ['support_email'=>'test@example.test','limit'=>200]) instanceof WP_Error, 'Range validation must fail atomically.');
$check($options === [], 'Invalid batch must not partially save.');
$check(is_array(Settings::save('core', ['support_email'=>'client@example.test','enabled'=>false,'limit'=>12,'palette'=>'dark'])), 'Valid save.');
$read = Settings::values('core', ['support_email'=>'old@example.test','enabled'=>true]);
$check($read['support_email']==='client@example.test' && $read['enabled']===false && $read['palette']==='dark', 'Saved values must reach consumer defaults.');
$check(Settings::hasOverride('core','enabled'), 'False is an explicit saved override.');
$check(Settings::save('core', ['limit'=>10], 'stale') instanceof WP_Error, 'Concurrent form must not overwrite.');
$options['blogname']='Merchant title';
$options['woocommerce_checkout_phone_field']='required';
$check(Settings::values('core', ['brand_name'=>'Source title'])['brand_name']==='Merchant title', 'Native site title wins.');
$check(Settings::values('commerce', ['checkout_phone_required'=>false])['checkout_phone_required']===true, 'Native checkout field wins.');
$check(is_array(Settings::save('core', ['enabled'=>null])), 'Reset supported.');
$check(!Settings::hasOverride('core','enabled'), 'Reset removes override.');
$check(count($events)===2, 'Only successful saves invalidate consumers.');
echo "15 client settings checks passed.\n";
