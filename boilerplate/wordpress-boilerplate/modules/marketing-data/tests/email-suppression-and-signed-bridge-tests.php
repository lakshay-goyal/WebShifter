<?php

declare(strict_types=1);
// Owner suppression (users and guests), pending-step cancellation, the signed storefront bridge contract and the
// tier-neutral verified-event shape check. Plain PHP, no WordPress. Exits non-zero on the first failure.
// Run: php modules/marketing-data/tests/email-suppression-and-signed-bridge-tests.php

namespace {
    $GLOBALS['meta'] = [];
    $GLOBALS['options'] = [];
    $GLOBALS['actions'] = [];
    $GLOBALS['fired'] = [];
    $GLOBALS['caps'] = ['manage_agency_marketing' => true, 'edit_user' => true];
    $GLOBALS['cron'] = [];
    function get_user_meta($id, $key, $single = true) { return $GLOBALS['meta'][$id][$key] ?? ''; }
    function update_user_meta($id, $key, $value) { $GLOBALS['meta'][$id][$key] = $value; return true; }
    function delete_user_meta($id, $key) { unset($GLOBALS['meta'][$id][$key]); return true; }
    function get_option($key, $default = false) { return $GLOBALS['options'][$key] ?? $default; }
    function update_option($key, $value, $autoload = null) { $GLOBALS['options'][$key] = $value; return true; }
    function add_action($hook, $callback, $priority = 10, $args = 1) { $GLOBALS['actions'][$hook][] = $callback; }
    function do_action($hook, ...$args) { $GLOBALS['fired'][] = [$hook, $args]; foreach ($GLOBALS['actions'][$hook] ?? [] as $cb) { $cb(...$args); } }
    function apply_filters($hook, $value) { return $value; }
    function is_email($value) { return filter_var($value, FILTER_VALIDATE_EMAIL) !== false; }
    function get_user_by($field, $value) {
        $users = [7 => 'buyer@example.test', 8 => 'other@example.test'];
        foreach ($users as $id => $email) {
            if (($field === 'id' && (int) $value === $id) || ($field === 'email' && strtolower((string) $value) === $email)) {
                return (object) ['ID' => $id, 'user_email' => $email];
            }
        }
        return false;
    }
    function current_user_can($cap, ...$args) { return !empty($GLOBALS['caps'][$cap]); }
    function wp_verify_nonce($nonce, $action) { return $nonce === 'nonce:' . $action; }
    function wp_nonce_field($action, $name) { echo '<input type="hidden" name="' . $name . '" value="nonce:' . $action . '">'; }
    function sanitize_text_field($value) { return trim(strip_tags((string) $value)); }
    function wp_unslash($value) { return $value; }
    function esc_html($value) { return htmlspecialchars((string) $value, ENT_QUOTES); }
    function agency_log(...$args) {}
    // WP-Cron double for pending-step cancellation.
    function _get_cron_array() { return $GLOBALS['cron']; }
    function wp_unschedule_event($timestamp, $hook, $args) {
        foreach ($GLOBALS['cron'][$timestamp][$hook] ?? [] as $key => $event) {
            if ($event['args'] === $args) { unset($GLOBALS['cron'][$timestamp][$hook][$key]); return true; }
        }
        return false;
    }

    require_once __DIR__ . '/../src/email-customer-signals.php';
    require_once __DIR__ . '/../src/email-storefront-signed-rest-endpoints.php';
    require_once __DIR__ . '/../../email-automation/src/email-sequence-job-queue.php';
}

namespace Agency\Modules\MarketingData\Tests {
    use Agency\Modules\EmailAutomation\EmailSequenceJobQueue as Queue;
    use Agency\Modules\MarketingData\EmailCustomerSignals as Signals;
    use Agency\Modules\MarketingData\EmailStorefrontSignedRequest as Signed;
    use Agency\Modules\MarketingData\EmailVerifiedEvents as Events;

    $count = 0;
    $check = static function (bool $condition, string $label) use (&$count): void {
        if (!$condition) {
            fwrite(STDERR, 'FAIL: ' . $label . "\n");
            exit(1);
        }
        echo 'PASS: ' . $label . "\n";
        $count++;
    };

