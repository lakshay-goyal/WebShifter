<?php
/** Dimensions module: Woo dimensions and weight as a fact list (Shopify custom.dimensions). */
if (!defined('ABSPATH')) { exit; }
echo agency_storefront_with_product($args, static function (\WC_Product $product) use ($args): string {
    $lines = [];
    if ($product->has_dimensions()) { $lines[__('Dimensions', 'agency-block-theme')] = wc_format_dimensions($product->get_dimensions(false)); }
    if ($product->has_weight()) { $lines[__('Weight', 'agency-block-theme')] = wc_format_weight($product->get_weight()); }
    if (!$lines) { return ''; }
    $title = !empty($args['title']) ? (string) $args['title'] : __('Dimensions', 'agency-block-theme');
    $html = '<section class="storefront-fact-list" data-product-module="dimensions" aria-label="' . esc_attr($title) . '"><h2>' . esc_html($title) . '</h2><dl>';
    foreach ($lines as $label => $value) { $html .= '<div><dt>' . esc_html($label) . '</dt><dd>' . esc_html(wp_strip_all_tags((string) $value)) . '</dd></div>'; }
    return $html . '</dl></section>';
});
