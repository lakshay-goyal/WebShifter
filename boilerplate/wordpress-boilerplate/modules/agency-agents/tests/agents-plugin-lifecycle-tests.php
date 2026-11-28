<?php

declare(strict_types=1);
// Plugin lifecycle: activation tables + schema version, upgrades, deactivate/activate job suspension, opt-in uninstall.
// No WordPress or database: options, transients, $wpdb, dbDelta and the schedulers are in-memory stubs.
// Run: php modules/agency-agents/tests/agents-plugin-lifecycle-tests.php

$abspath = sys_get_temp_dir() . '/agency-agents-lifecycle-' . getmypid() . '/';
@mkdir($abspath . 'wp-admin/includes', 0777, true);
file_put_contents($abspath . 'wp-admin/includes/upgrade.php', "<?php\n");
define('ABSPATH', $abspath);
register_shutdown_function(static function () use ($abspath): void {
    @unlink($abspath . 'wp-admin/includes/upgrade.php');
    @rmdir($abspath . 'wp-admin/includes');
    @rmdir($abspath . 'wp-admin');
    @rmdir($abspath);
});

$GLOBALS['options'] = [];
$GLOBALS['transients'] = [];
$GLOBALS['dbdelta'] = [];
$GLOBALS['schedule'] = [];
$GLOBALS['schedule_id'] = 0;

function get_option($k, $d = false) { return array_key_exists($k, $GLOBALS['options']) ? $GLOBALS['options'][$k] : $d; }
function update_option($k, $v, $a = null) { $GLOBALS['options'][$k] = $v; return true; }
function add_option($k, $v = '', $deprecated = '', $a = null) { if (array_key_exists($k, $GLOBALS['options'])) { return false; } $GLOBALS['options'][$k] = $v; return true; }
function delete_option($k) { $had = array_key_exists($k, $GLOBALS['options']); unset($GLOBALS['options'][$k]); return $had; }
function get_transient($k) { return $GLOBALS['transients'][$k] ?? false; }
function set_transient($k, $v, $ttl = 0) { $GLOBALS['transients'][$k] = $v; return true; }
function delete_transient($k) { unset($GLOBALS['transients'][$k]); return true; }
function dbDelta($sql) { $GLOBALS['dbdelta'][] = $sql; return []; }

final class FakeSchedule { public function __construct(private int $at) {} public function get_date(): DateTime { return (new DateTime())->setTimestamp($this->at); } }
final class FakeAction
{
    public function __construct(private array $row) {}
    public function get_args(): array { return $this->row['args']; }
    public function get_schedule(): FakeSchedule { return new FakeSchedule($this->row['at']); }
}
function as_has_scheduled_action($hook, $args = null, $group = '') {
    foreach ($GLOBALS['schedule'] as $row) {
        if ($row['hook'] === $hook && ($group === '' || $row['group'] === $group)) { return true; }
    }
    return false;
}
function as_schedule_recurring_action($at, $interval, $hook, $args = [], $group = '', $unique = false) {
    $id = ++$GLOBALS['schedule_id'];
    $GLOBALS['schedule'][$id] = ['hook' => $hook, 'args' => $args, 'group' => $group, 'at' => $at, 'interval' => $interval];
    return $id;
}
function as_schedule_single_action($at, $hook, $args = [], $group = '', $unique = false) {
    $id = ++$GLOBALS['schedule_id'];
    $GLOBALS['schedule'][$id] = ['hook' => $hook, 'args' => $args, 'group' => $group, 'at' => $at, 'interval' => 0];
    return $id;
}
function as_get_scheduled_actions($query = [], $format = 'OBJECT') {
    $out = [];
    foreach ($GLOBALS['schedule'] as $id => $row) {
        if (!isset($query['hook']) || $row['hook'] === $query['hook']) { $out[$id] = new FakeAction($row); }
    }
    return $out;
}
function as_unschedule_all_actions($hook, $args = [], $group = '') {
    foreach ($GLOBALS['schedule'] as $id => $row) {
        if (($hook === '' || $row['hook'] === $hook) && ($group === '' || $row['group'] === $group)) { unset($GLOBALS['schedule'][$id]); }
    }
}
$GLOBALS['wp_unscheduled'] = [];
function wp_unschedule_hook($hook) { $GLOBALS['wp_unscheduled'][$hook] = true; return 0; }

