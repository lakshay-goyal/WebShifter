<?php

/** WordPress module entry (mu-plugin composition). The installable plugin uses plugin/agency-agents.php instead. */
declare(strict_types=1);
if (!defined('ABSPATH')) {
    exit;
}
require_once __DIR__ . '/src/agency-agents-bootstrap.php';
\Agency\Agents\AgencyAgentsPlatform::boot('mu-plugin', __FILE__);
