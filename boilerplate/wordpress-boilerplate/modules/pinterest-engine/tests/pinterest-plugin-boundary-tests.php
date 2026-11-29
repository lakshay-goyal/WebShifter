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
use Agency\Modules\PinterestEngine\PinterestConnectionResolver;
use Agency\Modules\PinterestEngine\PinterestAgentApiClient;
use Agency\Modules\PinterestEngine\PinterestWorkspaceRepository;
use Agency\Modules\PinterestEngine\PinterestOperationRequestFactory;
use Agency\Modules\PinterestEngine\PinterestPluginFactory;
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
$GLOBALS["feed_profile"] = $profile;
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
$connection = $resolver->resolve($profile);
ensure($connection->tenantId === $tenant, "fixed tenant binding");
$GLOBALS["settings"][$profileModule]["operator_token"] = str_repeat("v", 40);
rejects(fn() => $resolver->resolve($profile), "independent role credentials");
$GLOBALS["settings"][$profileModule]["operator_token"] = str_repeat("o", 40);
$requests = [];
$api = new PinterestAgentApiClient($connection, function ($url, $options) use (
    &$requests, $tenant, $profile,
) {
    $requests[] = [$url, $options];
    return [
        "status" => 200,
        "body" => json_encode(
            $options["method"] === "GET"
                ? ["tenant_id" => $tenant, "mode" => $profile]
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
        $profile,
        "approve-pin",
        ["identifier" => "known"],
        "owner",
    ),
    "per-Pin confirmation",
);
rejects(
    fn() => $factory->build($profile, $profile === "launch" ? "review" : "prepare", [], "owner"),
    "the other tier's commands are absent from " . $profile,
);
rejects(
    fn() => $factory->build($otherProfile, "approve-pin", ["identifier" => "known"], "owner"),
    "a profile that is not composed has no catalog",
);
$payload = $factory->build(
    $profile,
    $profile === "launch" ? "prepare" : "review",
    $profile === "launch"
        ? ["tenant_id" => "forged", "actor" => "forged"]
        : ["cadence" => "weekly", "tenant_id" => "forged", "actor" => "forged"],
    "verified-owner",
);
ensure(
    $payload["actor"] === "verified-owner" && !isset($payload["tenant_id"]),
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
$plugin = (new PinterestPluginFactory())->create($profile);
$plugin->register();
ensure(
    isset($GLOBALS["actions"]["rest_api_init"]),
    "feed registered on REST init",
);
$request = new class {
    function get_param($key)
    {
        return $GLOBALS["feed_profile"];
    }
    function get_header($key)
    {
        return "Bearer " . str_repeat("f", 40);
    }
};
ensure(!$plugin->authorizeFeed($request), "disabled feed denied");
$workspace->saveSettings($profile, ["enabled" => true]);
ensure(
    $plugin->authorizeFeed($request),
    "enabled feed with correct token accepted",
);
$bad = new class {
    function get_param($key)
    {
        return $GLOBALS["feed_profile"];
    }
    function get_header($key)
    {
        return "Bearer wrong";
    }
};
ensure(!$plugin->authorizeFeed($bad), "wrong feed token denied");
$GLOBALS["feed_profile"] = $otherProfile;
$workspace->saveSettings($otherProfile, ["enabled" => true]);
ensure(!$plugin->authorizeFeed($request), "feed denied for a profile that is not composed");
$GLOBALS["feed_profile"] = $profile;
$GLOBALS["owner"] = false;
rejects(fn() => $plugin->handlePost(), "non-owner mutations denied");
$GLOBALS["owner"] = true;
$GLOBALS["nonce"] = false;
rejects(fn() => $plugin->handlePost(), "invalid nonce denied");
$badApi = new PinterestAgentApiClient(
    $connection,
    fn() => [
        "status" => 200,
        "body" => json_encode(["tenant_id" => "other", "mode" => $profile]),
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

$archive = new \Agency\Modules\PinterestEngine\PinterestPortableHandoffArchive();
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
