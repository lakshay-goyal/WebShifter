<?php
/**
 * Agency UI Components.
 *
 * A theme-agnostic component package: one manifest per component, one PHP
 * renderer, one dynamic Gutenberg block per manifest, and scoped CSS variables
 * for every tunable value.
 */

declare(strict_types=1);

namespace Agency\Modules\Components;

if (!defined('ABSPATH')) {
    exit;
}

if (!defined('AGENCY_COMPONENTS_DIR')) {
    define('AGENCY_COMPONENTS_DIR', __DIR__);
}
if (!defined('AGENCY_COMPONENTS_VERSION')) {
    define('AGENCY_COMPONENTS_VERSION', '1.0.0');
}
if (!defined('AGENCY_COMPONENTS_URL')) {
    $agency_components_url = function_exists('plugin_dir_url') ? plugin_dir_url(__FILE__) : '';
    define('AGENCY_COMPONENTS_URL', $agency_components_url);
}
unset($agency_components_url);

require_once __DIR__ . '/src/Support.php';
require_once __DIR__ . '/src/Registry.php';
require_once __DIR__ . '/src/Icons.php';
require_once __DIR__ . '/src/Settings.php';
require_once __DIR__ . '/src/Renderer.php';
require_once __DIR__ . '/src/Assets.php';
require_once __DIR__ . '/src/Blocks.php';
require_once __DIR__ . '/src/Helpers.php';

if (!Settings::enabled()) {
    return;
}

Assets::boot();
Blocks::boot();
