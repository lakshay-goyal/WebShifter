<?php

declare(strict_types=1);

namespace Agency\Agents;

/**
 * Lifecycle of the Agency Agents data: dbDelta migrations with a stored schema version, upgrade routines, scheduled
 * work, deactivation and opt-in data removal on uninstall.
 *
 * As an installable plugin, activate()/deactivate() run from the activation hooks and uninstall.php calls
 * uninstall(). As an mu-plugin module there are no activation hooks, so maybeUpgrade() runs the same migrations
 * on the first request after a version change.
 */
final class AgentsSchemaInstaller
{
    public const SCHEMA_VERSION = '1.0.0';
    public const VERSION_OPTION = 'agency_agents_schema_version';
    public const GROUP = 'agency-agents';
    public const HEARTBEAT_HOOK = 'agency_agents_heartbeat';
    public const ROLLUP_HOOK = 'agency_agents_rollup';
    public const PINTEREST_PULL_HOOK = 'agency_agents_pinterest_pull';
    public const SUSPENDED_JOBS_OPTION = 'agency_agents_suspended_jobs';
    public const REMOVE_DATA_KEY = 'remove_data_on_uninstall';

    /** Recurring hooks this platform owns => interval seconds. */
    public const RECURRING = [self::HEARTBEAT_HOOK => 300, self::ROLLUP_HOOK => 86400, self::PINTEREST_PULL_HOOK => 3600];

    /** Every scheduled hook the bundled modules register, by Action Scheduler group. */
    public const MODULE_HOOKS = [
        'agency-email-automation' => ['agency_email_automation_step_v1', 'agency_email_automation_activity_v2', 'agency_email_automation_daily_v2', 'agency_email_automation_maintenance_v2'],
        'agency-whatsapp' => ['agency_whatsapp_worker', 'agency_whatsapp_worker_now', 'agency_whatsapp_retention'],
        '' => ['agency_marketing_incoming', 'agency_marketing_maintenance'],
        self::GROUP => [self::HEARTBEAT_HOOK, self::ROLLUP_HOOK, self::PINTEREST_PULL_HOOK],
    ];
    /** Hooks that carry per-customer arguments and are restored after a deactivate/activate cycle. */
    private const SUSPENDABLE = ['agency_email_automation_step_v1', 'agency_email_automation_activity_v2'];

    private static ?bool $installed = null;

    public static function isInstalled(): bool
    {
        return self::$installed ??= function_exists('get_option') && get_option(self::VERSION_OPTION) === self::SCHEMA_VERSION;
    }

