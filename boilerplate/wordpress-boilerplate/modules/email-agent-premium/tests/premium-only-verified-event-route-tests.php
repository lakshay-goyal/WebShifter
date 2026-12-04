<?php

declare(strict_types=1);
// Port of the Shopify test "event route works without the native plugin": a premium-only composition
// (marketing-data + email-agent-premium, no email-automation) receives signed storefront events and native
// WooCommerce events through agency_marketing_verified_email_event. Plain PHP, no WordPress or network.
// Run: php modules/email-agent-premium/tests/premium-only-verified-event-route-tests.php

namespace {
    require_once __DIR__ . '/wordpress-boundary-fixture.php';
    // Extra WordPress doubles the signed routes need; everything else comes from the premium fixture.
    $GLOBALS['bridge_secret'] = str_repeat('s', 64);
    $GLOBALS['transients'] = [];
    $GLOBALS['postmeta'] = [];
    function do_action($hook, ...$args) { foreach ($GLOBALS['premium_test_hooks'][$hook] ?? [] as $cb) { $cb(...$args); } }
    function apply_filters($hook, $value, ...$args) { return $value; }
    function agency_agents_setting($module, $key, $default = null) { return $module === 'marketing-data' && $key === 'bridge_secret' ? $GLOBALS['bridge_secret'] : $default; }
    function get_transient($key) { return $GLOBALS['transients'][$key] ?? false; }
    function set_transient($key, $value, $ttl) { $GLOBALS['transients'][$key] = $value; return true; }
    function home_url($path = '') { return 'https://wordpress.example.test' . $path; }
    function wp_parse_url($url, $component = -1) { return parse_url($url, $component); }
    function get_post_meta($id, $key, $single = true) { return $GLOBALS['postmeta'][$id][$key] ?? ''; }
    function update_post_meta($id, $key, $value) { $GLOBALS['postmeta'][$id][$key] = $value; return true; }
    function delete_post_meta($id, $key) { unset($GLOBALS['postmeta'][$id][$key]); return true; }
    function wp_generate_uuid4() { return 'aaaaaaaa-bbbb-4ccc-8ddd-' . str_pad((string) random_int(0, 999999999999), 12, '0', STR_PAD_LEFT); }
    function wc_get_order($id) { return (int) $id === 501 ? new PremiumFixtureOrder() : false; }
    class WP_Error
    {
        public function __construct(public string $code = '', public string $message = '', public array $data = []) {}
    }
    final class SignedFixtureRequest extends WP_REST_Request
    {
        public function __construct(array $headers, private string $body) { parent::__construct($headers); }
        public function get_body() { return $this->body; }
    }
    require_once __DIR__ . '/../../marketing-data/src/email-storefront-signed-rest-endpoints.php';
}

namespace Agency\Modules\EmailAgentPremium\Tests {
    use Agency\Modules\EmailAgentPremium\FixturePremiumTransport;
    use Agency\Modules\EmailAgentPremium\PremiumPluginFactory;
    use Agency\Modules\EmailAgentPremium\WordPressPremiumStateRepository;
    use Agency\Modules\MarketingData\EmailStorefrontSignedEndpoints;
    use Agency\Modules\MarketingData\EmailVerifiedEvents;
    use function Agency\Modules\EmailAgentPremium\fixtureRecords;

    $count = 0;
    $check = static function (bool $condition, string $label) use (&$count): void {
        if (!$condition) {
            fwrite(STDERR, 'FAIL: ' . $label . "\n");
            exit(1);
        }
        echo 'PASS: ' . $label . "\n";
        $count++;
    };

    $check(!class_exists('Agency\\Modules\\EmailAutomation\\EmailAutomationWordPressPlugin'), 'composition has no one-time email module');
    $records = fixtureRecords();
    $state = new WordPressPremiumStateRepository();
    $state->save(array_replace($state->state(), ['enabled' => true]));
    (new PremiumPluginFactory())->create(new FixturePremiumTransport(), $state, $records)->register();
    (new EmailStorefrontSignedEndpoints())->registerRoutes();
    EmailVerifiedEvents::registerNativeSources();
    $routes = $GLOBALS['premium_test_routes'];
    foreach (['/events', '/notify-me', '/product-view'] as $path) {
        $check(isset($routes['agency-marketing/v1' . $path]) && $routes['agency-marketing/v1' . $path]['methods'] === 'POST', "signed route agency-marketing/v1{$path} is registered");
    }

    $nowMs = (int) floor(microtime(true) * 1000);
    $call = static function (string $path, array $payload, ?string $signature = null) use ($routes) {
        $body = json_encode($payload, JSON_THROW_ON_ERROR);
        $request = new \SignedFixtureRequest(['x-agency-email-signature' => $signature ?? hash_hmac('sha256', $body, $GLOBALS['bridge_secret'])], $body);
        $route = $routes['agency-marketing/v1' . $path];
        $allowed = ($route['permission_callback'])($request);
        return $allowed === true ? ($route['callback'])($request) : $allowed;
    };
    $events = static fn (string $kind) => array_values(array_filter($records->listRecords('premium-event', '1'), static fn ($r) => ($r['value']['kind'] ?? '') === $kind));
    $order = ['customerId' => '1', 'event' => 'order.placed', 'subject' => 'order:501', 'timestamp' => $nowMs, 'values' => ['order.id' => '501']];

