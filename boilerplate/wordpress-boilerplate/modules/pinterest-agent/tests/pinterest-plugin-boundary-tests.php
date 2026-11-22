<?php
declare(strict_types=1);
$GLOBALS["options"] = [];
$GLOBALS["settings"] = [];
$GLOBALS["actions"] = [];
$GLOBALS["owner"] = true;
function get_option($key, $default = [])
{
    return $GLOBALS["options"][$key] ?? $default;
}
function update_option($key, $value, $autoload = false)
{
    if ($autoload !== false) {
        throw new RuntimeException("Options must not autoload");
    }
    $GLOBALS["options"][$key] = $value;
}
function agency_setting($module, $name, $default = "")
{
    return $GLOBALS["settings"][$module][$name] ?? $default;
}
function add_action($name, $callback)
{
    $GLOBALS["actions"][$name][] = $callback;
}
function current_user_can($cap)
{
    return $GLOBALS["owner"];
}
function wp_die($message, $code = 0)
{
    throw new RuntimeException("Denied " . $code);
}
function check_admin_referer($action)
{
    if (empty($GLOBALS["nonce"])) {
        throw new RuntimeException("Nonce denied");
    }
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
require_once dirname(__DIR__) . "/src/pinterest-wordpress-plugin.php";
use Agency\Modules\PinterestAgent\PinterestConnectionResolver;
use Agency\Modules\PinterestAgent\PinterestAgentApiClient;
use Agency\Modules\PinterestAgent\PinterestWorkspaceRepository;
use Agency\Modules\PinterestAgent\PinterestOperationRequestFactory;
use Agency\Modules\PinterestAgent\PinterestPluginFactory;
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
        return;
    }
    throw new RuntimeException("Expected rejection: " . $name);
}
foreach (["pinterest-agent", "pinterest-agent-premium"] as $module) {
    $GLOBALS["settings"][$module] = [
        "service_url" => "https://agent.example",
        "tenant_id" => $module === "pinterest-agent" ? "one" : "premium-one",
        "viewer_token" => str_repeat("v", 40),
        "operator_token" => str_repeat("o", 40),
        "feed_token" => str_repeat("f", 40),
    ];
}
$resolver = new PinterestConnectionResolver();
$connection = $resolver->resolve("launch");
ensure($connection->tenantId === "one", "fixed tenant binding");
$GLOBALS["settings"]["pinterest-agent"]["operator_token"] = str_repeat("v", 40);
rejects(fn() => $resolver->resolve("launch"), "independent role credentials");
$GLOBALS["settings"]["pinterest-agent"]["operator_token"] = str_repeat("o", 40);
$requests = [];
$api = new PinterestAgentApiClient($connection, function ($url, $options) use (
    &$requests,
) {
    $requests[] = [$url, $options];
    return [
        "status" => 200,
        "body" => json_encode(
            $options["method"] === "GET"
                ? ["tenant_id" => "one", "mode" => "launch"]
                : ["ok" => true],
        ),
    ];
});
$api->dashboard();
$api->command(
    "prepare",
    ["actor" => "verified-owner"],
    "command_identity_1234",
);
ensure(
    $requests[0][1]["headers"]["Authorization"] ===
        "Bearer " . str_repeat("v", 40),
    "read-only credential on GET",
);
ensure(
    $requests[1][1]["headers"]["Authorization"] ===
        "Bearer " . str_repeat("o", 40),
    "operator credential on commands",
);
ensure($requests[1][1]["redirection"] === 0, "redirects disabled");
$factory = new PinterestOperationRequestFactory();
rejects(
    fn() => $factory->build(
        "launch",
        "approve-pin",
        ["identifier" => "known"],
        "owner",
    ),
    "per-Pin confirmation",
);
rejects(
    fn() => $factory->build("launch", "review", [], "owner"),
    "premium commands absent from launch",
);
$payload = $factory->build(
    "premium",
    "review",
    ["cadence" => "weekly", "tenant_id" => "forged", "actor" => "forged"],
    "verified-owner",
);
ensure(
    $payload === ["actor" => "verified-owner", "cadence" => "weekly"],
    "actor and tenant derived on server",
);
rejects(
    fn() => $factory->validateEvidence('{"operator_token":"secret"}'),
    "credential injection rejected",
);
$workspace = new PinterestWorkspaceRepository();
$workspace->saveEvidence([
    "performance" => [["observed_at" => "2026-01-01T00:00:00Z"]],
]);
ensure(
    $workspace->evidence()["performance"][0]["observed_at"] ===
        "2026-01-01T00:00:00Z",
    "source age preserved",
);
$plugin = (new PinterestPluginFactory())->create("launch");
$plugin->register();
ensure(
    isset($GLOBALS["actions"]["rest_api_init"]),
    "feed registered on REST init",
);
$request = new class {
    function get_param($key)
    {
        return "launch";
    }
    function get_header($key)
    {
        return "Bearer " . str_repeat("f", 40);
    }
};
ensure(!$plugin->authorizeFeed($request), "disabled feed denied");
$workspace->saveSettings("launch", ["enabled" => true]);
ensure(
    $plugin->authorizeFeed($request),
    "enabled feed with correct token accepted",
);
$bad = new class {
    function get_param($key)
    {
        return "launch";
    }
    function get_header($key)
    {
        return "Bearer wrong";
    }
};
ensure(!$plugin->authorizeFeed($bad), "wrong feed token denied");
$GLOBALS["owner"] = false;
rejects(fn() => $plugin->handlePost(), "non-owner mutations denied");
$GLOBALS["owner"] = true;
$GLOBALS["nonce"] = false;
rejects(fn() => $plugin->handlePost(), "invalid nonce denied");
$badApi = new PinterestAgentApiClient(
    $connection,
    fn() => [
        "status" => 200,
        "body" => '{"tenant_id":"other","mode":"launch"}',
    ],
);
rejects(fn() => $badApi->dashboard(), "service tenant mismatch");
$unavailable = new PinterestAgentApiClient(
    $connection,
    fn() => ["status" => 500, "body" => "PRIVATE_PROVIDER_BODY"],
);
rejects(
    fn() => $unavailable->dashboard(),
    "failed remote call cannot claim success",
);
echo "All Pinterest plugin boundary checks passed.\n";

$archive = new \Agency\Modules\PinterestAgent\PinterestPortableHandoffArchive();
ensure(
    substr(
        $archive->createArchive([
            "HANDOFF.md" => "Merchant handoff",
            "templates/pin.svg" => "<svg/>",
        ]),
        0,
        4,
    ) === "PK\x03\x04",
    "portable ZIP output",
);
rejects(
    fn() => $archive->createArchive(["../escape.json" => "bad"]),
    "ZIP traversal rejected",
);
rejects(
    fn() => $archive->createArchive(["script.php" => "bad"]),
    "ZIP executable files rejected",
);
