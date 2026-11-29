<?php

declare(strict_types=1);
// Tier-neutral email signals read by Email Agent Premium and captured on sites without email-automation.
// Run: php modules/marketing-data/tests/email-customer-signals-tests.php

$GLOBALS['meta'] = [];
$GLOBALS['actions'] = [];
$GLOBALS['filters'] = [];
$GLOBALS['settings'] = [];
function get_user_meta($id, $key, $single = true) { return $GLOBALS['meta'][$id][$key] ?? ''; }
function update_user_meta($id, $key, $value) { $GLOBALS['meta'][$id][$key] = $value; return true; }
function add_action($hook, $callback) { $GLOBALS['actions'][$hook][] = $callback; }
function add_filter($hook, $callback) { $GLOBALS['filters'][$hook][] = $callback; }
function apply_filters($hook, $value) { foreach ($GLOBALS['filters'][$hook] ?? [] as $callback) { $value = $callback($value); } return $value; }
function agency_setting($module, $key, $default = null) { return $GLOBALS['settings'][$module][$key] ?? $default; }

require_once __DIR__ . '/../src/email-customer-signals.php';
use Agency\Modules\MarketingData\EmailCustomerSignals as Signals;

$count = 0;
$check = static function (bool $condition, string $label) use (&$count): void {
    if (!$condition) {
        throw new RuntimeException('FAIL: ' . $label);
    }
    $count++;
};

$GLOBALS['meta'][7] = ['agency_email_marketing_consent' => 'yes', 'agency_email_consent_updated_at' => '1700000000', 'agency_email_suppressed' => 'yes',
    'agency_email_activity' => ['token' => 't1', 'time' => 1700000100, 'count' => 2, 'scope' => 'cart'], 'agency_email_ordered_at' => '1700000050'];
$check(Signals::marketingConsent(7) === 'yes' && Signals::consentUpdatedAt(7) === 1700000000 && Signals::isSuppressed(7), 'Consent and suppression read the original meta keys');
$check(Signals::latestActivity(7)['token'] === 't1' && Signals::lastOrderedAt(7) === 1700000050, 'Activity and last order read the original meta keys');
$check(Signals::latestActivity(8) === null, 'No activity without a token');
$check(Signals::inactivityDelaySeconds() === 3600, 'Inactivity delay defaults to one hour');
$GLOBALS['settings']['email-automation']['inactivity_delay_seconds'] = 900;
$check(Signals::inactivityDelaySeconds() === 900, 'Inactivity delay keeps the email-automation settings key');

add_filter('agency_email_storefront_signal_capture_owner', static fn () => 'email-automation');
Signals::registerStorefrontCaptureUnlessOwned();
$check($GLOBALS['actions'] === [], 'email-automation owns capture on one-time sites');
$GLOBALS['filters'] = [];
Signals::registerStorefrontCaptureUnlessOwned();
$check(isset($GLOBALS['actions']['woocommerce_init'], $GLOBALS['actions']['woocommerce_cart_updated'], $GLOBALS['actions']['woocommerce_save_account_details']), 'Engine-only sites register storefront consent and activity capture');

$order = new class {
    public function get_customer_id() { return 9; }
    public function get_meta($key, $single = true) { return $key === '_wc_other/agency/email-marketing-consent' ? '1' : ''; }
};
Signals::captureCheckoutOrder($order);
$check(Signals::marketingConsent(9) === 'yes' && Signals::lastOrderedAt(9) > 0, 'Block checkout opt-in records consent and order time');

echo "Email customer signals: {$count} assertions passed\n";
