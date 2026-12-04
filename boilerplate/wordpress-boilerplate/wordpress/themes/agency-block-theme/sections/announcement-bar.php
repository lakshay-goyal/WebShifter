<?php
/**
 * Site-wide announcement bar, driven by the commerce announcement settings.
 *
 * Renders nothing while the announcement is switched off. Block attributes only
 * override the settings when an editor changed them from the component default,
 * so an untouched block in parts/header.html always follows the settings.
 */
if (!defined('ABSPATH')) { exit; }
$overrides = [];
foreach ((array) (agency_storefront_contracts()['announcement-bar']['attributes'] ?? []) as $name => $field) {
    $default = is_array($field) && array_key_exists('default', $field) ? $field['default'] : null;
    if (array_key_exists($name, $args) && $args[$name] !== $default && $args[$name] !== '' && $args[$name] !== null) {
        $overrides[$name] = $args[$name];
    }
}
echo \Agency\Modules\Commerce\Templates::announcement($overrides);
