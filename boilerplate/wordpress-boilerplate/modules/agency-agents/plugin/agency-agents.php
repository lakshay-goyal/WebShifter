<?php
/**
 * Plugin Name: Agency Agents
 * Description: Email automation, WhatsApp support chatbot and Pinterest agent for WooCommerce stores, with a setup wizard, encrypted credentials, starter packages and an Agents dashboard.
 * Version: 1.0.0
 * Requires at least: 6.5
 * Requires PHP: 8.1
 * Author: Agency
 * License: GPL-2.0-or-later
 * License URI: https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain: agency-agents
 * Domain Path: /languages
 */

declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

/*
 * The same code can also run as modules of the agency mu-plugin composition. Mu-plugins load first, so if they
 * already provide the agents, loading this copy would register every hook twice. Explain the migration and stop.
 */
if (
    defined('AGENCY_AGENTS_LOADED')
    || class_exists('Agency\\Modules\\EmailAutomation\\EmailAutomationWordPressPlugin', false)
    || class_exists('Agency\\Modules\\MarketingData\\CustomerMarketingHistoryWordPressPlugin', false)
    || class_exists('Agency\\Modules\\WhatsAppAutomation\\WhatsAppAutomationWordPressPlugin', false)
    || class_exists('Agency\\Modules\\PinterestAgent\\PinterestWordPressPlugin', false)
) {
    $agency_agents_conflict_notice = static function (): void {
        if (!current_user_can('activate_plugins')) {
            return;
        }
        echo '<div class="notice notice-warning"><p><strong>' . esc_html__('Agency Agents is not running.', 'agency-agents') . '</strong> '
            . esc_html__('The agency mu-plugin composition on this site already loads the email, WhatsApp, Pinterest or marketing-data modules, so this plugin stayed inactive to avoid running them twice. To switch to the plugin, remove agency-agents, marketing-data, email-automation, whatsapp-automation and pinterest-agent from "modules" in agency.config.json, run "bun run agency sync" and reload this page. Your data and settings are kept.', 'agency-agents')
            . '</p></div>';
    };
    add_action('admin_notices', $agency_agents_conflict_notice);
    add_action('network_admin_notices', $agency_agents_conflict_notice);
    unset($agency_agents_conflict_notice);
    return;
}

define('AGENCY_AGENTS_PLUGIN_FILE', __FILE__);
define('AGENCY_AGENTS_PLUGIN_DIR', __DIR__);

require_once __DIR__ . '/includes/helpers.php';
require_once __DIR__ . '/modules/agency-agents/src/agency-agents-bootstrap.php';

register_activation_hook(__FILE__, static function ($networkWide = false): void {
    // Activation runs before plugins_loaded fires for this plugin, so the channel modules are not loaded yet.
    // Load their repositories so the installer creates their tables too.
    require_once __DIR__ . '/modules/marketing-data/src/marketing-history-record-repository.php';
    require_once __DIR__ . '/modules/whatsapp-automation/src/whatsapp-conversation-record-repository.php';
    \Agency\Agents\AgentsSchemaInstaller::activate((bool) $networkWide);
});

register_deactivation_hook(__FILE__, static function ($networkWide = false): void {
    \Agency\Agents\AgentsSchemaInstaller::deactivate((bool) $networkWide);
});

\Agency\Agents\AgencyAgentsPlatform::boot('plugin', __FILE__);

add_action('plugins_loaded', static function (): void {
    $modules = ['marketing-data', 'email-automation', 'whatsapp-automation'];
    if (class_exists('WooCommerce')) {
        $modules[] = 'pinterest-agent';
    }
    foreach ($modules as $module) {
        $entry = AGENCY_AGENTS_PLUGIN_DIR . '/modules/' . $module . '/' . $module . '.php';
        if (is_file($entry)) {
            require_once $entry;
        }
    }
}, 5);
