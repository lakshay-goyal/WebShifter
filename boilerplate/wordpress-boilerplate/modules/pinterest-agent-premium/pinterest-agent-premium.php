<?php
/**
 * Plugin Name: Pinterest Agent Premium
 * Description: Merchant-owned Pinterest growth dashboard and approved publishing bridge.
 * Version: 1.0.0
 */
declare(strict_types=1);
if (!defined("ABSPATH")) {
    exit();
}
$source =
    dirname(__DIR__) .
    "/pinterest-agent" .
    "/src/pinterest-wordpress-plugin.php";
if (is_file($source)) {
    require_once $source;
    (new \Agency\Modules\PinterestAgent\PinterestPluginFactory())
        ->create("premium")
        ->register();
}
