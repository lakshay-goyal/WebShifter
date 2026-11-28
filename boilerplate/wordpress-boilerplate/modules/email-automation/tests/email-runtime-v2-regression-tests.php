<?php

declare(strict_types=1);
// Runtime profile email/2 behaviour with WordPress/WooCommerce boundary doubles. No database, mail or network.
// Run: php modules/email-automation/tests/email-runtime-v2-regression-tests.php (includes the earlier suites).

require __DIR__ . '/email-editor-and-delivery-regression-tests.php';

use Agency\Modules\EmailAutomation\EmailAutomationWordPressPlugin;
use Agency\Modules\EmailAutomation\EmailMarketingWorkspaceRepository;
use Agency\Modules\EmailAutomation\EmailRuntimeSendPolicy;
use Agency\Modules\EmailAutomation\EmailWorkflowPackageValidator;
use Agency\Modules\EmailAutomation\EmailTemplateAndSequenceDraftCompiler;
use function Agency\Modules\EmailAutomation\get_email_runtime_settings;

final class TestItem
{
    public function __construct(private TestProduct $p, private int $q, private string $total)
    {
    }
    public function get_quantity() { return $this->q; }
    public function get_total() { return $this->total; }
    public function get_product() { return $this->p; }
    public function get_name() { return $this->p->get_name(); }
    public function get_product_id() { return $this->p->get_id(); }
    public function get_variation_id() { return 0; }
}
final class TestProduct
{
    public function __construct(public int $id, public string $name, public string $price, public bool $inStock = false)
    {
    }
    public function get_id() { return $this->id; }
    public function get_name() { return $this->name; }
    public function get_price() { return $this->price; }
    public function is_type($t) { return false; }
    public function is_in_stock() { return $this->inStock; }
    public function get_image_id() { return 0; }
    public function get_parent_id() { return 0; }
}
final class TestDate
{
    public function __construct(private int $t) {}
    public function format($f) { return gmdate($f, $this->t); }
    public function getTimestamp() { return $this->t; }
}
final class TestOrder
{
    public array $meta = [];
    public function __construct(public int $id, public int $customer, public string $email, public int $created, public array $items)
    {
    }
    public function get_id() { return $this->id; }
    public function get_customer_id() { return $this->customer; }
    public function get_billing_email() { return $this->email; }
    public function get_billing_first_name() { return 'Guest'; }
    public function get_order_number() { return '10' . $this->id; }
    public function get_view_order_url() { return 'https://store.example.test/account/view-order/' . $this->id; }
    public function get_checkout_order_received_url() { return 'https://store.example.test/checkout/order-received/' . $this->id; }
    public function get_total() { return '58.5'; }
    public function get_currency() { return 'EUR'; }
    public function get_date_created() { return new TestDate($this->created); }
    public function get_items() { return $this->items; }
    public function get_meta($k, $single = true) { return $this->meta[$k] ?? ''; }
}
final class TestRequest
{
    public function __construct(private array $p) {}
    public function get_param($k) { return $this->p[$k] ?? null; }
}
final class TestWpdb
{
    public string $options = 'wp_options';
    public function esc_like($s) { return addcslashes($s, '_%\\'); }
    public function prepare($q, ...$a) { return [$q, $a]; }
    public function get_col($prepared)
    {
        $prefix = stripslashes(rtrim($prepared[1][0], '%'));
        return array_values(array_filter(array_keys($GLOBALS['options']), fn ($k) => str_starts_with($k, $prefix)));
    }
}
$wpdb = new TestWpdb();
$products = [7 => new TestProduct(7, 'Linen Shirt', '29.5'), 8 => new TestProduct(8, 'Tea & "Biscuits"', '4')];
$orders = [];
$postMeta = [];
$http = [];
$users = [];
function wc_get_order($id) { return $GLOBALS['orders'][$id] ?? false; }
function wc_get_orders($q)
{
    $list = array_values(array_filter($GLOBALS['orders'], function ($o) use ($q) {
        if (isset($q['customer_id']) && $o->get_customer_id() !== $q['customer_id']) return false;
        if (isset($q['date_created']) && str_contains((string) $q['date_created'], '...')) {
            [$a, $b] = explode('...', $q['date_created']);
            return $o->created >= (int) $a && $o->created <= (int) $b;
        }
        if (isset($q['date_created']) && str_starts_with((string) $q['date_created'], '>=')) return $o->created >= (int) substr($q['date_created'], 2);
        return true;
    }));
    usort($list, fn ($a, $b) => $b->created <=> $a->created);
    $list = array_slice($list, 0, $q['limit'] ?? 10);
    return ($q['return'] ?? '') === 'ids' ? array_map(fn ($o) => $o->get_id(), $list) : $list;
}
function wc_get_product($id) { return $GLOBALS['products'][$id] ?? false; }
function get_permalink($id) { return 'https://store.example.test/p/' . $id; }
function get_post_meta($id, $k, $s = true) { return $GLOBALS['postMeta'][$id][$k] ?? ''; }
function update_post_meta($id, $k, $v) { $GLOBALS['postMeta'][$id][$k] = $v; return true; }
function delete_post_meta($id, $k) { unset($GLOBALS['postMeta'][$id][$k]); return true; }
function absint($v) { return abs((int) $v); }
function wp_json_encode($v, $f = 0) { return json_encode($v, $f); }
function is_wp_error($v) { return false; }
function wp_remote_post($url, $args) { $GLOBALS['http'][] = $args; return array_shift($GLOBALS['httpQueue']); }
function wp_remote_retrieve_response_code($r) { return $r['code']; }
function wp_remote_retrieve_body($r) { return $r['body'] ?? ''; }
function wp_remote_retrieve_header($r, $h) { return $r['headers'][$h] ?? ''; }
function get_users($q) { return array_keys(array_filter($GLOBALS['meta'], fn ($m) => isset($m['birth_date']) && str_ends_with($m['birth_date'], $q['meta_value']))); }
function wp_timezone_string() { return 'UTC'; }

