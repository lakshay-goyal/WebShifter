<?php
/**
 * Design preview: approve the design against the running client theme.
 *
 * Patterns in the `design-preview` category (patterns/design-preview-*.php)
 * render the hero, collection, PDP above-the-fold and card compositions with
 * the real theme tokens, blocks and signature styles plus clearly labelled
 * SAMPLE content. They are hidden from the inserter.
 *
 * Render them on a private page (never public, always noindex):
 *
 *   bun run wp -- agency-theme design-preview            # create/update the page
 *   bun run wp -- agency-theme design-preview --direction=b
 *
 * Concept directions switch with ?design-direction=<id> on that page; the id
 * becomes a `design-direction-<id>` body class that assets/design-preview.css
 * (and the client signature styles) scope variants to. `cli.py stamp-design`
 * hashes these files for the approval record.
 */
declare(strict_types=1);
if (!defined('ABSPATH')) { exit; }

const AGENCY_DESIGN_PREVIEW_SLUG = 'design-preview';
const AGENCY_DESIGN_PREVIEW_PATTERNS = ['hero', 'collection', 'cards', 'pdp'];

function agency_design_preview_is_page(): bool {
    return is_page(AGENCY_DESIGN_PREVIEW_SLUG) && get_post_status() === 'private';
}

function agency_design_preview_direction(): string {
    $raw = isset($_GET['design-direction']) ? sanitize_key(wp_unslash((string) $_GET['design-direction'])) : '';
    return preg_match('/^[a-z0-9][a-z0-9-]{0,31}$/', $raw) ? $raw : 'starter';
}

function agency_design_preview_content(): string {
    $blocks = '';
    foreach (AGENCY_DESIGN_PREVIEW_PATTERNS as $name) {
        $blocks .= '<!-- wp:pattern {"slug":"agency-block-theme/design-preview-' . $name . '"} /-->' . "\n";
    }
    return $blocks;
}

add_action('init', static function (): void {
    register_block_pattern_category('design-preview', [
        'label' => __('Design preview (sample data)', 'agency-block-theme'),
    ]);
});

add_filter('wp_robots', static function (array $robots): array {
    if (agency_design_preview_is_page()) {
        $robots['noindex'] = true;
        $robots['nofollow'] = true;
    }
    return $robots;
});

add_filter('body_class', static function (array $classes): array {
    if (agency_design_preview_is_page()) {
        $classes[] = 'is-design-preview';
        $classes[] = 'design-direction-' . agency_design_preview_direction();
    }
    return $classes;
});

add_action('wp_enqueue_scripts', static function (): void {
    if (!agency_design_preview_is_page()) { return; }
    $version = wp_get_theme()->get('Version');
    wp_enqueue_style('agency-design-preview', get_theme_file_uri('assets/design-preview.css'), ['agency-block-theme'], is_string($version) ? $version : null);
});

add_action('send_headers', static function (): void {
    if (agency_design_preview_is_page()) {
        header('X-Robots-Tag: noindex, nofollow', true);
        header('Cache-Control: no-store', true);
    }
});

if (defined('WP_CLI') && WP_CLI) {
    /**
     * Create or update the private "Design preview" page that renders the design-preview patterns.
     *
     * ## OPTIONS
     *
     * [--direction=<id>]
     * : Concept direction to print in the review URL.
     */
    \WP_CLI::add_command('agency-theme design-preview', static function (array $args, array $assoc): void {
        $existing = get_page_by_path(AGENCY_DESIGN_PREVIEW_SLUG, OBJECT, 'page');
        $post = [
            'post_title' => 'Design preview (sample data)',
            'post_name' => AGENCY_DESIGN_PREVIEW_SLUG,
            'post_status' => 'private',
            'post_type' => 'page',
            'post_content' => agency_design_preview_content(),
        ];
        if ($existing instanceof \WP_Post) { $post['ID'] = $existing->ID; }
        $id = wp_insert_post(wp_slash($post), true);
        if (is_wp_error($id)) { \WP_CLI::error($id->get_error_message()); }
        $direction = isset($assoc['direction']) ? sanitize_key((string) $assoc['direction']) : 'starter';
        $url = add_query_arg('design-direction', $direction, get_permalink((int) $id));
        \WP_CLI::success('Private design preview page ' . (int) $id . ' (log in as an editor to view): ' . $url);
    });
}
