<?php
if (!defined('ABSPATH')) { exit; }
$items = \Agency\Modules\Commerce\Collections::all((int) ($args['limit'] ?? 0));
if (!$items) { echo '<section class="storefront-section storefront-container"><h2>Shop by category</h2>' . agency_component('empty-state', ['title' => 'No collections found', 'description' => 'New collections will appear here when they are published.']) . '</section>'; return; }
echo '<div class="storefront-container">' . agency_component('collection-grid', ['title' => !empty($args['title']) ? $args['title'] : __('Shop by category', 'agency-block-theme'), 'columns' => 3, 'items' => $items, 'variables' => ['--agency-ui-section-padding' => '3rem']]) . '</div>';