$delivery = ['storeName' => 'Merchant store', 'storeUrl' => 'https://store.example.test', 'fromName' => 'Merchant', 'fromAddress' => 'sender@example.org', 'replyTo' => 'reply@example.org', 'postalAddress' => '1 Test Street', 'preferencesUrl' => 'https://store.example.test/account', 'inactivitySeconds' => 900];
$footer = '<p>{{ store.postal_address }}</p><a href="{{ unsubscribe_url | url }}">Unsubscribe</a><a href="{{ preferences_url | url }}">Preferences</a>';
$wf = function (string $id, string $event, array $extra = [], array $vars = []) {
    $scope = EmailWorkflowPackageValidator::triggerScope($event);
    $class = $extra['legal_class'] ?? 'commercial';
    return array_merge(['schema' => 'urn:emailkit:workflow', 'schema_version' => '1-0-0', 'status' => 'validated', 'workflow_id' => $id, 'trigger' => ['event' => $event], 'legal_class' => $class,
        'guard' => ['all' => $class === 'commercial' ? [['fact' => 'consent.marketing_email', 'op' => 'eq', 'value' => true]] : [['fact' => 'recipient.suppressed', 'op' => 'eq', 'value' => false]]],
        'entry' => ['dedupe_key' => "$scope.id", 'reentry' => ['policy' => 'once_per_subject', 'scope' => 'subject']],
        'variables' => array_merge(array_map(fn ($p) => ['path' => $p, 'required' => true], ['store.postal_address', 'unsubscribe_url', 'preferences_url']), [['path' => 'customer.first_name', 'fallback' => 'there']], $vars),
        'start_at' => 'send', 'steps' => [['id' => 'send', 'type' => 'send_email', 'email_id' => "em_$id", 'next' => 'end'], ['id' => 'end', 'type' => 'exit']]], $extra);
};
$publish = function (array $workflows, array $emails, string $id = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa') use ($delivery) {
    $bundle = EmailWorkflowPackageValidator::validateEmailAutomationRuntimePackage(['schema' => 'agency-email-bundle/v1', 'workflows' => $workflows, 'emails' => $emails, 'delivery' => $delivery]);
    $GLOBALS['options'][EmailMarketingWorkspaceRepository::KEY] = ['version' => 1, 'draft' => EmailTemplateAndSequenceDraftCompiler::empty(), 'published' => ['id' => $id, 'bundle' => $bundle], 'active' => true, 'history' => [], 'pausedLegacy' => true];
    $GLOBALS['options']['agency_email_revision_' . $id] = ['id' => $id, 'bundle' => $bundle];
};
$reset = function () {
    foreach (array_keys($GLOBALS['options']) as $k) {
        if (!str_starts_with($k, 'agency_email_revision_') && $k !== EmailMarketingWorkspaceRepository::KEY) unset($GLOBALS['options'][$k]);
    }
    $GLOBALS['scheduled'] = [];
    $GLOBALS['sent'] = [];
    $GLOBALS['http'] = [];
};
$newPlugin = fn () => new EmailAutomationWordPressPlugin(new \Agency\Modules\MarketingData\EmailMessageHistoryLedger(new \MarketingTestStore()));
$settings['package_path'] = '';
$meta[1]['agency_email_marketing_consent'] = 'yes';
$meta[1]['agency_email_suppressed'] = 'no';

