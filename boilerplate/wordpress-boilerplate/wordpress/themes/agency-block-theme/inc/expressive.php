<?php
/**
 * Art-direction primitives for core blocks: font preloading, organic section
 * edges and sticker styles.
 *
 * Presentation only. The CSS lives in style.css under "Expressive block styles".
 */

declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

/**
 * Theme-relative woff2 files for the active display and body families, in
 * preload order. Custom (user) global styles override theme styles, which
 * override defaults, so later origins win.
 *
 * @return list<string> Theme-relative paths such as assets/fonts/inter/inter-variable.woff2.
 */
function agency_theme_preload_fonts(): array
{
    if (!function_exists('wp_get_global_settings')) {
        return [];
    }
    $byOrigin = wp_get_global_settings(['typography', 'fontFamilies']);
    $families = [];
    foreach ((array) $byOrigin as $entries) {
        if (!is_array($entries)) {
            continue;
        }
        foreach ($entries as $entry) {
            if (is_array($entry) && isset($entry['slug']) && is_string($entry['slug'])) {
                $families[$entry['slug']] = $entry;
            }
        }
    }

    $files = [];
    foreach (['display', 'body'] as $slug) {
        foreach ((array) ($families[$slug]['fontFace'] ?? []) as $face) {
            $src = is_array($face) ? ($face['src'] ?? []) : [];
            $first = is_array($src) ? reset($src) : $src;
            if (!is_string($first) || !str_starts_with($first, 'file:./') || !str_ends_with($first, '.woff2')) {
                continue;
            }
            $relative = substr($first, strlen('file:./'));
            // Missing files fall back to the system stack; never preload a 404.
            if (str_contains($relative, '..') || !file_exists(get_theme_file_path($relative))) {
                continue;
            }
            $files[] = $relative;
            break;
        }
    }

    return array_values(array_unique($files));
}

add_action('wp_head', static function (): void {
    foreach (agency_theme_preload_fonts() as $relative) {
        printf(
            "<link rel=\"preload\" href=\"%s\" as=\"font\" type=\"font/woff2\" crossorigin>\n",
            esc_url(get_theme_file_uri($relative))
        );
    }
}, 2);

add_action('init', static function (): void {
    if (!function_exists('register_block_style')) {
        return;
    }

    $edges = [
        'agency-wave-bottom' => __('Wavy bottom edge', 'agency-block-theme'),
        'agency-wave-top' => __('Wavy top edge', 'agency-block-theme'),
        'agency-drip-bottom' => __('Drip bottom edge', 'agency-block-theme'),
        'agency-zigzag-bottom' => __('Zigzag bottom edge', 'agency-block-theme'),
        'agency-blob' => __('Blob shape', 'agency-block-theme'),
    ];
    foreach (['core/group', 'core/cover'] as $block) {
        foreach ($edges as $name => $label) {
            register_block_style($block, ['name' => $name, 'label' => $label]);
        }
    }

    $stickers = [
        'agency-sticker' => __('Sticker badge', 'agency-block-theme'),
        'agency-stat-chip' => __('Stat chip', 'agency-block-theme'),
    ];
    foreach (['core/paragraph', 'core/group'] as $block) {
        foreach ($stickers as $name => $label) {
            register_block_style($block, ['name' => $name, 'label' => $label]);
        }
    }

    register_block_style('core/heading', ['name' => 'agency-outline', 'label' => __('Outline display', 'agency-block-theme')]);
    register_block_style('core/heading', ['name' => 'agency-oversized', 'label' => __('Oversized display', 'agency-block-theme')]);
});
