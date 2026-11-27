<?php
/**
 * Agency Block Theme functions.
 *
 * Presentation only. Durable business behaviour belongs in the service blocks.
 */

declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

require_once __DIR__ . '/inc/storefront.php';
require_once __DIR__ . '/inc/design-preview.php';

add_action('after_setup_theme', static function (): void {
    add_theme_support('wp-block-styles');
    add_theme_support('editor-styles');
    add_theme_support('responsive-embeds');
    add_theme_support('align-wide');
    add_theme_support('woocommerce');
    add_theme_support('wc-product-gallery-slider');
    add_theme_support('wc-product-gallery-zoom');
    add_theme_support('wc-product-gallery-lightbox');
    add_theme_support('html5', ['search-form', 'comment-form', 'comment-list', 'gallery', 'caption', 'style', 'script']);
    add_theme_support('custom-logo', [
        'height' => 80,
        'width' => 240,
        'flex-height' => true,
        'flex-width' => true,
    ]);
    add_editor_style('style.css');
});

add_action('wp_enqueue_scripts', static function (): void {
    $version = wp_get_theme()->get('Version');
    wp_enqueue_style('agency-block-theme', get_stylesheet_uri(), [], is_string($version) ? $version : null);
});

add_action('init', static function (): void {
    register_block_pattern_category('agency', [
        'label' => __('Agency blocks', 'agency-block-theme'),
    ]);
    register_block_pattern_category('agency-commerce', [
        'label' => __('Commerce', 'agency-block-theme'),
    ]);
});

/**
 * Keep the editor close to the front end: expose the active palette names to
 * editors instead of raw hex values.
 */
add_filter('block_editor_settings_all', static function (array $settings): array {
    $settings['__experimentalFeatures']['appearanceTools'] = true;

    return $settings;
});