// --- Validator v2 ----------------------------------------------------------------------------------------------
$emailBody = fn (string $body) => ['subject' => 'Hello {{ customer.first_name | default: "there" }}', 'html' => $body . $footer, 'text' => strip_tags($body)];
$accept = function (array $w, array $emails, string $label) {
    try {
        EmailWorkflowPackageValidator::validateEmailAutomationRuntimePackage(['schema' => 'agency-email-bundle/v1', 'workflows' => [$w], 'emails' => $emails]);
        check(true, $label);
    } catch (\Throwable $e) {
        check(false, $label . ' (' . $e->getMessage() . ')');
    }
};
$reject = function (array $w, array $emails, string $label, array $bundleExtra = []) {
    try {
        EmailWorkflowPackageValidator::validateEmailAutomationRuntimePackage(['schema' => 'agency-email-bundle/v1', 'workflows' => [$w], 'emails' => $emails] + $bundleExtra);
        check(false, $label);
    } catch (\RuntimeException) {
        check(true, $label);
    }
};
$loop = '{% for item in order.line_items limit:3 %}<p>{{ item.title }} {{ item.price | money }}</p>{% endfor %}<p>{{ order.created_at | date: "long" }}</p>';
$orderWf = $wf('ord', 'order.placed', ['frequency' => ['respect_global_cap' => true]], [['path' => 'order.line_items', 'type' => 'array', 'required' => true], ['path' => 'order.created_at', 'type' => 'date', 'required' => true]]);
$accept($orderWf, ['em_ord' => $emailBody($loop)], 'accepts order loop, money, date and respect_global_cap');
$reject($wf('cart', 'cart.abandoned', [], [['path' => 'order.line_items', 'type' => 'array']]), ['em_cart' => $emailBody('x')], 'rejects array variables outside the trigger scope');
$reject($wf('ord', 'order.placed'), ['em_ord' => $emailBody($loop)], 'rejects loops over undeclared lists');
$reject($wf('ord', 'order.placed'), ['em_ord' => $emailBody('{{ item.title }}')], 'rejects item fields outside loops');
$reject($wf('win', 'customer.inactive'), ['em_win' => $emailBody('Miss you')], 'customer.inactive requires inactive_days');
$accept($wf('win', 'customer.inactive', ['trigger' => ['event' => 'customer.inactive', 'derivation' => ['inactive_days' => 60, 'description' => 'win-back'], 'subject' => 'customer']], [['path' => 'customer.days_since_last_order']]), ['em_win' => $emailBody('Miss you {{ customer.days_since_last_order }}')], 'accepts customer.inactive with a bounded derivation');
$reject($wf('win', 'customer.inactive', ['trigger' => ['event' => 'customer.inactive', 'derivation' => ['inactive_days' => 20]]]), ['em_win' => $emailBody('x')], 'rejects inactive_days below 30');
$reject($wf('win', 'customer.unengaged', ['trigger' => ['event' => 'customer.unengaged', 'derivation' => ['inactive_days' => 60]]]), ['em_win' => $emailBody('x')], 'rejects a derivation field of another trigger');
$reject($wf('cart', 'cart.abandoned', ['trigger' => ['event' => 'cart.abandoned', 'derivation' => ['from' => 'cart.updated']]]), ['em_cart' => $emailBody('x')], 'cart derivation stays unsupported');
$reject($wf('ship', 'fulfillment.shipped', ['exit_conditions' => [['when' => ['event_occurred' => ['event' => 'order.placed', 'since' => 'trigger_time', 'match' => ['customer.id' => '$customer.id']]]]]]), ['em_ship' => $emailBody('x')], 'order exit only where the profile allows it');
$accept($wf('bis', 'inventory.back_in_stock', ['exit_conditions' => [['id' => 'order_placed', 'when' => ['event_occurred' => ['event' => 'order.placed', 'since' => 'trigger_time', 'match' => ['customer.id' => '$customer.id']]]]]], [['path' => 'inventory.product_url', 'required' => true]]), ['em_bis' => $emailBody('<a href="{{ inventory.product_url | url }}">Back</a>')], 'accepts back-in-stock with an order exit');
$reject($wf('bis', 'inventory.back_in_stock', ['legal_class' => 'transactional']), ['em_bis' => $emailBody('x')], 'back-in-stock must be commercial');
$reject($wf('x', 'price.dropped'), ['em_x' => $emailBody('x')], 'rejects catalogue events the runtime cannot run');
$reject($orderWf, ['em_ord' => $emailBody($loop)], 'rejects an unknown meta runtime profile', ['meta' => ['runtime_profile' => 'email/9']]);
$reject($orderWf, ['em_ord' => $emailBody($loop)], 'rejects a malformed package revision', ['meta' => ['package_revision' => 'md5:abc']]);
try {
    EmailWorkflowPackageValidator::validateEmailAutomationRuntimePackage(['schema' => 'agency-email-bundle/v1', 'workflows' => [$orderWf], 'emails' => ['em_ord' => $emailBody($loop)], 'meta' => ['tenant' => 'client-a', 'package_revision' => 'sha256:' . str_repeat('a', 64), 'agent' => ['name' => 'email_agent', 'version' => '1.1.0'], 'generated_at' => '2026-11-28T10:00:00Z', 'runtime_profile' => 'email/2']]);
    check(true, 'accepts bundles with meta');
} catch (\Throwable $e) {
    check(false, 'accepts bundles with meta: ' . $e->getMessage());
}
$settings['timezone'] = 'Europe/Berlin';
$settings['global_cap_count'] = '99';
$s = get_email_runtime_settings();
check($s['timezone'] === 'Europe/Berlin' && $s['global_cap_count'] === 0 && $s['global_cap_days'] === 7 && $s['quiet_hours_start'] === '', 'runtime settings boundary validates and defaults');
unset($settings['timezone'], $settings['global_cap_count']);

