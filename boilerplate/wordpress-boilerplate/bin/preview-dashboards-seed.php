<?php

/**
 * Synthetic data for the WordPress dashboard preview. Run through WP-CLI only, via bin/preview-dashboards.mjs:
 *   wp eval-file /workspace/bin/preview-dashboards-seed.php seed|clean --allow-root
 *
 * Everything written here is marked synthetic and listed in the non-autoloaded option agency_preview_dashboards_seed,
 * so "clean" removes exactly what "seed" created:
 * - two customers with logins preview-synthetic-1/2 and @example.invalid addresses (user meta agency_preview_synthetic);
 * - agency_agent_event rows with ids preview-synthetic-* and attrs {"synthetic":true}, then the daily rollup;
 * - email history records for those customers (marketing-data), flagged "synthetic";
 * - the email editor workspace (agency_email_editor_v1) from a starter package, only when the site has none;
 * - pinned plugin workspaces (agency_agents_plugin_workspaces), only when the site has none.
 * No credentials, provider calls or emails are involved. Refuses to run on production.
 * No strict_types declaration: wp eval-file evaluates this file, where it must not appear.
 */

if (!defined('WP_CLI') || !WP_CLI) {
    fwrite(STDERR, "Run this file with wp eval-file.\n");
    exit(1);
}

const AGENCY_PREVIEW_MARKER = 'agency_preview_dashboards_seed';
const AGENCY_PREVIEW_PREFIX = 'preview-synthetic-';

$mode = $args[0] ?? 'seed';
if (!in_array($mode, ['seed', 'clean'], true)) {
    WP_CLI::error('Use seed or clean.');
}
if (function_exists('wp_get_environment_type') && wp_get_environment_type() === 'production') {
    WP_CLI::error('Refusing to write synthetic preview data on a production site.');
}

$marker = get_option(AGENCY_PREVIEW_MARKER, []);
$marker = is_array($marker) ? $marker : [];
$report = ['mode' => $mode, 'done' => [], 'skipped' => []];

$saveMarker = static function (array $value): void {
    if (!add_option(AGENCY_PREVIEW_MARKER, $value, '', false)) {
        update_option(AGENCY_PREVIEW_MARKER, $value, false);
    }
};

$syntheticUsers = static function (): array {
    return get_users(['meta_key' => 'agency_preview_synthetic', 'meta_value' => '1', 'fields' => 'ID', 'number' => 50]);
};

$deleteEvents = static function () use (&$report): void {
    global $wpdb;
    if (!class_exists('Agency\\Agents\\WpdbAgentEventStore') || !Agency\Agents\AgentsSchemaInstaller::isInstalled()) {
        return;
    }
    $table = Agency\Agents\WpdbAgentEventStore::eventTable();
    $deleted = $wpdb->query($wpdb->prepare("DELETE FROM $table WHERE id LIKE %s", $wpdb->esc_like(AGENCY_PREVIEW_PREFIX) . '%'));
    $report['done'][] = 'deleted ' . (int) $deleted . ' synthetic agent events';
};

if ($mode === 'clean') {
    $deleteEvents();
    if (class_exists('Agency\\Agents\\AgentMetricRollup') && Agency\Agents\AgentsSchemaInstaller::isInstalled()) {
        Agency\Agents\AgentMetricRollup::forSite()->rollUp(31);
        $report['done'][] = 'recomputed 31 days of agent metrics';
    }
    require_once ABSPATH . 'wp-admin/includes/user.php';
    foreach ($syntheticUsers() as $id) {
        if (class_exists('Agency\\Modules\\MarketingData\\MarketingHistoryRecordRepository')) {
            (new Agency\Modules\MarketingData\MarketingHistoryRecordRepository())->deleteRecordsByParentId((string) $id);
        }
        wp_delete_user((int) $id);
        $report['done'][] = 'deleted synthetic customer ' . (int) $id . ' and its marketing records';
    }
    if (!empty($marker['email_workspace_version'])) {
        $workspace = get_option('agency_email_editor_v1', null);
        if (is_array($workspace) && (int) ($workspace['version'] ?? -1) === (int) $marker['email_workspace_version']) {
            delete_option('agency_email_editor_v1');
            $report['done'][] = 'removed the seeded email editor workspace';
        } else {
            $report['skipped'][] = 'email editor workspace changed after seeding; kept it';
        }
    }
    if (!empty($marker['plugin_workspaces'])) {
        delete_option('agency_agents_plugin_workspaces');
        $report['done'][] = 'removed the seeded plugin workspaces';
    }
    delete_option(AGENCY_PREVIEW_MARKER);
    echo wp_json_encode($report, JSON_UNESCAPED_SLASHES) . "\n";
    return;
}