    // ---- Suppression: users ------------------------------------------------------------------------------------
    $job = static fn (array $extra) => [['workflow' => 'welcome', 'subject' => 's', 'step' => 'send', 'version' => 'v1', 'values' => [], 'attempt' => 0] + $extra];
    $GLOBALS['cron'] = [
        100 => [Queue::JOB => ['a' => ['args' => $job(['user' => 7])], 'b' => ['args' => $job(['user' => 8])]]],
        200 => [Queue::JOB => ['c' => ['args' => $job(['user' => 0, 'guest' => 'guest@example.test'])]], 'other_hook' => ['d' => ['args' => $job(['user' => 7])]]],
    ];
    // The email module subscribes like this: suppression cancels the customer's pending steps.
    add_action(Signals::SUPPRESSED_ACTION, static function ($customer, $reason) { $GLOBALS['cancelled'][] = Queue::cancelPendingJobsForCustomer($customer); });

    $check(Signals::suppress(7, 'owner') && Signals::isSuppressed(7), 'owner suppression sets the user flag');
    $check($GLOBALS['fired'][0] === [Signals::SUPPRESSED_ACTION, [7, 'owner']], 'suppression fires agency_email_customer_suppressed with user ID and reason');
    $check($GLOBALS['cancelled'] === [1] && !isset($GLOBALS['cron'][100][Queue::JOB]['a']) && isset($GLOBALS['cron'][100][Queue::JOB]['b']), 'only the suppressed customer\'s pending step is cancelled');
    $check(isset($GLOBALS['cron'][200]['other_hook']['d']), 'other hooks are left alone');
    $check(Signals::suppress('BUYER@example.test') && $GLOBALS['fired'][1][1][0] === 7, 'an account email resolves to the account');
    $check(Signals::unsuppress('7') && !Signals::isSuppressed(7), 'unsuppress removes the user flag');
    $check(end($GLOBALS['fired'])[0] === Signals::UNSUPPRESSED_ACTION, 'unsuppress fires agency_email_customer_unsuppressed');
    $check(!Signals::suppress(999) && !Signals::suppress('not-an-email') && !Signals::unsuppress(0), 'unknown customers are refused');
    $check(Signals::suppress(8, 'made-up') && $GLOBALS['fired'][count($GLOBALS['fired']) - 1][1][1] === 'owner', 'unknown reasons fall back to owner');

    // ---- Suppression: guests -----------------------------------------------------------------------------------
    $guestOption = Signals::guestOptionName('Guest@Example.test');
    $GLOBALS['options'][$guestOption] = ['consent' => 'yes', 'cap' => [1]];
    $check(Signals::suppress('guest@example.test', 'complained'), 'a guest email can be suppressed');
    $check($GLOBALS['options'][$guestOption]['suppressed'] === 'yes' && $GLOBALS['options'][$guestOption]['consent'] === 'yes' && $GLOBALS['options'][$guestOption]['suppressed_reason'] === 'complained', 'guest record keeps consent and records the reason');
    $check(Signals::isCustomerSuppressed('guest@example.test'), 'guest suppression is readable');
    $check(!isset($GLOBALS['cron'][200][Queue::JOB]['c']), 'guest pending steps are cancelled');
    $check(Signals::unsuppress('guest@example.test') && !isset($GLOBALS['options'][$guestOption]['suppressed']) && $GLOBALS['options'][$guestOption]['consent'] === 'yes', 'guest unsuppress keeps the opt-in record');

    // ---- User profile control: capability + nonce --------------------------------------------------------------
    ob_start();
    Signals::renderUserProfileSuppressionControl((object) ['ID' => 7]);
    $html = ob_get_clean();
    $check(str_contains($html, 'agency_email_suppression_nonce') && str_contains($html, 'name="agency_email_suppressed"'), 'profile control renders with a nonce');
    $_POST = ['agency_email_suppression_present' => '1', 'agency_email_suppressed' => 'yes', 'agency_email_suppression_nonce' => 'bad'];
    Signals::saveUserProfileSuppressionControl(7);
    $check(!Signals::isSuppressed(7), 'a bad nonce changes nothing');
    $_POST['agency_email_suppression_nonce'] = 'nonce:agency_email_suppression_7';
    $GLOBALS['caps'] = ['edit_user' => true];
    Signals::saveUserProfileSuppressionControl(7);
    $check(!Signals::isSuppressed(7), 'without marketing access the control does nothing');
    $GLOBALS['caps'] = ['edit_user' => true, 'manage_options' => true];
    Signals::saveUserProfileSuppressionControl(7);
    $check(Signals::isSuppressed(7), 'an administrator can suppress from the profile');
    unset($_POST['agency_email_suppressed']);
    Signals::saveUserProfileSuppressionControl(7);
    $check(!Signals::isSuppressed(7), 'unchecking removes the suppression');