// --- Send policy -----------------------------------------------------------------------------------------------
$q = ['timezone' => 'America/New_York', 'quiet_hours_start' => '21:00', 'quiet_hours_end' => '08:00'];
$late = strtotime('2026-11-28T03:30:00Z'); // 22:30 New York
check(EmailRuntimeSendPolicy::quietHoursEnd($late, $q) === strtotime('2026-11-28T13:00:00Z'), 'quiet hours crossing midnight defer to the next window end in the store timezone');
check(EmailRuntimeSendPolicy::quietHoursEnd(strtotime('2026-11-28T17:00:00Z'), $q) === null, 'no deferral outside quiet hours');
check(EmailRuntimeSendPolicy::capDeferralUntil(1000000, [999000, 999500], ['global_cap_count' => 2, 'global_cap_days' => 7]) === 999000 + 7 * 86400 + 1, 'cap defers until the oldest counted send leaves the window');
check(EmailRuntimeSendPolicy::retryDelaySeconds('120', 1, 0) === 120 && EmailRuntimeSendPolicy::retryDelaySeconds(null, 2, 0) === 120 && EmailRuntimeSendPolicy::retryDelaySeconds(gmdate('D, d M Y H:i:s \G\M\T', 1000 + 30), 1, 1000) === 30, 'Retry-After seconds and HTTP dates are honoured, else exponential');