final class FakeWpdb
{
    public string $prefix = 'wp_';
    public string $options = 'wp_options';
    public string $postmeta = 'wp_postmeta';
    public string $usermeta = 'wp_usermeta';
    public string $last_error = '';
    /** @var list<string> */
    public array $queries = [];
    public function get_charset_collate(): string { return 'DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci'; }
    public function prepare(string $sql, ...$args): string
    {
        $args = isset($args[0]) && is_array($args[0]) ? $args[0] : $args;
        foreach ($args as $arg) {
            $sql = preg_replace('/%s/', "'" . addslashes((string) $arg) . "'", $sql, 1);
        }
        return $sql;
    }
    public function query(string $sql): int { $this->queries[] = $sql; return 1; }
    public function get_col(string $sql): array
    {
        $this->queries[] = $sql;
        if (!preg_match("/option_name LIKE '((?:[^'\\\\]|\\\\.)*)'/", $sql, $m)) {
            return [];
        }
        $like = stripslashes($m[1]);
        $regex = '';
        for ($i = 0, $n = strlen($like); $i < $n; $i++) {
            $c = $like[$i];
            if ($c === '\\' && $i + 1 < $n) { $regex .= preg_quote($like[++$i], '/'); }
            elseif ($c === '%') { $regex .= '.*'; }
            elseif ($c === '_') { $regex .= '.'; }
            else { $regex .= preg_quote($c, '/'); }
        }
        return array_values(array_filter(array_keys($GLOBALS['options']), static fn ($k) => preg_match('/^' . $regex . '$/s', (string) $k) === 1));
    }
}
$GLOBALS['wpdb'] = new FakeWpdb();

require __DIR__ . '/../src/agent-secret-box.php';
require __DIR__ . '/../src/agent-settings-store.php';
require __DIR__ . '/../src/agent-event-store.php';
require __DIR__ . '/../src/agents-schema-installer.php';
require __DIR__ . '/../../marketing-data/src/marketing-history-record-repository.php';
require __DIR__ . '/../../whatsapp-automation/src/whatsapp-conversation-record-repository.php';

use Agency\Agents\AgentsSchemaInstaller;

$passed = 0;
function check(bool $ok, string $what): void
{
    global $passed;
    if (!$ok) {
        fwrite(STDERR, "FAIL: $what\n");
        exit(1);
    }
    $passed++;
}

/** @return list<string> column names of the CREATE TABLE statement for $table */
function columnsOf(string $table): array
{
    foreach ($GLOBALS['dbdelta'] as $sql) {
        if (preg_match('/CREATE TABLE ' . preg_quote($table, '/') . ' \((.*)\)[^)]*;$/s', trim($sql), $m)) {
            $columns = [];
            foreach (preg_split('/,\s*\n/', $m[1]) as $line) {
                $line = trim($line);
                if ($line !== '' && !preg_match('/^(PRIMARY KEY|KEY|UNIQUE)/i', $line) && preg_match('/^([a-z_]+)\s/', $line, $c)) {
                    $columns[] = $c[1];
                }
            }
            return $columns;
        }
    }
    return [];
}
function tablesCreated(): array
{
    $tables = [];
    foreach ($GLOBALS['dbdelta'] as $sql) {
        if (preg_match('/CREATE TABLE (\S+)/', $sql, $m)) { $tables[] = $m[1]; }
    }
    return $tables;
}

