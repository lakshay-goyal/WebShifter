<?php
if (!defined('ABSPATH')) { exit; }
echo agency_storefront_render('hero', $args);
echo agency_storefront_render('product-grid', ['title' => __('New arrivals', 'agency-block-theme'), 'limit' => $args['limit'] ?? 8, 'orderby' => 'date']);
echo agency_storefront_render('collection-grid', ['limit' => 3]);