// --- Runtime events --------------------------------------------------------------------------------------------
$welcome = $wf('welcome', 'customer.created');
$shipped = $wf('shipped', 'fulfillment.shipped', ['legal_class' => 'transactional', 'suppression' => ['states' => ['bounced']]], [['path' => 'fulfillment.order_number', 'required' => true], ['path' => 'fulfillment.tracking_number']]);
$publish([$welcome, $orderWf, $shipped], ['em_welcome' => $emailBody('<p>Welcome</p><a href="https://store.example.test/new?x=1">New</a>'), 'em_ord' => $emailBody($loop), 'em_shipped' => ['subject' => 'Shipped {{ fulfillment.order_number }}', 'html' => '<p>{{ fulfillment.tracking_number | default: "soon" }}</p>', 'text' => 'Shipped']]);
$reset();
$plugin = $newPlugin();
$plugin->enrollNewlyRegisteredCustomer(1);
$plugin->enrollNewlyRegisteredCustomer(1);
check(count($scheduled) === 1, 'user_register and woocommerce_created_customer enroll one signup once');
$plugin->processScheduledEmailSequenceStep($scheduled[0]['job']);
check(count($sent) === 1 && str_contains($sent[0][2], 'https://store.example.test/new?x=1&amp;utm_source=agency&amp;utm_medium=email&amp;utm_campaign=welcome&amp;utm_content=send&amp;amid='), 'store links are UTM- and amid-tagged at send time');

$reset();
$orders[50] = new TestOrder(50, 0, 'Guest@Example.org', time(), [new TestItem($products[7], 2, '59'), new TestItem($products[8], 1, '4')]);
$current = 0;
$plugin->captureVerifiedCustomerOrderEvent(50);
check(!$scheduled, 'guest commercial order without checkout consent does not enroll');
$_POST['agency_email_marketing_consent'] = 'yes';
$plugin->captureGuestCheckoutMarketingConsent($orders[50]);
unset($_POST['agency_email_marketing_consent']);
$plugin->captureVerifiedCustomerOrderEvent(50);
check(count($scheduled) === 1 && $scheduled[0]['job']['guest'] === 'guest@example.org' && count($scheduled[0]['job']['values']['order.line_items']) === 2, 'consented guest order enrolls by billing email with line items');
$plugin->processScheduledEmailSequenceStep($scheduled[0]['job']);
check(count($sent) === 1 && $sent[0][0] === 'guest@example.org' && str_contains($sent[0][2], 'Linen Shirt €29.50') && str_contains($sent[0][2], 'Tea &amp; &quot;Biscuits&quot; €4.00') && str_contains($sent[0][2], 'agency_email_guest='), 'guest order email renders the item loop, money and a signed guest unsubscribe link');
$reset();
$plugin->captureOrderShippedEvent(50);
check(count($scheduled) === 1 && $scheduled[0]['job']['subject'] === 'fulfillment:order-50', 'completed orders enroll fulfillment.shipped');
$plugin->processScheduledEmailSequenceStep($scheduled[0]['job']);
check(count($sent) === 1 && $sent[0][1] === 'Shipped 1050' && str_contains($sent[0][2], 'soon'), 'transactional shipping email sends without marketing consent');
$current = 1;

