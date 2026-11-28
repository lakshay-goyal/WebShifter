<?php
/**
 * Agency Agents uninstall. Always clears scheduled work; removes tables, options and customer meta only when the
 * client opted in (Setup > General > "Delete all agent data when the plugin is uninstalled").
 */

declare(strict_types=1);

if (!defined('WP_UNINSTALL_PLUGIN')) {
    exit;
}

// Class definitions only: no hooks are registered and no modules are booted.
require_once __DIR__ . '/modules/agency-agents/src/agent-secret-box.php';
require_once __DIR__ . '/modules/agency-agents/src/agent-settings-store.php';
require_once __DIR__ . '/modules/agency-agents/src/agent-event-store.php';
require_once __DIR__ . '/modules/agency-agents/src/agents-schema-installer.php';

\Agency\Agents\AgentsSchemaInstaller::uninstall();