// --- activate -------------------------------------------------------------------------------------------------
AgentsSchemaInstaller::activate(false);
$tables = tablesCreated();
foreach (['wp_agency_agent_event', 'wp_agency_agent_metric_daily', 'wp_agency_marketing', 'wp_agency_whatsapp'] as $table) {
    check(in_array($table, $tables, true), "activate creates $table");
}
$schema = json_decode((string) file_get_contents(__DIR__ . '/../../../contracts/agency/telemetry/agent-event.schema.json'), true);
$contract = array_keys($schema['properties']);
$eventColumns = columnsOf('wp_agency_agent_event');
sort($contract);
$sortedEvent = $eventColumns;
sort($sortedEvent);
check($sortedEvent === $contract, 'agent_event columns equal the contract properties: ' . implode(',', $eventColumns));
check(columnsOf('wp_agency_agent_metric_daily') === ['tenant', 'agent', 'metric', 'day', 'value'], 'agent_metric_daily columns are {tenant, agent, metric, day, value}');
check(str_contains(implode("\n", $GLOBALS['dbdelta']), 'PRIMARY KEY  (tenant,id)'), 'event table primary key is (tenant,id) with dbDelta double space');
check(get_option(AgentsSchemaInstaller::VERSION_OPTION) === AgentsSchemaInstaller::SCHEMA_VERSION, 'activate stores the schema version');
check(get_option('agency_marketing_schema') === '1.0.0' && get_option('agency_whatsapp_schema') === '1.0.0', 'channel tables record their own schema versions');
check(is_string(get_option('agency_agents_encryption_key')) && strlen((string) base64_decode((string) get_option('agency_agents_encryption_key'), true)) === 32, 'activate creates a 32-byte encryption key');
$recurring = array_values(array_map(static fn ($r) => $r['hook'], array_filter($GLOBALS['schedule'], static fn ($r) => $r['group'] === 'agency-agents')));
sort($recurring);
check($recurring === ['agency_agents_heartbeat', 'agency_agents_pinterest_pull', 'agency_agents_rollup'], 'activate schedules the recurring platform work');
$keyBefore = get_option('agency_agents_encryption_key');
AgentsSchemaInstaller::activate(false);
check(count($GLOBALS['schedule']) === 3, 're-activating does not duplicate recurring actions');
check(get_option('agency_agents_encryption_key') === $keyBefore, 're-activating keeps the encryption key');

// --- maybeUpgrade -----------------------------------------------------------------------------------------------
$GLOBALS['dbdelta'] = [];
check(AgentsSchemaInstaller::maybeUpgrade() === false && $GLOBALS['dbdelta'] === [], 'maybeUpgrade is a no-op when the schema is current');
update_option(AgentsSchemaInstaller::VERSION_OPTION, '0.0.0');
check(AgentsSchemaInstaller::maybeUpgrade() === true, 'maybeUpgrade runs from 0.0.0');
check(in_array('wp_agency_agent_event', tablesCreated(), true), 'upgrade from 0.0.0 runs the 1.0.0 dbDelta routine');
check(get_option(AgentsSchemaInstaller::VERSION_OPTION) === '1.0.0', 'upgrade stores the new version');
check(!isset($GLOBALS['transients']['agency_agents_upgrading']), 'upgrade releases its lock');
$GLOBALS['dbdelta'] = [];
delete_option(AgentsSchemaInstaller::VERSION_OPTION);
check(AgentsSchemaInstaller::maybeUpgrade() === true && tablesCreated() !== [], 'maybeUpgrade installs when no version is stored');
$GLOBALS['dbdelta'] = [];
update_option(AgentsSchemaInstaller::VERSION_OPTION, '0.0.0');
set_transient('agency_agents_upgrading', 1);
check(AgentsSchemaInstaller::maybeUpgrade() === false && $GLOBALS['dbdelta'] === [], 'a concurrent upgrade lock defers the upgrade');
delete_transient('agency_agents_upgrading');
AgentsSchemaInstaller::maybeUpgrade();

// --- deactivate / activate --------------------------------------------------------------------------------------
$later = time() + 7200;
as_schedule_single_action($later, 'agency_email_automation_step_v1', ['job' => 'cart-1', 'step' => 's2'], 'agency-email-automation');
as_schedule_single_action($later + 60, 'agency_email_automation_activity_v2', ['user' => 7], 'agency-email-automation');
as_schedule_recurring_action(time(), 3600, 'agency_email_automation_daily_v2', [], 'agency-email-automation');
as_schedule_recurring_action(time(), 300, 'agency_whatsapp_worker', [], 'agency-whatsapp');
as_schedule_recurring_action(time(), 3600, 'agency_marketing_maintenance', [], '');
AgentsSchemaInstaller::deactivate(false);
$suspended = get_option(AgentsSchemaInstaller::SUSPENDED_JOBS_OPTION);
check(is_array($suspended) && count($suspended) === 2, 'deactivate suspends the two pending customer email jobs');
check($suspended[0]['args'] === ['job' => 'cart-1', 'step' => 's2'] && $suspended[0]['at'] === $later, 'suspended job keeps its args and time');
check($GLOBALS['schedule'] === [], 'deactivate clears every scheduled action');
check(isset($GLOBALS['wp_unscheduled']['agency_agents_heartbeat'], $GLOBALS['wp_unscheduled']['agency_email_automation_step_v1']), 'deactivate clears WP-Cron hooks too');
AgentsSchemaInstaller::activate(false);
$restored = array_values(array_filter($GLOBALS['schedule'], static fn ($r) => str_starts_with($r['hook'], 'agency_email_automation_')));
check(count($restored) === 2, 'activate restores the suspended jobs');
check($restored[0]['args'] === ['job' => 'cart-1', 'step' => 's2'] && $restored[0]['at'] === $later && $restored[0]['group'] === 'agency-email-automation', 'restored job keeps args, time and group');
check(get_option(AgentsSchemaInstaller::SUSPENDED_JOBS_OPTION, 'gone') === 'gone', 'restore deletes the suspended-jobs option');
check(count(array_filter($GLOBALS['schedule'], static fn ($r) => $r['group'] === 'agency-agents')) === 3, 'activate reschedules recurring work after a deactivate');

