<?php
/** Specifications module: visible product attributes (Shopify custom.specifications). */
if (!defined('ABSPATH')) { exit; }
echo agency_storefront_with_product($args, static function (\WC_Product $product) use ($args): string {
    $rows = [];
    foreach ($product->get_attributes() as $attribute) {
        if (!is_object($attribute) || !$attribute->get_visible()) { continue; }
        $values = $attribute->is_taxonomy() ? wc_get_product_terms($product->get_id(), $attribute->get_name(), ['fields' => 'names']) : $attribute->get_options();
        if (is_wp_error($values) || !$values) { continue; }
        $rows[wc_attribute_label($attribute->get_name(), $product)] = implode(', ', array_map('strval', $values));
    }
    if (!$rows) { return ''; }
    $title = !empty($args['title']) ? (string) $args['title'] : __('Specifications', 'agency-block-theme');
    $html = '<section class="storefront-fact-list storefront-fact-list--wide" data-product-module="specs" aria-label="' . esc_attr($title) . '"><h2>' . esc_html($title) . '</h2><dl>';
    foreach ($rows as $label => $value) { $html .= '<div><dt>' . esc_html($label) . '</dt><dd>' . esc_html($value) . '</dd></div>'; }
    return $html . '</dl></section>';
});
