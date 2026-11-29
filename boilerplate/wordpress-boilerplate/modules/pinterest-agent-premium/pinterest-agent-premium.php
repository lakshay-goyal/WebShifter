<?php
/**
 * Plugin Name: Pinterest Agent Premium
 * Description: Merchant-owned Pinterest growth dashboard and approved publishing bridge on the Pinterest engine.
 * Version: 1.0.0
 */
declare(strict_types=1);
if (!defined("ABSPATH")) {
    exit();
}
$source = dirname(__DIR__) . "/pinterest-engine/src/pinterest-wordpress-plugin.php";
if (is_file($source)) {
    require_once $source;
    \Agency\Modules\PinterestEngine\PinterestPluginFactory::registerProfile("premium", __DIR__ . "/pinterest-premium-operations.json");
    (new \Agency\Modules\PinterestEngine\PinterestPluginFactory())
        ->create("premium")
        ->register();
}
