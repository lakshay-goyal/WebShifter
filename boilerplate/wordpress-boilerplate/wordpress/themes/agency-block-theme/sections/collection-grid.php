<?php
if (!defined('ABSPATH')) { exit; }
$slugs = array_values(array_filter(array_map('sanitize_title', explode(',', (string) ($args['slugs'] ?? '')))));
$items = \Agency\Modules\Commerce\Collections::all((int) ($args['limit'] ?? 0), $slugs);
$title = !empty($args['title']) ? $args['title'] : __('Shop by category', 'agency-block-theme');
if (!$items) {
    echo agency_component('collection-grid', [
        'title' => $title,
        'items' => [],
        'emptyText' => __('New collections will appear here when they are published.', 'agency-block-theme'),
    ]);
    return;
}
echo '<div class="storefront-container">' . agency_component('collection-grid', [
    'title' => $title,
    'description' => (string) ($args['description'] ?? ''),
    'variant' => (string) ($args['variant'] ?? 'grid'),
    'columns' => max(1, min(4, (int) ($args['columns'] ?? 3))),
    'actionLabel' => (string) ($args['actionLabel'] ?? ''),
    'actionUrl' => (string) ($args['actionUrl'] ?? ''),
    'items' => $items,
    'variables' => ['--agency-ui-section-padding' => '4rem'],
]) . '</div>';