    public static function eventTableSql(string $table, string $collation): string
    {
        return "CREATE TABLE $table (
            id varchar(191) NOT NULL,
            tenant varchar(191) NOT NULL,
            agent varchar(16) NOT NULL,
            type varchar(32) NOT NULL,
            package_rev varchar(100) DEFAULT NULL,
            workflow_id varchar(191) DEFAULT NULL,
            step_id varchar(191) DEFAULT NULL,
            customer_ref varchar(64) DEFAULT NULL,
            order_id varchar(191) DEFAULT NULL,
            revenue decimal(18,4) DEFAULT NULL,
            currency varchar(3) DEFAULT NULL,
            attrs text DEFAULT NULL,
            occurred_at datetime NOT NULL,
            PRIMARY KEY  (tenant,id),
            KEY tenant_agent_type_occurred (tenant,agent,type,occurred_at),
            KEY tenant_customer_ref (tenant,customer_ref)
        ) $collation;";
    }

    public static function metricTableSql(string $table, string $collation): string
    {
        return "CREATE TABLE $table (
            tenant varchar(191) NOT NULL,
            agent varchar(16) NOT NULL,
            metric varchar(32) NOT NULL,
            day date NOT NULL,
            value decimal(20,4) NOT NULL DEFAULT 0,
            PRIMARY KEY  (tenant,agent,metric,day),
            KEY tenant_day (tenant,day)
        ) $collation;";
    }

    /** version => routine; each runs once, in order, when the stored version is older. */
    public static function upgrades(): array
    {
        return [
            '1.0.0' => static function (): void {
                self::createTables();
            },
        ];
    }

    public static function createTables(): void
    {
        global $wpdb;
        if (!function_exists('dbDelta')) {
            require_once ABSPATH . 'wp-admin/includes/upgrade.php';
        }
        $collation = $wpdb->get_charset_collate();
        dbDelta(self::eventTableSql(WpdbAgentEventStore::eventTable(), $collation));
        dbDelta(self::metricTableSql(WpdbAgentEventStore::metricTable(), $collation));
        if (!empty($wpdb->last_error)) {
            throw new \RuntimeException('Agency Agents tables could not be created: ' . $wpdb->last_error);
        }
        // Tables owned by the channel modules use their own version options; create them now too.
        if (class_exists('Agency\\Modules\\MarketingData\\MarketingHistoryRecordRepository')) {
            (new \Agency\Modules\MarketingData\MarketingHistoryRecordRepository())->ensureDatabaseTableExists();
        }
        if (class_exists('Agency\\Modules\\WhatsAppAutomation\\WhatsAppConversationRecordRepository')) {
            (new \Agency\Modules\WhatsAppAutomation\WhatsAppConversationRecordRepository())->ensureDatabaseTableExists();
        }
    }

    /** Run pending upgrade routines; safe to call on every request (one option read when current). */
    public static function maybeUpgrade(): bool
    {
        $stored = (string) get_option(self::VERSION_OPTION, '0.0.0');
        if ($stored === self::SCHEMA_VERSION) {
            return false;
        }
        if (get_transient('agency_agents_upgrading')) {
            return false;
        }
        set_transient('agency_agents_upgrading', 1, 300);
        try {
            foreach (self::upgrades() as $version => $routine) {
                if (version_compare($stored, $version, '<')) {
                    $routine();
                    update_option(self::VERSION_OPTION, $version, true);
                    $stored = $version;
                }
            }
            update_option(self::VERSION_OPTION, self::SCHEMA_VERSION, true);
            self::$installed = true;
            return true;
        } catch (\Throwable $error) {
            if (function_exists('agency_log')) {
                agency_log('agency-agents', 'Schema upgrade failed', ['error' => $error->getMessage()]);
            }
            return false;
        } finally {
            delete_transient('agency_agents_upgrading');
        }
    }

    public static function activate(bool $networkWide = false): void
    {
        self::forEachSite($networkWide, static function (): void {
            delete_transient('agency_agents_upgrading');
            self::maybeUpgrade();
            AgentSecretBox::keys(true);
            self::scheduleRecurringWork();
            self::restoreSuspendedJobs();
        });
    }

    public static function deactivate(bool $networkWide = false): void
    {
        self::forEachSite($networkWide, static function (): void {
            self::suspendCustomerJobs();
            self::clearScheduledWork();
        });
    }

    public static function scheduleRecurringWork(): void
    {
        foreach (self::RECURRING as $hook => $interval) {
            if (function_exists('as_schedule_recurring_action') && function_exists('as_has_scheduled_action')) {
                if (!as_has_scheduled_action($hook, [], self::GROUP)) {
                    as_schedule_recurring_action(time() + min(300, $interval), $interval, $hook, [], self::GROUP, true);
                }
            } elseif (function_exists('wp_next_scheduled') && !wp_next_scheduled($hook)) {
                wp_schedule_event(time() + min(300, $interval), $interval >= 86400 ? 'daily' : ($interval >= 3600 ? 'hourly' : 'agency_agents_five_minutes'), $hook);
            }
        }
    }

    /** Keep pending customer sequence steps so a deactivate/activate cycle does not lose them. */
    public static function suspendCustomerJobs(): int
    {
        $jobs = [];
        if (function_exists('as_get_scheduled_actions')) {
            foreach (self::SUSPENDABLE as $hook) {
                foreach (as_get_scheduled_actions(['hook' => $hook, 'status' => 'pending', 'per_page' => 5000]) as $action) {
                    if (is_object($action) && method_exists($action, 'get_args')) {
                        $date = method_exists($action, 'get_schedule') && $action->get_schedule() && method_exists($action->get_schedule(), 'get_date') ? $action->get_schedule()->get_date() : null;
                        $jobs[] = ['hook' => $hook, 'args' => $action->get_args(), 'at' => $date ? $date->getTimestamp() : time()];
                    }
                }
            }
        }
        if (function_exists('_get_cron_array')) {
            foreach ((array) _get_cron_array() as $timestamp => $hooks) {
                foreach (self::SUSPENDABLE as $hook) {
                    foreach ((array) ($hooks[$hook] ?? []) as $event) {
                        $jobs[] = ['hook' => $hook, 'args' => $event['args'] ?? [], 'at' => (int) $timestamp];
                    }
                }
            }
        }
        $jobs = array_slice($jobs, 0, 5000);
        update_option(self::SUSPENDED_JOBS_OPTION, $jobs, false);
        return count($jobs);
    }

    public static function restoreSuspendedJobs(): int
    {
        $jobs = get_option(self::SUSPENDED_JOBS_OPTION, []);
        $restored = 0;
        foreach (is_array($jobs) ? $jobs : [] as $job) {
            if (!in_array($job['hook'] ?? '', self::SUSPENDABLE, true) || !is_array($job['args'] ?? null)) {
                continue;
            }
            // A late step keeps its original time; the runtime records it as expired (re-queueable), never sends late.
            $when = max(time(), (int) $job['at']);
            if (function_exists('as_schedule_single_action')) {
                $restored += as_schedule_single_action($when, $job['hook'], $job['args'], 'agency-email-automation', true) ? 1 : 0;
            } elseif (function_exists('wp_schedule_single_event')) {
                $restored += wp_schedule_single_event($when, $job['hook'], $job['args']) === true ? 1 : 0;
            }
        }
        delete_option(self::SUSPENDED_JOBS_OPTION);
        return $restored;
    }

    public static function clearScheduledWork(): void
    {
        foreach (self::MODULE_HOOKS as $group => $hooks) {
            if (function_exists('as_unschedule_all_actions')) {
                if ($group !== '') {
                    as_unschedule_all_actions('', [], $group);
                }
                foreach ($hooks as $hook) {
                    as_unschedule_all_actions($hook);
                }
            }
            if (function_exists('wp_unschedule_hook')) {
                foreach ($hooks as $hook) {
                    wp_unschedule_hook($hook);
                }
            }
        }
    }

    public static function removeDataRequested(): bool
    {
        $settings = get_option(AgentSettingsStore::OPTION, []);
        return !empty($settings['values']['agency-agents'][self::REMOVE_DATA_KEY]);
    }

    /**
     * Called by uninstall.php. Removes tables, options and customer meta only when the client opted in
     * (Setup → General → "Delete all agent data when the plugin is uninstalled"). Otherwise keeps everything so a
     * reinstall continues where it left off. Scheduled work is always cleared.
     * @return array{removed:bool, tables:int, options:int}
     */
    public static function uninstall(): array
    {
        $result = ['removed' => false, 'tables' => 0, 'options' => 0];
        self::forEachSite(true, static function () use (&$result): void {
            self::clearScheduledWork();
            delete_option(self::SUSPENDED_JOBS_OPTION);
            if (!self::removeDataRequested()) {
                return;
            }
            global $wpdb;
            $result['removed'] = true;
            foreach (['agency_agent_event', 'agency_agent_metric_daily', 'agency_marketing', 'agency_whatsapp'] as $table) {
                $wpdb->query('DROP TABLE IF EXISTS ' . $wpdb->prefix . $table);
                $result['tables']++;
            }
            foreach (['agency\\_email\\_%', 'agency\\_whatsapp\\_%', 'agency\\_marketing\\_%', 'agency\\_pinterest\\_%', 'agency\\_agents\\_%'] as $like) {
                $names = (array) $wpdb->get_col($wpdb->prepare("SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s", $like));
                foreach ($names as $name) {
                    delete_option($name);
                    $result['options']++;
                }
            }
            $wpdb->query($wpdb->prepare("DELETE FROM {$wpdb->postmeta} WHERE meta_key = %s", '_agency_email_notify_me'));
        });
        if ($result['removed']) {
            global $wpdb;
            // User meta is network-wide on multisite; remove it once.
            $wpdb->query($wpdb->prepare("DELETE FROM {$wpdb->usermeta} WHERE meta_key LIKE %s", 'agency\\_email\\_%'));
        }
        return $result;
    }

    private static function forEachSite(bool $all, callable $callback): void
    {
        if ($all && function_exists('is_multisite') && is_multisite() && function_exists('get_sites')) {
            foreach (get_sites(['fields' => 'ids', 'number' => 0]) as $siteId) {
                switch_to_blog((int) $siteId);
                self::$installed = null;
                AgentSettingsStore::flush();
                try {
                    $callback();
                } finally {
                    restore_current_blog();
                }
            }
            self::$installed = null;
            AgentSettingsStore::flush();
            return;
        }
        $callback();
    }
}
