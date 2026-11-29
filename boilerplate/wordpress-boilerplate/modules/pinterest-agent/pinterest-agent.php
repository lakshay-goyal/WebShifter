<?php
/**
 * Plugin Name: Pinterest Agent
 * Description: One-time Pinterest launch workspace on the Pinterest engine: launch admin page, prepare/approve/publish launch commands and handoff.
 * Version: 1.0.0
 */
declare(strict_types=1);
if (!defined("ABSPATH")) {
    exit();
}
// The loader enumerates modules by name, so load the engine this profile runs on explicitly.
$source = dirname(__DIR__) . "/pinterest-engine/src/pinterest-wordpress-plugin.php";
if (is_file($source)) {
    require_once $source;
    \Agency\Modules\PinterestEngine\PinterestPluginFactory::registerProfile("launch", __DIR__ . "/pinterest-launch-operations.json");
    (new \Agency\Modules\PinterestEngine\PinterestPluginFactory())
        ->create("launch")
        ->register();
}