// Back in stock
$bis = $wf('bis', 'inventory.back_in_stock', [], [['path' => 'inventory.product_title', 'required' => true], ['path' => 'inventory.price']]);
$publish([$bis], ['em_bis' => $emailBody('<p>{{ inventory.product_title }} is back {{ inventory.price | money | default: "" }}</p>')], 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
$reset();
check($plugin->handleBackInStockSubscriptionRequest(new TestRequest(['product_id' => 7]))['subscribed'] === true, 'signed-in customer subscribes to notify-me');
$plugin->handleBackInStockSubscriptionRequest(new TestRequest(['product_id' => 7]));
$plugin->notifyBackInStockSubscribers(7, 'outofstock', $products[7]);
check(!$scheduled, 'no email while still out of stock');
$plugin->notifyBackInStockSubscribers(7, 'instock', $products[7]);
$plugin->notifyBackInStockSubscribers(7, 'instock', $products[7]);
check(count($scheduled) === 1 && empty($postMeta[7]['_agency_email_notify_me']) && !isset($meta[1]['agency_email_notify_me'][7]), 'restock fires once per subscription and clears it');
$plugin->processScheduledEmailSequenceStep($scheduled[0]['job']);
check(count($sent) === 1 && str_contains($sent[0][2], 'Linen Shirt is back $29.50'), 'back-in-stock email renders product values');

// Browse abandonment
$viewWf = $wf('browse', 'product.viewed', [], [['path' => 'product.title', 'required' => true]]);
$publish([$viewWf], ['em_browse' => $emailBody('<p>Still thinking about {{ product.title }}?</p>')], 'cccccccccccccccccccccccccccccccc');
$reset();
$plugin->now = time();
check($plugin->handleProductViewBeacon(new TestRequest(['product_id' => 8]))['recorded'] && $scheduled[0]['hook'] === EmailAutomationWordPressPlugin::ACTIVITY_JOB, 'view beacon records one snapshot and one derivation check');
$scheduled = [];
$plugin->deriveAbandonmentAfterInactivity(1, 'product');
check(count($scheduled) === 1 && $scheduled[0]['hook'] === EmailAutomationWordPressPlugin::ACTIVITY_JOB, 'early derivation check reschedules itself');
$plugin->now = time() + 901;
$scheduled = [];
$plugin->deriveAbandonmentAfterInactivity(1, 'product');
check(count($scheduled) === 1 && str_starts_with($scheduled[0]['job']['subject'], 'product:1:'), 'inactivity after a view enrolls product.viewed');
$viewJob = $scheduled[0]['job'];
$meta[1]['agency_email_activity'] = ['token' => 't', 'time' => time() + 950, 'count' => 1, 'scope' => 'cart', 'products' => [8]];
$plugin->now = time() + 1000;
$plugin->processScheduledEmailSequenceStep($viewJob);
check(!$sent, 'carting the viewed product suppresses browse abandonment');
$meta[1]['agency_email_activity']['products'] = [7];
$plugin->processScheduledEmailSequenceStep($viewJob);
check(count($sent) === 1 && str_contains($sent[0][2], 'Tea &amp; &quot;Biscuits&quot;'), 'browse abandonment sends when the product was not carted or ordered');
$plugin->now = null;

// Daily derivation
$win = $wf('win', 'customer.inactive', ['trigger' => ['event' => 'customer.inactive', 'derivation' => ['inactive_days' => 60]]], [['path' => 'customer.days_since_last_order', 'required' => true]]);
$bday = $wf('bday', 'customer.birthday', [], [['path' => 'customer.birth_date', 'required' => true]]);
$sunset = $wf('sunset', 'customer.unengaged', ['trigger' => ['event' => 'customer.unengaged', 'derivation' => ['unengaged_days' => 30]]]);
$publish([$win, $bday, $sunset], ['em_win' => $emailBody('<p>{{ customer.days_since_last_order }} days</p>'), 'em_bday' => $emailBody('<p>{{ customer.birth_date | date: "short" }}</p>'), 'em_sunset' => $emailBody('<p>Still want these?</p>')], 'dddddddddddddddddddddddddddddddd');
$reset();
$orders = [60 => new TestOrder(60, 1, 'buyer@example.test', time() - 61 * 86400, [])];
$meta[1]['agency_email_ordered_at'] = 0;
$meta[1]['birth_date'] = '1990-' . gmdate('m-d');
$historyStore = new \MarketingTestStore();
$plugin = new EmailAutomationWordPressPlugin(new \Agency\Modules\MarketingData\EmailMessageHistoryLedger($historyStore));
$historyStore->saveRecord('email:old', 'email', '1', ['legalClass' => 'commercial', 'customerId' => '1', 'sentAt' => (time() - 40 * 86400) * 1000, 'lastOpenedAt' => (time() - 35 * 86400) * 1000]);
$historyStore->saveRecord('email:new', 'email', '1', ['legalClass' => 'commercial', 'customerId' => '1', 'sentAt' => (time() - 2 * 86400) * 1000]);
$counts = $plugin->runDailyDerivationAndCleanup();
$plugin->runDailyDerivationAndCleanup();
$subjects = array_map(fn ($s) => $s['job']['subject'], $scheduled);
check($counts['inactive'] === 1 && in_array('customer:1:60', $subjects, true), 'daily scan enrolls win-back on the last order');
check($counts['birthday'] === 1 && in_array('customer:1:' . gmdate('Y'), $subjects, true), 'daily scan enrolls birthdays once per year');
check($counts['unengaged'] === 1 && in_array('customer:1:' . gmdate('Y-m-d', time() - 35 * 86400), $subjects, true), 'daily scan enrolls sunset from the delivery log');
check(count($scheduled) === 3, 'repeated daily scans do not re-enroll');

// Quiet hours and global cap defer, never drop
$publish([$wf('welcome', 'customer.created', ['frequency' => ['respect_global_cap' => true]])], ['em_welcome' => $emailBody('<p>Welcome</p>')], 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee');
$reset();
$plugin = $newPlugin();
$now = time();
$settings['timezone'] = 'UTC';
$settings['quiet_hours_start'] = gmdate('H:i', $now - 3600);
$settings['quiet_hours_end'] = gmdate('H:i', $now + 3600);
$plugin->now = $now;
unset($options[array_values(array_filter(array_keys($options), fn ($k) => str_starts_with($k, 'agency_email_enter_')))[0] ?? 'none']);
$plugin->enrollNewlyRegisteredCustomer(1);
$job = $scheduled[0]['job'];
$scheduled = [];
$plugin->processScheduledEmailSequenceStep($job);
check(!$sent && count($scheduled) === 1 && $scheduled[0]['job']['due_at'] === (int) (floor(($now + 3600) / 60) * 60), 'a send due in quiet hours is deferred to the window end');
unset($settings['quiet_hours_start'], $settings['quiet_hours_end']);
$settings['global_cap_count'] = 1;
$meta[1]['agency_email_cap_log'] = [$now - 3600];
$scheduled = [];
$plugin->processScheduledEmailSequenceStep($job);
check(!$sent && $scheduled[0]['job']['due_at'] === $now - 3600 + 7 * 86400 + 1, 'a send over the global cap is deferred until the cap frees');
$meta[1]['agency_email_cap_log'] = [];
$plugin->processScheduledEmailSequenceStep($job);
check(count($sent) === 1 && count($meta[1]['agency_email_cap_log']) === 1, 'a send under the cap goes out and is counted');
unset($settings['global_cap_count']);

// Late jobs are recorded as expired and re-queueable
$reset();
$late = $job;
$late['due_at'] = $now - 7 * 3600;
$plugin->processScheduledEmailSequenceStep($late);
$expired = $plugin->listExpiredEmailJobs();
check(!$sent && count($expired) === 1 && $expired[0]['workflowId'] === 'welcome', 'a job more than six hours late is recorded as expired, not dropped');
check($plugin->requeueExpiredEmailJob($expired[0]['id']) && !$plugin->listExpiredEmailJobs() && $scheduled[0]['job']['due_at'] === $now, 'an expired job can be re-queued from the admin');
$plugin->processScheduledEmailSequenceStep($scheduled[0]['job']);
check(count($sent) === 1, 'the re-queued job sends');

// Lease reclaim and provider retries
$reset();
$key = 'agency_email_step_' . hash('sha256', 'welcome:1:customer:1:send:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee');
$options[$key] = ['state' => 'pending', 'at' => $now - 601, 'job' => $job];
check($plugin->reclaimStaleProcessingSteps() === 1 && count($scheduled) === 1, 'a step stuck in processing past the lease is reclaimed');
$plugin->processScheduledEmailSequenceStep($scheduled[0]['job']);
check(count($sent) === 1 && $options[$key]['state'] === 'done', 'the reclaimed step completes once');
$options[$key] = ['state' => 'submitting', 'at' => $now - 601, 'job' => $job, 'message' => 'm'];
$plugin->reclaimStaleProcessingSteps();
check($options[$key]['state'] === 'held', 'a stale ambiguous submission is held, not replayed');
$reset();
$plugin = $newPlugin();
$plugin->now = $now;
$settings['resend_api_key'] = 're_test_only_not_a_real_key';
$httpQueue = [['code' => 429, 'headers' => ['retry-after' => '90']], ['code' => 503], ['code' => 500]];
$plugin->processScheduledEmailSequenceStep($job);
check(count($scheduled) === 1 && $scheduled[0]['job']['attempt'] === 1 && $scheduled[0]['job']['due_at'] === $now + 90, 'provider 429 retries after Retry-After');
$second = $scheduled[0]['job'];
$scheduled = [];
$plugin->processScheduledEmailSequenceStep($second);
check($scheduled[0]['job']['attempt'] === 2 && $scheduled[0]['job']['due_at'] === $now + 120, 'provider 5xx retries with exponential backoff');
$third = $scheduled[0]['job'];
$scheduled = [];
$plugin->processScheduledEmailSequenceStep($third);
check(!$scheduled && $options[$key]['state'] === 'held' && count($http) === 3, 'after three attempts the job is held');
$reset();
$plugin = $newPlugin();
$plugin->now = $now;
$httpQueue = [['code' => 200, 'body' => '{"id":"re_1"}']];
$plugin->processScheduledEmailSequenceStep($job);
check($options[$key]['state'] === 'done' && str_contains($http[0]['body'], 'utm_campaign=welcome'), 'provider acceptance advances the sequence');
unset($settings['resend_api_key']);

// Republish pins running enrollments
$reset();
$plugin->now = null;
$v1 = $wf('welcome', 'customer.created', [], []);
$v1['steps'] = [['id' => 'wait', 'type' => 'wait', 'duration' => 'PT1H', 'next' => 'send'], ['id' => 'send', 'type' => 'send_email', 'email_id' => 'em_welcome', 'next' => 'end'], ['id' => 'end', 'type' => 'exit']];
$v1['start_at'] = 'wait';
$publish([$v1], ['em_welcome' => $emailBody('<p>Version one</p>')], '11111111111111111111111111111111');
unset($options[array_values(array_filter(array_keys($options), fn ($k) => str_starts_with($k, 'agency_email_enter_')))[0] ?? 'none']);
$plugin->enrollNewlyRegisteredCustomer(1);
$running = $scheduled[0]['job'];
$publish([$wf('welcome', 'customer.created')], ['em_welcome' => $emailBody('<p>Version two</p>')], '22222222222222222222222222222222');
$scheduled = [];
$plugin->processScheduledEmailSequenceStep($running);
$running = $scheduled[0]['job'];
$running['due_at'] = time();
$plugin->processScheduledEmailSequenceStep($running);
check(count($sent) === 1 && str_contains($sent[0][2], 'Version one'), 'republishing keeps running enrollments on their pinned revision');
$disabled = $wf('welcome', 'customer.created', ['enabled' => false]);
$publish([$disabled], ['em_welcome' => $emailBody('<p>Version three</p>')], '33333333333333333333333333333333');
$sent = [];
$running['step'] = 'send';
$running['subject'] = 'customer:1:again';
$plugin->processScheduledEmailSequenceStep($running);
check(!$sent, 'disabling the workflow in a later revision still stops pinned enrollments');

// Cleanup of legacy and finished records
$reset();
$options['agency_email_step_legacy'] = 'done';
$options['agency_email_step_active'] = 'pending';
$options['agency_email_step_recent'] = ['state' => 'done', 'at' => time()];
$options['agency_email_step_old'] = ['state' => 'skipped', 'at' => time() - 40 * 86400];
$options['agency_email_enter_old'] = ['at' => 1, 'expires' => 2];
$options['agency_email_enter_customer'] = 'entered';
$plugin->cleanupRuntimeRecords(time());
check(!isset($options['agency_email_step_legacy'], $options['agency_email_step_old'], $options['agency_email_enter_old']) && isset($options['agency_email_step_active'], $options['agency_email_step_recent'], $options['agency_email_enter_customer']), 'cleanup removes legacy and finished records, keeps live and once-per-customer keys');

// Imports always land as drafts
unset($options[EmailMarketingWorkspaceRepository::KEY]);
$repository = new EmailMarketingWorkspaceRepository();
$imported = $repository->importAgentPackageIntoEmailDraft(0, ['schema' => 'agency-email-bundle/v1', 'workflows' => [$orderWf], 'emails' => ['em_ord' => $emailBody($loop)], 'meta' => ['runtime_profile' => 'email/2']], false);
check($imported['publishedRevision'] === null && $imported['active'] === false && count($imported['document']['flows']) === 1, 'bundle imports with meta land as an unpublished draft');
$compiled = EmailTemplateAndSequenceDraftCompiler::compileEmailEditorDraftForDelivery($imported['document']);
check($compiled['workflows'][0]['frequency']['respect_global_cap'] === true, 'editor compilation keeps v2 workflow semantics');
echo "email runtime v2 regression tests complete\n";