// ---- seed -----------------------------------------------------------------------------------------------------------
if (!class_exists('Agency\\Agents\\AgentPluginHub')) {
    WP_CLI::error('agency-agents is not loaded on this site. Add agency-agents and one agent tier (for example email-automation, whatsapp-automation, pinterest-agent and marketing-data) to agency.config.json, run "bun run agency sync", then retry.');
}
$customers = [];
foreach ([1, 2] as $n) {
    $login = AGENCY_PREVIEW_PREFIX . $n;
    $user = get_user_by('login', $login);
    if ($user && get_user_meta($user->ID, 'agency_preview_synthetic', true) !== '1') {
        WP_CLI::error("User $login exists and is not synthetic; not touching it.");
    }
    if (!$user) {
        $id = wp_insert_user([
            'user_login' => $login,
            'user_email' => $login . '@example.invalid',
            'user_pass' => wp_generate_password(32),
            'first_name' => 'Synthetic',
            'last_name' => 'Customer ' . $n,
            'role' => get_role('customer') ? 'customer' : 'subscriber',
        ]);
        if (is_wp_error($id)) {
            WP_CLI::error($id->get_error_message());
        }
        update_user_meta($id, 'agency_preview_synthetic', '1');
        update_user_meta($id, 'agency_email_marketing_consent', 'yes');
        $user = get_user_by('id', $id);
    }
    $customers[] = $user;
}
$report['done'][] = 'synthetic customers ' . implode(', ', array_map(static fn ($u) => $u->ID, $customers));

if (class_exists('Agency\\Agents\\AgentEventRecorder')) {
    Agency\Agents\AgentsSchemaInstaller::maybeUpgrade();
    $plan = [
        'email' => ['sent' => 6, 'delivered' => 6, 'opened' => 3, 'clicked' => 1],
        'whatsapp' => ['conversation_started' => 2, 'message_in' => 5, 'message_out' => 5, 'resolved' => 1],
        'pinterest' => ['pin_published' => 1, 'pin_impression' => 40, 'pin_save' => 2, 'pin_click' => 3],
    ];
    $count = 0;
    for ($day = 13; $day >= 0; $day--) {
        $at = time() - $day * 86400 - 3600;
        foreach ($plan as $agent => $types) {
            foreach ($types as $type => $n) {
                for ($i = 0; $i < $n; $i++) {
                    $who = $customers[$i % 2];
                    Agency\Agents\AgentEventRecorder::record([
                        'id' => AGENCY_PREVIEW_PREFIX . "$agent-$type-$day-$i",
                        'agent' => $agent, 'type' => $type, 'occurred_at' => $at + $i * 60,
                        'customer' => $who->user_email, 'workflow_id' => AGENCY_PREVIEW_PREFIX . $agent,
                        'attrs' => ['synthetic' => true],
                    ], true);
                    $count++;
                }
            }
        }
        if ($day % 3 === 0) {
            Agency\Agents\AgentEventRecorder::record([
                'id' => AGENCY_PREVIEW_PREFIX . "order-$day", 'agent' => 'email', 'type' => 'order_attributed', 'occurred_at' => $at,
                'customer' => $customers[0]->user_email, 'order_id' => AGENCY_PREVIEW_PREFIX . "order-$day", 'revenue' => 42.5,
                'currency' => function_exists('get_woocommerce_currency') ? get_woocommerce_currency() : 'USD', 'attrs' => ['synthetic' => true],
            ], true);
            $count++;
        }
    }
    Agency\Agents\AgentMetricRollup::forSite()->rollUp(15);
    $report['done'][] = "$count synthetic agent events over 14 days (rolled up)";
} else {
    $report['skipped'][] = 'agency-agents is not loaded: no telemetry';
}

