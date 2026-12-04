<?php

declare(strict_types=1);
// "Erase all Pinterest data": typed confirmation, and the cleanup touches only Pinterest options and the premium job.
// No WordPress, database or network. Run: php modules/pinterest-engine/tests/pinterest-erase-all-data-tests.php

require __DIR__ . '/../src/pinterest-store-data-erasure.php';

use Agency\Modules\PinterestEngine\PinterestStoreDataErasure;

$options = [
    'agency_pinterest_launch_settings' => ['enabled' => true], 'agency_pinterest_premium_settings' => ['automatic_reviews' => true],
    'agency_pinterest_evidence' => ['x' => 1], 'agency_pinterest_catalog_preview' => [['product_id' => '1']], 'agency_pinterest_launch_dashboard' => ['value' => []],
    'agency_whatsapp_schema' => '1.0.0', 'agency_email_automation_settings' => ['a'], 'agency_agents_settings' => ['pinterest-agent' => ['secret']],
    'agency_pinterestish' => 'not ours', 'blogname' => 'Shop',
];
$unscheduled = [];
$actions = [];
function delete_option($name) { unset($GLOBALS['options'][$name]); return true; }
function wp_unschedule_hook($hook) { $GLOBALS['unscheduled'][] = 'wp:' . $hook; return 1; }
function as_unschedule_all_actions($hook, $args = [], $group = '') { $GLOBALS['unscheduled'][] = 'as:' . $hook; }
function do_action($hook, ...$args) { $GLOBALS['actions'][] = $hook; }
final class EraseTestWpdb
{
    public string $prefix = 'wp_';
    public string $options = 'wp_options';
    public function prepare($q, ...$a) { return [$q, $a]; }
    public function query($sql) { throw new RuntimeException('Pinterest owns no tables: ' . $sql); }
    public function get_col($p)
    {
        $regex = '/^' . str_replace(['\\\\_', '%'], ['_', '.*'], preg_quote($p[1][0], '/')) . '$/';
        return array_values(array_filter(array_keys($GLOBALS['options']), fn ($k) => preg_match($regex, $k)));
    }
}
$wpdb = new EraseTestWpdb();

$n = 0;
$fail = 0;
function check(bool $ok, string $label): void
{
    $ok ? $GLOBALS['n']++ : $GLOBALS['fail']++;
    echo ($ok ? 'PASS: ' : 'FAIL: ') . $label . "\n";
}

foreach (['', 'ERASE', 'erase pinterest data', 'ERASE WHATSAPP DATA'] as $typed) {
    try {
        PinterestStoreDataErasure::eraseAllPinterestData($typed);
        check(false, "Confirmation '$typed' rejected");
    } catch (InvalidArgumentException) {
        check(count($options) === 10 && $unscheduled === [], "Confirmation '$typed' rejected and nothing erased");
    }
}
$result = PinterestStoreDataErasure::eraseAllPinterestData('ERASE PINTEREST DATA');
check($result === ['options' => 5], 'Reports five Pinterest options');
check(array_keys($options) === ['agency_whatsapp_schema', 'agency_email_automation_settings', 'agency_agents_settings', 'agency_pinterestish', 'blogname'], 'Only agency_pinterest_* options are deleted; WhatsApp, email, agent settings (secrets) and look-alikes stay');
check($unscheduled === ['as:agency_pinterest_premium_hourly', 'wp:agency_pinterest_premium_hourly'], 'Only the premium review job is unscheduled');
check($actions === ['agency_pinterest_data_erased'], 'agency_pinterest_data_erased fires once');
$installer = __DIR__ . '/../../agency-agents/src/agents-schema-installer.php';
if (is_file($installer)) {
    check(str_contains((string) file_get_contents($installer), "'agency\\\\_pinterest\\\\_%'"), 'The agency-agents uninstall covers the same option pattern');
}

echo $fail ? "$n passed, $fail failed\n" : "Pinterest erase all data: $n assertions passed\n";
exit($fail ? 1 : 0);
