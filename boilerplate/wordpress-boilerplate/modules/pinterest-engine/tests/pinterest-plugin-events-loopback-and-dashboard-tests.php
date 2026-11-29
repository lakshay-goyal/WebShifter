<?php
declare(strict_types=1);
// Run: php modules/pinterest-engine/tests/pinterest-plugin-events-loopback-and-dashboard-tests.php
$GLOBALS["options"] = [];
$GLOBALS["settings"] = [];
$GLOBALS["actions"] = [];
$GLOBALS["capabilities"] = ["manage_woocommerce"];
$GLOBALS["remote_calls"] = [];
$GLOBALS["menus"] = [];
$GLOBALS["products"] = [];
function get_option($key, $default = [])
{
    return $GLOBALS["options"][$key] ?? $default;
}
function update_option($key, $value, $autoload = false)
{
    $GLOBALS["options"][$key] = $value;
}
function agency_setting($module, $name, $default = "")
{
    return $GLOBALS["settings"][$module][$name] ?? $default;
}
function add_action($name, $callback, $priority = 10, $args = 1)
{
    $GLOBALS["actions"][$name][] = $callback;
}
function add_submenu_page($parent, $title, $menu, $capability, $slug, $callback)
{
    $GLOBALS["menus"][] = $capability;
}
function current_user_can($cap)
{
    return in_array($cap, $GLOBALS["capabilities"], true);
}
function wp_die($message, $code = 0)
{
    throw new RuntimeException("Denied " . $code);
}
function check_admin_referer($action)
{
    throw new RuntimeException("Nonce checked");
}
function wp_json_encode($value, $flags = 0)
{
    return json_encode($value, $flags | JSON_THROW_ON_ERROR);
}
function is_wp_error($value)
{
    return false;
}
function wp_remote_retrieve_response_code($value)
{
    return $value["status"];
}
function wp_remote_retrieve_body($value)
{
    return $value["body"];
}
function wp_remote_request($url, $options)
{
    $GLOBALS["remote_calls"][] = ["wp_remote_request", $url, $options];
    return ["status" => 200, "body" => $GLOBALS["mode_body"]];
}
function wp_safe_remote_request($url, $options)
{
    $GLOBALS["remote_calls"][] = ["wp_safe_remote_request", $url, $options];
    return ["status" => 200, "body" => $GLOBALS["mode_body"]];
}
function esc_html($value)
{
    return htmlspecialchars((string) $value, ENT_QUOTES);
}
function esc_attr($value)
{
    return htmlspecialchars((string) $value, ENT_QUOTES);
}
function get_post_type($id)
{
    return isset($GLOBALS["products"][$id]) ? "product" : "post";
}
function wc_get_product($id)
{
    return $GLOBALS["products"][$id] ?? null;
}
require_once dirname(__DIR__) . "/src/pinterest-wordpress-plugin.php";
use Agency\Modules\PinterestEngine\PinterestAdminDashboard;
use Agency\Modules\PinterestEngine\PinterestAgentApiClient;
use Agency\Modules\PinterestEngine\PinterestConnectionResolver;
use Agency\Modules\PinterestEngine\PinterestPluginFactory;
use Agency\Modules\PinterestEngine\PinterestWooCommerceCatalogFeed;
use Agency\Modules\PinterestEngine\PinterestWorkspaceRepository;
// Runs once per Pinterest profile whose tier module is in this checkout: pinterest-agent registers
// "launch" (one-time), pinterest-agent-premium registers "premium". Pass a profile to run just one.
$profileModules = [
    "launch" => [dirname(__DIR__, 2) . "/pinterest-agent/pinterest-launch-operations.json", "pinterest-agent", "one"],
    "premium" => [dirname(__DIR__, 2) . "/pinterest-agent-premium/pinterest-premium-operations.json", "pinterest-agent-premium", "premium-one"],
];
$profile = $argv[1] ?? null;
if ($profile === null) {
    $status = 0;
    $ran = 0;
    foreach ($profileModules as $candidate => [$operations]) {
        if (is_file($operations)) {
            $ran++;
            echo "== profile " . $candidate . "\n";
            passthru(escapeshellarg(PHP_BINARY) . " " . escapeshellarg(__FILE__) . " " . $candidate, $code);
            $status = $status ?: $code;
        }
    }
    if ($ran === 0) {
        fwrite(STDERR, "No Pinterest profile module (pinterest-agent or pinterest-agent-premium) is present\n");
        exit(1);
    }
    exit($status);
}
[$operationsFile, $profileModule, $tenant] = $profileModules[$profile] ?? throw new RuntimeException("Unknown profile");
$otherProfile = $profile === "launch" ? "premium" : "launch";
$GLOBALS["mode_body"] = json_encode(["tenant_id" => $tenant, "mode" => $profile]);
PinterestPluginFactory::registerProfile($profile, $operationsFile);
$GLOBALS["profile_module"] = $profileModule;
$GLOBALS["profile_tenant"] = $tenant;
function ensure($condition, $name)
{
    if (!$condition) {
        throw new RuntimeException("FAILED: " . $name);
    }
    echo "PASS " . $name . "\n";
}
function rejects(callable $fn, $name)
{
    try {
        $fn();
    } catch (Throwable $error) {
        ensure(true, $name);
        return $error;
    }
    throw new RuntimeException("Expected rejection: " . $name);
}
function configure(string $url, bool $loopback): void
{
    $GLOBALS["settings"][$GLOBALS["profile_module"]] = [
        "service_url" => $url,
        "tenant_id" => $GLOBALS["profile_tenant"],
        "viewer_token" => str_repeat("v", 40),
        "operator_token" => str_repeat("o", 40),
        "feed_token" => str_repeat("f", 40),
        "allow_loopback_service" => $loopback,
    ];
}
$resolver = new PinterestConnectionResolver();