if (class_exists('Agency\\Modules\\MarketingData\\EmailMessageHistoryLedger')) {
    $ledger = new Agency\Modules\MarketingData\EmailMessageHistoryLedger();
    foreach ($customers as $n => $who) {
        $id = AGENCY_PREVIEW_PREFIX . 'email-' . ($n + 1);
        $ledger->recordEmailSnapshotBeforeSending([
            'id' => $id, 'customerId' => (string) $who->ID, 'workflowId' => AGENCY_PREVIEW_PREFIX . 'welcome', 'stepId' => 'welcome-1',
            'revision' => AGENCY_PREVIEW_PREFIX . 'v1', 'legalClass' => 'commercial', 'subject' => '[Synthetic] Welcome to the store',
            'synthetic' => true,
        ]);
        $ledger->recordProviderAcceptedEmail($id, AGENCY_PREVIEW_PREFIX . 'provider-' . ($n + 1), true);
    }
    $report['done'][] = 'synthetic email history for both customers';
} else {
    $report['skipped'][] = 'marketing-data is not loaded: no marketing records';
}

if (class_exists('Agency\\Modules\\EmailAutomation\\EmailAutomationWordPressPlugin') && class_exists('Agency\\Agents\\AgentPackageLibrary')) {
    if (get_option('agency_email_editor_v1', null) === null) {
        $starter = null;
        foreach (Agency\Agents\AgentPackageLibrary::listPackages() as $package) {
            if (($package['channel'] ?? '') === 'email' && empty($package['error'])) {
                $starter = $package;
                break;
            }
        }
        if ($starter) {
            try {
                Agency\Agents\AgentPackageLibrary::importStarter((string) $starter['id'], false);
                $workspace = get_option('agency_email_editor_v1', []);
                $marker['email_workspace_version'] = (int) ($workspace['version'] ?? 0);
                $report['done'][] = 'email editor draft from starter package ' . $starter['id'] . ' (draft only, not published)';
            } catch (Throwable $error) {
                $report['skipped'][] = 'starter import failed: ' . $error->getMessage();
            }
        } else {
            $report['skipped'][] = 'no email starter package found';
        }
    } else {
        $report['skipped'][] = 'email editor workspace already exists; left unchanged';
    }
}

$urls = [];
if (class_exists('Agency\\Agents\\AgentPluginHub')) {
    $available = Agency\Agents\AgentPluginHub::availablePlugins();
    if (get_option(Agency\Agents\AgentPluginHub::OPTION, null) === null) {
        foreach (array_keys($available) as $id) {
            Agency\Agents\AgentPluginHub::addWorkspace($id, array_keys($available));
        }
        $marker['plugin_workspaces'] = true;
        $report['done'][] = 'pinned ' . count($available) . ' plugin workspaces';
    }
    $urls['Overview'] = admin_url('admin.php?page=' . Agency\Agents\AgentPluginHub::OVERVIEW);
    $urls['Plugins'] = admin_url('admin.php?page=' . Agency\Agents\AgentPluginHub::LIBRARY);
    foreach ($available as $plugin) {
        $urls[$plugin['name']] = admin_url('admin.php?page=' . $plugin['page']);
    }
    $urls['Agents dashboard'] = admin_url('admin.php?page=agency-agents-dashboard');
    $urls['Setup'] = admin_url('admin.php?page=agency-agents');
    $urls['Packages'] = admin_url('admin.php?page=agency-agents-packages');
    foreach (Agency\Agents\AgentPluginHub::LEGACY_PARENTS as $slug => $parent) {
        if ($parent === 'tools.php' && in_array($slug, array_column($available, 'page'), true)) {
            $urls['Old URL (redirects): ' . $slug] = admin_url('tools.php?page=' . $slug);
        }
    }
} else {
    $report['skipped'][] = 'agency-agents is not loaded: no plugin hub';
}

$saveMarker($marker + ['seeded_at' => gmdate('c'), 'synthetic' => true]);
$report['urls'] = $urls;
echo wp_json_encode($report, JSON_UNESCAPED_SLASHES) . "\n";
