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
 * Theme-relative woff2 files for the font families the active global styles
 * actually use, in preload order: headings first, then body text. Only one
 * file per family (the face that covers weight 400), so a site that offers the
 * whole font library still preloads one or two files.
 *
 * Custom (user) global styles override theme styles, which override defaults,
 * so later origins win. When the styles cannot be read, the display and body
 * slugs are used, as before.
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

    // Font family values the site really renders: headings, buttons, then body.
    $values = [];
    if (function_exists('wp_get_global_styles')) {
        foreach (['heading', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'button'] as $element) {
            $values[] = wp_get_global_styles(['elements', $element, 'typography', 'fontFamily']);
        }
        $values[] = wp_get_global_styles(['typography', 'fontFamily']);
    }
    $used = [];
    foreach ($values as $value) {
        if (!is_string($value) || $value === '') {
            continue;
        }
        if (preg_match('/^var(?::preset\|font-family\||\(--wp--preset--font-family--)([a-z0-9_-]+)\)?$/i', trim($value), $match)) {
            if (isset($families[$match[1]])) {
                $used[$match[1]] = $families[$match[1]];
            }
            continue;
        }
        $used['raw:' . $value] = ['fontFamily' => $value];
    }
    if ($used === []) {
        $used = array_intersect_key($families, ['display' => true, 'body' => true]);
        $used = array_merge(array_intersect_key($used, ['display' => true]), $used);
    }

    // Every self-hosted face, keyed by lower-case family name.
    $faces = [];
    foreach ($families as $entry) {
        foreach ((array) ($entry['fontFace'] ?? []) as $face) {
            if (is_array($face) && isset($face['fontFamily']) && is_string($face['fontFamily'])) {
                $faces[strtolower(trim($face['fontFamily'], " \t'\""))][] = $face;
            }
        }
    }

    $files = [];
    foreach ($used as $entry) {
        $candidates = (array) ($entry['fontFace'] ?? []);
        if ($candidates === [] && isset($entry['fontFamily']) && is_string($entry['fontFamily'])) {
            // A stack without its own face, such as "Inter, sans-serif": use the face that declares its first family.
            $first = strtolower(trim(explode(',', $entry['fontFamily'])[0], " \t'\""));
            $candidates = $faces[$first] ?? [];
        }
        $file = agency_theme_regular_font_file($candidates);
        if ($file !== null) {
            $files[] = $file;
        }
    }

    return array_slice(array_values(array_unique($files)), 0, 3);
}

/**
 * The woff2 file of the upright face that covers weight 400, else the first usable face.
 *
 * @param array<int|string, mixed> $faces fontFace entries from theme.json.
 */
function agency_theme_regular_font_file(array $faces): ?string
{
    $best = null;
    foreach ($faces as $face) {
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
        $weights = array_map('intval', preg_split('/\s+/', trim((string) ($face['fontWeight'] ?? '400'))) ?: ['400']);
        $regular = (($face['fontStyle'] ?? 'normal') === 'normal') && min($weights) <= 400 && max($weights) >= 400;
        if ($regular) {
            return $relative;
        }
        $best ??= $relative;
    }

    return $best;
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
