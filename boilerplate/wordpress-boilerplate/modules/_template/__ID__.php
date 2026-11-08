<?php
/**
 * __NAME__ block.
 *
 * Generated from modules/_template. Keep business behaviour in this plugin,
 * never in the theme. Read settings with agency_config('__ID__', 'key').
 */

declare(strict_types=1);

namespace Agency\Modules\__NAME__;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    public function boot(): void
    {
        if (!(bool) agency_config('__ID__', 'enabled', true)) {
            return;
        }

        add_action('init', [$this, 'init']);
    }

    public function init(): void
    {
        // Register post types, hooks, REST routes or integrations here.
    }
}

(new Plugin())->boot();
