<?php

declare(strict_types=1);

namespace Agency\Agents;

/** Scheduler status for Setup and Health: runner, WP-Cron state, next runs, queue backlog and heartbeats. */
final class AgentSchedulerHealth
{
    public const LAST_HEARTBEAT_OPTION = 'agency_agents_last_heartbeat';
    public const STALE_AFTER_SECONDS = 900;

    /** Recurring heartbeat: one worker_heartbeat per active agent per 5-minute slot. */
    public static function beat(?int $now = null): int
    {
        $now ??= time();
        $slot = gmdate('YmdHi', $now - $now % 300);
        $written = 0;
        foreach (self::activeAgents() as $agent) {
            $written += AgentEventRecorder::record(['id' => "heartbeat:$agent:$slot", 'agent' => $agent, 'type' => 'worker_heartbeat', 'attrs' => ['runner' => self::runner()], 'occurred_at' => $now]) ? 1 : 0;
        }
        update_option(self::LAST_HEARTBEAT_OPTION, $now, false);
        return $written;
    }

    /** @return list<string> agents whose module is loaded on this site */
    public static function activeAgents(): array
    {
        $agents = [];
        if (class_exists('Agency\\Modules\\EmailAutomation\\EmailAutomationWordPressPlugin')) {
            $agents[] = 'email';
        }
        if (class_exists('Agency\\Modules\\WhatsAppAutomation\\WhatsAppAutomationWordPressPlugin')) {
            $agents[] = 'whatsapp';
        }
        if (class_exists('Agency\\Modules\\PinterestAgent\\PinterestWordPressPlugin')) {
            $agents[] = 'pinterest';
        }
        return $agents;
    }

    public static function runner(): string
    {
        return function_exists('as_schedule_single_action') ? 'action-scheduler' : 'wp-cron';
    }

    private static function nextRun(string $hook): ?int
    {
        if (function_exists('as_next_scheduled_action')) {
            $next = as_next_scheduled_action($hook);
            if (is_int($next)) {
                return $next;
            }
            if ($next === true) {
                return time();
            }
        }
        $next = function_exists('wp_next_scheduled') ? wp_next_scheduled($hook) : false;
        return is_int($next) ? $next : null;
    }

    /** @return array<string,mixed> */
    public static function status(): array
    {
        $now = time();
        $last = (int) get_option(self::LAST_HEARTBEAT_OPTION, 0);
        $hooks = [];
        foreach (AgentsSchemaInstaller::MODULE_HOOKS as $group => $list) {
            foreach ($list as $hook) {
                if (in_array($hook, ['agency_email_automation_step_v1', 'agency_email_automation_activity_v2', 'agency_whatsapp_worker_now'], true)) {
                    continue;
                }
                $hooks[$hook] = self::nextRun($hook);
            }
        }
        $backlog = null;
        $failed = null;
        if (function_exists('as_get_scheduled_actions')) {
            $backlog = count((array) as_get_scheduled_actions(['group' => 'agency-email-automation', 'status' => 'pending', 'date' => gmdate('Y-m-d H:i:s', $now - 300), 'date_compare' => '<=', 'per_page' => 500], 'ids'));
            $failed = count((array) as_get_scheduled_actions(['group' => 'agency-email-automation', 'status' => 'failed', 'date' => gmdate('Y-m-d H:i:s', $now - 86400), 'date_compare' => '>=', 'per_page' => 500], 'ids'));
        }
        $cronDisabled = defined('DISABLE_WP_CRON') && DISABLE_WP_CRON;
        return [
            'runner' => self::runner(),
            'wp_cron_disabled' => $cronDisabled,
            'alternate_cron' => defined('ALTERNATE_WP_CRON') && ALTERNATE_WP_CRON,
            'last_heartbeat' => $last ?: null,
            'heartbeat_ok' => $last > 0 && $now - $last <= self::STALE_AFTER_SECONDS,
            'next_runs' => $hooks,
            'overdue_email_jobs' => $backlog,
            'failed_email_jobs_24h' => $failed,
            'pinterest_pull' => get_option(PinterestAgentEventPuller::STATUS_OPTION, null),
            'site_url' => function_exists('site_url') ? site_url('/') : '',
        ];
    }

    /** Copy-paste instructions for a real system cron (recommended for production). */
    public static function cronInstructions(): array
    {
        $url = function_exists('site_url') ? rtrim(site_url('/'), '/') : 'https://example.org';
        $path = defined('ABSPATH') ? rtrim((string) ABSPATH, '/') : '/var/www/html';
        return [
            'wp-config.php' => "define('DISABLE_WP_CRON', true);",
            'crontab (WP-CLI)' => "*/5 * * * * cd $path && wp cron event run --due-now --quiet" . (self::runner() === 'action-scheduler' ? " && wp action-scheduler run --quiet" : ''),
            'crontab (HTTP)' => "*/5 * * * * curl -fsS -o /dev/null '$url/wp-cron.php?doing_wp_cron'",
        ];
    }
}