    // ---- Signed bridge contract (same as Shopify: hex HMAC-SHA256 of the raw body) -----------------------------
    $secret = str_repeat('k', 64);
    $body = '{"customerId":"7","event":"order.placed","subject":"order:1","timestamp":1764900000000}';
    $sig = hash_hmac('sha256', $body, $secret);
    $check(Signed::HEADER === 'x-agency-email-signature', 'header name matches the Shopify bridge');
    $check(Signed::verify($body, $sig, [$secret], 65536) === 0, 'a correct signature verifies');
    $check(Signed::verify($body, strtoupper($sig), [$secret], 65536) === 0, 'hex case does not matter');
    $check(Signed::verify($body . ' ', $sig, [$secret], 65536) === 401, 'any body change breaks the signature');
    $check(Signed::verify($body, hash_hmac('sha256', $body, 'other'), [$secret], 65536) === 401, 'the wrong secret is refused');
    $check(Signed::verify($body, 'not-hex', [$secret], 65536) === 401, 'a malformed signature is refused');
    $check(Signed::verify($body, $sig, [''], 65536) === 404, 'no secret configured answers 404 (bridge off)');
    $check(Signed::verify($body, $sig, [$secret], 20) === 413, 'oversized bodies are refused before HMAC');
    $now = 1764900000000;
    $check(Signed::isFresh($now - 299000, $now) && !Signed::isFresh($now - 301000, $now) && !Signed::isFresh($now + 301000, $now) && !Signed::isFresh('1764900000000', $now), '300-second window on the body timestamp (integer ms)');
    $check(Signed::replayKey('/events', ['id' => 'evt-1'], 'aa') === Signed::replayKey('/events', ['id' => 'evt-1'], 'bb') && Signed::replayKey('/events', ['id' => 'evt-1'], 'aa') !== Signed::replayKey('/notify-me', ['id' => 'evt-1'], 'aa'), 'replay key is the event id per route');
    $check(Signed::replayKey('/events', [], 'aa') !== Signed::replayKey('/events', [], 'bb'), 'without an id the signature is the replay key');
    $check(Signed::shopMatches([], 'shop.test') && Signed::shopMatches(['shop' => 'SHOP.test'], 'shop.test') && !Signed::shopMatches(['shop' => 'x.myshopify.com'], 'shop.test'), 'optional shop must name this site');
    $check(Signed::positiveId(7) === 7 && Signed::positiveId('42') === 42 && Signed::positiveId('gid://shopify/Customer/1') === 0 && Signed::positiveId('-1') === 0, 'customer IDs are WordPress user IDs');

    // ---- Verified event shape (port of isWellFormedEmailEvent) -------------------------------------------------
    $ok = static fn (string $event, int $id, string $subject, array $values = []) => Events::isWellFormed($event, $id, $subject, $values, Events::STOREFRONT_EVENTS);
    $check($ok('order.placed', 7, 'order:1', ['order.id' => '1', 'order.line_items' => [['title' => 'Cup', 'quantity' => '1']]]), 'a storefront order event is accepted');
    $check(!$ok('inventory.back_in_stock', 7, 'inventory:x'), 'server-only events are refused from the storefront');
    $check(Events::isWellFormed('inventory.back_in_stock', 7, 'inventory:x', [], Events::SERVER_EVENTS), 'server sources may send back-in-stock');
    $check(!$ok('customer.created', 7, 'customer:8'), 'account events must name the same customer');
    $check(!$ok('order.placed', 7, 'order 1'), 'subjects are restricted to safe characters');
    $check(!$ok('order.placed', 7, 'order:1', ['cart.id' => '1']), 'values must stay inside the event scope');
    $check(!$ok('order.placed', 7, 'order:1', ['order.__proto__' => '1']), 'prototype-like value paths are refused');
    $check(!$ok('order.placed', 7, 'order:1', ['order.line_items' => [['secret' => 'x']]]), 'line items only carry known fields');
    $check(!$ok('order.placed', 0, 'order:1'), 'a customer is required');
    $GLOBALS['fired'] = [];
    $check(Events::dispatch('order.placed', 7, 'order:9') && !Events::dispatch('order.placed', 7, 'order:9'), 'dispatch fires once per request for one event');
    $check($GLOBALS['fired'] === [[Events::ACTION, ['order.placed', 7, 'order:9', [], ['source' => 'woocommerce']]]], 'dispatch fires agency_marketing_verified_email_event with the source');

    echo "Email suppression and signed bridge: {$count} assertions passed\n";
}