// Same-VPS loopback agent --------------------------------------------------------------
configure("http://127.0.0.1:8093", false);
rejects(fn() => $resolver->resolve($profile), "loopback HTTP refused unless enabled");
configure("http://127.0.0.1:8093", true);
$loopback = $resolver->resolve($profile);
ensure($loopback->loopback === true, "explicit loopback origin accepted");
foreach (
    [
        "http://agent.example",
        "http://localhost.evil.example",
        "http://127.0.0.2:8093",
        "http://user:pass@127.0.0.1:8093",
        "http://127.0.0.1:8093/path",
    ]
    as $url
) {
    configure($url, true);
    rejects(fn() => $resolver->resolve($profile), "strict loopback host check: " . $url);
}
(new PinterestAgentApiClient($loopback))->dashboard();
ensure(
    $GLOBALS["remote_calls"][0][0] === "wp_remote_request" &&
        $GLOBALS["remote_calls"][0][2]["redirection"] === 0,
    "loopback agent uses wp_remote_request without redirects",
);
configure("https://agent.example", false);
(new PinterestAgentApiClient($resolver->resolve($profile)))->dashboard();
ensure(
    $GLOBALS["remote_calls"][1][0] === "wp_safe_remote_request",
    "public agent keeps wp_safe_remote_request",
);

// One capability for page and POST ------------------------------------------------------
$plugin = (new PinterestPluginFactory())->create($profile);
$plugin->register();
$plugin->registerMenu();
ensure($GLOBALS["menus"] === ["manage_woocommerce"], "menu uses manage_woocommerce");
$error = rejects(fn() => $plugin->handlePost(), "shop manager reaches nonce check");
ensure(
    $error->getMessage() === "Nonce checked",
    "POST capability matches the page capability",
);
$GLOBALS["capabilities"] = [];
$error = rejects(fn() => $plugin->handlePost(), "user without capability denied");
ensure($error->getMessage() === "Denied 403", "denied before nonce");
$GLOBALS["capabilities"] = ["manage_woocommerce"];

