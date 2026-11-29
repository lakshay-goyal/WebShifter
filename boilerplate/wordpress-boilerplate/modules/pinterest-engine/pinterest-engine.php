<?php
/**
 * Plugin Name: Pinterest Engine
 * Description: Tier-neutral Pinterest agent connection, API client, WooCommerce catalog feed and profile-parameterised plugin core.
 * Version: 1.0.0
 */
declare(strict_types=1);
if (!defined("ABSPATH")) {
    exit();
}
// Classes only: pinterest-agent (launch) or pinterest-agent-premium (premium) registers its profile and hooks.
require_once __DIR__ . "/src/pinterest-wordpress-plugin.php";