    // Permission callback: signature, size, bridge off.
    $denied = $call('/events', $order, str_repeat('0', 64));
    $check($denied instanceof \WP_Error && $denied->data['status'] === 401, 'a bad signature is refused (401)');
    $big = $call('/notify-me', ['customerId' => '1', 'productId' => 101, 'timestamp' => $nowMs, 'pad' => str_repeat('x', 5000)]);
    $check($big instanceof \WP_Error && $big->data['status'] === 413, 'the notify-me body cap applies (413)');
    $GLOBALS['bridge_secret'] = '';
    $off = $call('/events', $order);
    $check($off instanceof \WP_Error && $off->data['status'] === 404, 'no bridge secret means the route answers 404');
    $GLOBALS['bridge_secret'] = str_repeat('s', 64);

    // Signed event reaches premium although no native plugin is installed.
    $response = $call('/events', $order);
    $check($response instanceof \WP_REST_Response && $response->status === 200 && $response->data['accepted'] === true, 'a signed order event is accepted');
    $placed = $events('order.placed');
    $check(count($placed) === 1 && $placed[0]['value']['properties']['order_id'] === '501' && $placed[0]['value']['source'] === 'wordpress-verified-event', 'premium recorded the order with its order ID');
    $replay = $call('/events', $order);
    $check($replay->data === ['duplicate' => true] && count($events('order.placed')) === 1, 'a replayed request is answered once and not recorded again');
    EmailVerifiedEvents::dispatchOrderPlacedById(501);
    $check(count($events('order.placed')) === 1, 'the native WooCommerce order hook for the same order collapses to the same record');

    // Validation after the signature.
    $check($call('/events', ['timestamp' => $nowMs - 301000] + $order)->status === 400, 'a stale body timestamp is refused');
    $check($call('/events', ['shop' => 'someone-else.myshopify.com', 'subject' => 'order:777'] + $order)->status === 400, 'a different shop is refused');
    $check($call('/events', ['customerId' => '99', 'subject' => 'order:778'] + $order)->status === 400, 'an unknown customer is refused');
    $check($call('/events', ['event' => 'inventory.back_in_stock', 'subject' => 'inventory:x'] + $order)->status === 400, 'server-only events cannot come from the storefront');

    // Product views: consented customers only, as premium's own capture requires.
    $view = $call('/product-view', ['customerId' => '1', 'productId' => 101, 'timestamp' => $nowMs]);
    $check($view->data['recorded'] === true && count($events('viewed')) === 1 && $events('viewed')[0]['value']['properties']['product_id'] === '101', 'a signed product view from a consented customer is recorded');
    $call('/product-view', ['customerId' => '3', 'productId' => 102, 'timestamp' => $nowMs]);
    $check(count(array_filter($records->listRecords('premium-event', '3'), static fn ($r) => ($r['value']['kind'] ?? '') === 'viewed')) === 0, 'a withdrawn customer\'s view is not recorded');

    // Back in stock (tier-neutral list) and the daily birthday scan, without the one-time module.
    $notify = $call('/notify-me', ['customerId' => '1', 'productId' => 101, 'timestamp' => $nowMs, 'id' => 'notify-1']);
    $check($notify->data === ['subscribed' => false, 'reason' => 'in_stock'], 'notify-me refuses a product that is in stock');
    $GLOBALS['postmeta'][101][EmailVerifiedEvents::NOTIFY_POST_META] = [1];
    $GLOBALS['premium_test_meta'][1][EmailVerifiedEvents::NOTIFY_USER_META] = [101 => ['id' => 'sub-1', 'at' => 1]];
    do_action('woocommerce_product_set_stock_status', 101, 'instock', new \PremiumFixtureProduct(101));
    $check(count($events('back_in_stock')) === 1 && $GLOBALS['postmeta'][101] === [], 'back in stock reaches premium and clears the list');
    $GLOBALS['premium_test_meta'][1]['birth_date'] = '1990-12-05';
    $sent = EmailVerifiedEvents::dispatchBirthdays(strtotime('2026-12-05T12:00:00Z'));
    $check($sent === 1 && count($events('birthday')) === 1, 'the daily scan sends today\'s birthday to premium');
    EmailVerifiedEvents::dispatchBirthdays(strtotime('2026-12-05T13:00:00Z'));
    $check(count($events('birthday')) === 1, 'a second scan the same day does not duplicate the birthday');

    echo "Premium-only verified event route: {$count} assertions passed\n";
}
