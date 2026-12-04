<?php
/** Details module: description and additional information as disclosures. */
if (!defined('ABSPATH')) { exit; }
echo agency_storefront_with_product($args, static function (\WC_Product $product) use ($args): string {
    $title = !empty($args['title']) ? (string) $args['title'] : __('Product details', 'agency-block-theme');
    $html = '';
    if ($product->get_description() !== '') {
        $html .= '<details open><summary>' . esc_html($title) . '<span aria-hidden="true"></span></summary><div class="storefront-detail-content">' . wp_kses_post(wpautop($product->get_description())) . '</div></details>';
    }
    if (($args['showAdditional'] ?? true) && ($product->has_attributes() || $product->has_dimensions() || $product->has_weight())) {
        ob_start();
        wc_display_product_attributes($product);
        $html .= '<details><summary>' . esc_html__('Additional information', 'agency-block-theme') . '<span aria-hidden="true"></span></summary><div class="storefront-detail-content">' . (string) ob_get_clean() . '</div></details>';
    }
    $html = $html !== '' ? '<div class="storefront-product-information" data-product-module="details">' . $html . '</div>' : '';
    if (($args['showSku'] ?? true) && $product->get_sku() !== '') {
        $html .= '<p class="storefront-product-reference">' . esc_html__('SKU', 'agency-block-theme') . ': ' . esc_html($product->get_sku()) . '</p>';
    }
    return $html;
});
