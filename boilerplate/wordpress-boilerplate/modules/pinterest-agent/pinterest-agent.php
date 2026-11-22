<?php
/**
 * Plugin Name: Pinterest Agent
 * Description: Merchant-owned Pinterest setup and handoff bridge.
 * Version: 1.0.0
 */
declare(strict_types=1);
if (!defined("ABSPATH")) {
    exit();
}
$source = __DIR__ . "/src/pinterest-wordpress-plugin.php";
if (is_file($source)) {
    require_once $source;
    (new \Agency\Modules\PinterestAgent\PinterestPluginFactory())
        ->create("launch")
        ->register();
}