// --- uninstall --------------------------------------------------------------------------------------------------
update_option('agency_email_automation_settings', ['x' => 1]);
update_option('agency_whatsapp_inbox', ['y' => 1]);
update_option('agency_pinterest_tokens', 'z');
update_option('blogname', 'Shop');
update_option(AgentsSchemaInstaller::SUSPENDED_JOBS_OPTION, [['hook' => 'agency_email_automation_step_v1', 'args' => [], 'at' => 1]]);
$GLOBALS['wpdb']->queries = [];
$result = AgentsSchemaInstaller::uninstall();
check($result['removed'] === false && $result['tables'] === 0, 'uninstall keeps data when the client did not opt in');
check(array_filter($GLOBALS['wpdb']->queries, static fn ($q) => str_contains($q, 'DROP') || str_contains($q, 'DELETE')) === [], 'no DROP or DELETE runs without opt-in');
check(get_option(AgentsSchemaInstaller::VERSION_OPTION) === '1.0.0' && get_option('agency_email_automation_settings') === ['x' => 1], 'options survive an uninstall without opt-in');
check($GLOBALS['schedule'] === [], 'uninstall always clears scheduled work');
check(get_option(AgentsSchemaInstaller::SUSPENDED_JOBS_OPTION, 'gone') === 'gone', 'uninstall always drops suspended jobs');

update_option('agency_agents_settings', ['values' => ['agency-agents' => ['remove_data_on_uninstall' => true]], 'secrets' => []]);
$GLOBALS['wpdb']->queries = [];
$result = AgentsSchemaInstaller::uninstall();
check($result['removed'] === true && $result['tables'] === 4, 'opted-in uninstall removes data');
$queries = implode("\n", $GLOBALS['wpdb']->queries);
foreach (['wp_agency_agent_event', 'wp_agency_agent_metric_daily', 'wp_agency_marketing', 'wp_agency_whatsapp'] as $table) {
    check(str_contains($queries, 'DROP TABLE IF EXISTS ' . $table), "opted-in uninstall drops $table");
}
foreach (['agency_agents_settings', 'agency_agents_schema_version', 'agency_agents_encryption_key', 'agency_email_automation_settings', 'agency_whatsapp_inbox', 'agency_pinterest_tokens', 'agency_marketing_schema', 'agency_whatsapp_schema'] as $option) {
    check(get_option($option, 'gone') === 'gone', "opted-in uninstall deletes option $option");
}
check(get_option('blogname') === 'Shop', 'uninstall leaves unrelated options alone');
check(str_contains($queries, "DELETE FROM wp_postmeta WHERE meta_key = '_agency_email_notify_me'"), 'opted-in uninstall removes back-in-stock post meta');
check(str_contains($queries, 'DELETE FROM wp_usermeta WHERE meta_key LIKE'), 'opted-in uninstall removes agent user meta');

// --- packaged plugin files -------------------------------------------------------------------------------------
$main = (string) file_get_contents(__DIR__ . '/../plugin/agency-agents.php');
check(str_contains($main, 'register_activation_hook') && str_contains($main, 'register_deactivation_hook'), 'plugin registers activation and deactivation hooks');
check(str_contains($main, "class_exists('Agency\\\\Modules\\\\EmailAutomation\\\\EmailAutomationWordPressPlugin', false)"), 'plugin detects the mu composition without autoloading');
check(str_contains((string) file_get_contents(__DIR__ . '/../plugin/uninstall.php'), "defined('WP_UNINSTALL_PLUGIN')"), 'uninstall.php is guarded');

echo "agents plugin lifecycle tests: $passed passed\n";
