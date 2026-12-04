<?php
declare(strict_types=1);
// Run: php modules/pinterest-agent-premium/tests/pinterest-premium-operations-tests.php
// Premium operation catalog on the Pinterest engine's request factory; no WordPress needed.
require_once dirname(__DIR__, 2) . "/pinterest-engine/src/pinterest-wordpress-plugin.php";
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
    } catch (InvalidArgumentException $error) {
        ensure(true, $name);
        return;
    }
    throw new RuntimeException("Expected rejection: " . $name);
}
PinterestPluginFactory::registerProfile("premium", dirname(__DIR__) . "/pinterest-premium-operations.json");
$factory = new PinterestOperationRequestFactory();
$ids = array_column($factory->catalog("premium"), "id");
foreach (["review", "worker", "evaluate-experiment", "approve-pin"] as $id) {
    ensure(in_array($id, $ids, true), "premium offers " . $id);
}
foreach (["enable-scheduler", "prepare", "publish-pin", "apply-live-action"] as $id) {
    ensure(!in_array($id, $ids, true), "premium has no launch-only " . $id);
}
foreach (["hourly", "WEEKLY", "yearly", " "] as $cadence) {
    rejects(
        fn() => $factory->build("premium", "review", ["cadence" => $cadence], "owner"),
        "review rejects unknown cadence " . var_export($cadence, true),
    );
}
rejects(fn() => $factory->build("premium", "review", [], "owner"), "review requires a cadence");
foreach (["daily", "weekly", "monthly"] as $cadence) {
    ensure(
        $factory->build("premium", "review", ["cadence" => $cadence], "owner") ===
            ["actor" => "owner", "cadence" => $cadence],
        "review accepts " . $cadence,
    );
}
rejects(
    fn() => $factory->build("premium", "publish-pin", ["identifier" => "abc", "confirm" => "yes"], "owner"),
    "launch-only publish-pin is not a premium action",
);
echo "OK pinterest-premium-operations-tests\n";
