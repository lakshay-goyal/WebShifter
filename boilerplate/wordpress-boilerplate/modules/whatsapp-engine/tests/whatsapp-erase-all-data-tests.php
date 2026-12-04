<?php

declare(strict_types=1);
// "Erase all WhatsApp data": typed confirmation, and the cleanup touches only WhatsApp tables, options and jobs.
// No WordPress, database or network. Run: php modules/whatsapp-engine/tests/whatsapp-erase-all-data-tests.php

require __DIR__ . '/../src/whatsapp-store-data-erasure.php';

use Agency\Modules\WhatsAppEngine\WhatsAppStoreDataErasure;

$options = [
    'agency_whatsapp_schema' => '1.0.0', 'agency_whatsapp_marketing_outreach_owner' => 'x', 'agency_whatsapp_premium_enabled' => '1',
    'agency_email_automation_settings' => ['a'], 'agency_marketing_schema' => '1.0.0', 'agency_pinterest_launch_settings' => ['b'],
    'agency_agents_settings' => ['c'], 'agency_whatsappish' => 'not ours', 'blogname' => 'Shop',
];
$tables = ['wp_agency_whatsapp', 'wp_agency_marketing', 'wp_agency_agent_event', 'wp_posts'];
$unscheduled = [];
$actions = [];
function delete_option($name) { unset($GLOBALS['options'][$name]); return true; }
function wp_unschedule_hook($hook) { $GLOBALS['unscheduled'][] = 'wp:' . $hook; return 1; }
function as_unschedule_all_actions($hook, $args = [], $group = '') { $GLOBALS['unscheduled'][] = 'as:' . $hook . '|' . $group; }
function do_action($hook, ...$args) { $GLOBALS['actions'][] = $hook; }
final class EraseTestWpdb
{
    public string $prefix = 'wp_';
    public string $options = 'wp_options';
    public function prepare($q, ...$a) { return [$q, $a]; }
    public function query($sql)
    {
        if (preg_match('/^DROP TABLE IF EXISTS (\w+)$/', (string) $sql, $m)) {
            $GLOBALS['tables'] = array_values(array_diff($GLOBALS['tables'], [$m[1]]));
            return true;
        }
        throw new RuntimeException('Unexpected query: ' . $sql);
    }
    public function get_col($p)
    {
        // SQL LIKE with \_ escapes and a trailing %.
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

foreach (['', 'erase', 'erase whatsapp data', 'ERASE PINTEREST DATA'] as $typed) {
    try {
        WhatsAppStoreDataErasure::eraseAllWhatsAppData($typed);
        check(false, "Confirmation '$typed' rejected");
    } catch (InvalidArgumentException) {
        check(count($options) === 9 && count($tables) === 4 && $unscheduled === [], "Confirmation '$typed' rejected and nothing erased");
    }
}

$result = WhatsAppStoreDataErasure::eraseAllWhatsAppData('  ERASE WHATSAPP DATA ');
check($result === ['tables' => 1, 'options' => 3], 'Reports one table and three WhatsApp options');
check($tables === ['wp_agency_marketing', 'wp_agency_agent_event', 'wp_posts'], 'Only the WhatsApp table is dropped');
check(array_keys($options) === ['agency_email_automation_settings', 'agency_marketing_schema', 'agency_pinterest_launch_settings', 'agency_agents_settings', 'agency_whatsappish', 'blogname'], 'Only agency_whatsapp_* options are deleted; email, marketing, Pinterest, agents and look-alike options stay');
check(in_array('as:|agency-whatsapp', $unscheduled, true) && in_array('wp:agency_whatsapp_worker', $unscheduled, true) && in_array('wp:agency_whatsapp_retention', $unscheduled, true) && in_array('wp:agency_whatsapp_worker_now', $unscheduled, true), 'WhatsApp jobs are unscheduled (cron and Action Scheduler group)');
check(count(array_filter($unscheduled, fn ($u) => !str_contains($u, 'whatsapp'))) === 0, 'No other module\'s jobs are unscheduled');
check($actions === ['agency_whatsapp_data_erased'], 'agency_whatsapp_data_erased fires once');

// Same scope as the agency-agents uninstall cleanup (when that module ships in this client).
$installer = __DIR__ . '/../../agency-agents/src/agents-schema-installer.php';
if (is_file($installer)) {
    require $installer;
    check(\Agency\Agents\AgentsSchemaInstaller::MODULE_HOOKS[WhatsAppStoreDataErasure::HOOK_GROUP] === WhatsAppStoreDataErasure::HOOKS, 'Hooks match AgentsSchemaInstaller::MODULE_HOOKS[agency-whatsapp]');
    $source = (string) file_get_contents($installer);
    check(str_contains($source, "'agency_whatsapp']") && str_contains($source, "'agency\\\\_whatsapp\\\\_%'"), 'The installer uninstall covers the same table and option pattern');
}

echo $fail ? "$n passed, $fail failed\n" : "WhatsApp erase all data: $n assertions passed\n";
exit($fail ? 1 : 0);