if ($profile === "launch") {
    // Product and stock events ----------------------------------------------------------------
    foreach (
        [
            "woocommerce_update_product",
            "woocommerce_product_set_stock_status",
            "woocommerce_variation_set_stock_status",
            "wp_trash_post",
            "shutdown",
        ]
        as $hook
    ) {
        ensure(isset($GLOBALS["actions"][$hook]), "registered " . $hook);
    }
    $GLOBALS["products"][5] = new class {
        function is_type($type)
        {
            return $type === "variable";
        }
        function get_children()
        {
            return [6, 7];
        }
        function get_id()
        {
            return 5;
        }
    };
    $sent = [];
    $fakeApi = new PinterestAgentApiClient($loopback, function ($url, $options) use (&$sent) {
        $sent[] = [$url, json_decode($options["body"], true), $options["blocking"]];
        return ["status" => 202, "body" => '{"accepted":true}'];
    });
    $plugin->queueStockStatus(6, "outofstock");
    $plugin->queueProductUpdate(5);
    ensure($plugin->flushProductChanges($fakeApi) === [], "disabled connection sends nothing");
    (new PinterestWorkspaceRepository())->saveSettings($profile, ["enabled" => true]);
    $plugin->queueStockStatus(6, "outofstock");
    $plugin->queueProductUpdate(5);
    $plugin->queueProductRemoval(99);
    $events = $plugin->flushProductChanges($fakeApi);
    $types = array_column($events, "type");
    sort($types);
    ensure($types === ["product.out_of_stock", "product.updated"], "one event per change type");
    $byType = array_column($events, "product_ids", "type");
    ensure($byType["product.out_of_stock"] === ["woo_6"], "sell-out outranks update");
    ensure($byType["product.updated"] === ["woo_7"], "variable parent maps to variations");
    ensure(
        str_ends_with($sent[0][0], "/v1/tenants/" . $tenant . "/events/product") && $sent[0][2] === false,
        "events are posted non-blocking to the agent",
    );
    ensure($plugin->flushProductChanges($fakeApi) === [], "queue drained after flush");
} else {
    // Premium: no launch product-change follow-ups; the hourly growth review is scheduled instead.
    ensure(!isset($GLOBALS["actions"]["woocommerce_update_product"]) && !isset($GLOBALS["actions"]["shutdown"]), "premium registers no launch product-change hooks");
    ensure(isset($GLOBALS["actions"]["agency_pinterest_premium_hourly"]), "premium registers the hourly review");
}
// Verified facts --------------------------------------------------------------------------
$variation = new class {
    function get_attributes()
    {
        return ["finish" => "Natural", "size" => ""];
    }
    function get_id()
    {
        return 7;
    }
};
$parent = new class {
    function get_id()
    {
        return 5;
    }
};
ensure(
    PinterestWooCommerceCatalogFeed::verifiedFacts($variation, $parent) ===
        ["attribute_finish" => "finish: Natural."],
    "variation attributes become verified facts",
);

// Readable dashboard ------------------------------------------------------------------------
$dashboard = new PinterestAdminDashboard();
ob_start();
$dashboard->renderServiceStatus([
    "summary" => ["drafts" => 2, "published" => 1],
    "token_health" => ["status" => "healthy", "source" => "oauth"],
    "scheduler" => ["enabled" => true],
]);
$dashboard->renderJobs([
    ["pin_id" => str_repeat("a", 24), "state" => "rate_limited", "outcome" => ["message" => "<b>x</b>"]],
]);
$dashboard->renderAnalytics(["coverage" => "pinterest_api_organic", "impressions" => 200, "pins" => []]);
$html = ob_get_clean();
ensure(str_contains($html, "<table") && str_contains($html, "healthy"), "status table rendered");
ensure(str_contains($html, "Raw data") && !str_contains($html, "<b>x</b>"), "raw disclosure escaped");
ensure(str_contains($html, "200") && str_contains($html, "Automatic scheduled publishing: On"), "analytics rendered");
echo "All Pinterest events, loopback and dashboard checks passed.\n";
