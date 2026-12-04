<?php

declare(strict_types=1);

namespace Agency\Agents;

if (!defined('ABSPATH')) {
    exit;
}

require_once __DIR__ . '/agent-secret-box.php';
require_once __DIR__ . '/agent-settings-store.php';
require_once __DIR__ . '/agent-event-store.php';
require_once __DIR__ . '/agent-event-recorder.php';
require_once __DIR__ . '/agents-schema-installer.php';
require_once __DIR__ . '/agent-metric-rollup.php';
require_once __DIR__ . '/agent-order-attribution.php';
require_once __DIR__ . '/pinterest-agent-event-puller.php';
require_once __DIR__ . '/agent-scheduler-health.php';
require_once __DIR__ . '/email-domain-authentication-check.php';
require_once __DIR__ . '/agent-package-library.php';
require_once __DIR__ . '/agents-privacy.php';
require_once __DIR__ . '/agents-setup-wizard.php';
require_once __DIR__ . '/agency-agents-functions.php';
require_once __DIR__ . '/agent-plugin-hub.php';
if (is_file(__DIR__ . '/agents-dashboard.php')) {
    require_once __DIR__ . '/agents-dashboard.php';
}

/** Wires the platform layer once, whether it loads as an mu-plugin module or as the Agency Agents plugin. */
final class AgencyAgentsPlatform
{
    public const VERSION = '1.0.0';
    public const TEXT_DOMAIN = 'agency-agents';
    private static bool $booted = false;

    public static function boot(string $mode, string $file): void
    {
        if (self::$booted) {
            return;
        }
        self::$booted = true;
        if (!defined('AGENCY_AGENTS_LOADED')) {
            define('AGENCY_AGENTS_LOADED', $mode);
        }
        add_action('init', static function () use ($mode, $file): void {
            if ($mode === 'plugin') {
                load_plugin_textdomain(self::TEXT_DOMAIN, false, dirname(plugin_basename($file)) . '/languages');
            } elseif (function_exists('load_muplugin_textdomain')) {
                load_muplugin_textdomain(self::TEXT_DOMAIN, dirname(plugin_basename($file)) . '/languages');
            }
        }, 0);
        add_filter('cron_schedules', static function (array $schedules): array {
            $schedules['agency_agents_five_minutes'] = ['interval' => 300, 'display' => 'Every five minutes (Agency Agents)'];
            return $schedules;
        });
        // Plugin updates replace files without re-running activation; mu-plugins never activate. Upgrade on demand.
        add_action('init', [AgentsSchemaInstaller::class, 'maybeUpgrade'], 1);
        add_action('init', static function (): void {
            if (AgentsSchemaInstaller::isInstalled() && !get_transient('agency_agents_schedule_checked')) {
                set_transient('agency_agents_schedule_checked', 1, 3600);
                AgentsSchemaInstaller::scheduleRecurringWork();
            }
        }, 20);
        add_action(AgentsSchemaInstaller::HEARTBEAT_HOOK, [AgentSchedulerHealth::class, 'beat']);
        add_action(AgentsSchemaInstaller::ROLLUP_HOOK, [AgentMetricRollup::class, 'runNightly']);
        add_action(AgentsSchemaInstaller::PINTEREST_PULL_HOOK, [PinterestAgentEventPuller::class, 'runScheduled']);
        add_action('template_redirect', [self::class, 'rememberEmailMessageFromLandingUrl'], 1);
        add_action('woocommerce_checkout_create_order', [self::class, 'stampOrderLandingUrl'], 5, 1);
        add_action('woocommerce_store_api_checkout_update_order_meta', [self::class, 'stampOrderLandingUrl'], 5, 1);
        AgentOrderAttribution::register();
        AgentsPrivacy::register();
        AgentsSetupWizard::register();
        AgentPluginHub::register();
        if (class_exists(AgentsDashboard::class)) {
            AgentsDashboard::register();
        }
    }

    /** amid=<message id> on a store link: remember it (no personal data) so the order can be attributed. */
    public static function rememberEmailMessageFromLandingUrl(): void
    {
        $amid = isset($_GET['amid']) ? sanitize_text_field(wp_unslash((string) $_GET['amid'])) : '';
        if ($amid === '' || !preg_match('/^[a-f0-9]{64}$/D', $amid) || headers_sent()) {
            return;
        }
        $path = defined('COOKIEPATH') && COOKIEPATH ? COOKIEPATH : '/';
        setcookie('agency_amid', $amid, ['expires' => time() + AgentOrderAttribution::WINDOW_SECONDS, 'path' => $path, 'secure' => is_ssl(), 'httponly' => true, 'samesite' => 'Lax']);
        $_COOKIE['agency_amid'] = $amid;
    }

    public static function stampOrderLandingUrl($order): void
    {
        $amid = isset($_COOKIE['agency_amid']) ? (string) $_COOKIE['agency_amid'] : '';
        if (is_object($order) && method_exists($order, 'update_meta_data') && preg_match('/^[a-f0-9]{64}$/D', $amid)) {
            $order->update_meta_data('_agency_landing_url', add_query_arg('amid', $amid, home_url('/')));
        }
    }
}
