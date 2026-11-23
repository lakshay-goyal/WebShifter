<?php
declare(strict_types=1);
/**
 * Editor script dependencies for agency/hero. WordPress reads this alongside
 * index.js (file:./index.js) and registers the script with these dependencies.
 */

if (!defined('ABSPATH')) {
    exit;
}

return [
    'dependencies' => [
        'wp-blocks',
        'wp-element',
        'wp-block-editor',
        'wp-components',
        'wp-i18n',
    ],
    'version' => '1.0.0',
];
