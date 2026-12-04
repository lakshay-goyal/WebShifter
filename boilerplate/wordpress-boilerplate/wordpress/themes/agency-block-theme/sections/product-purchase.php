<?php
/** Purchase module: the native Woo add-to-cart form (options, quantity, button). */
if (!defined('ABSPATH')) { exit; }
echo agency_storefront_with_product($args, static function (\WC_Product $product) use ($args): string {
    // auto: product.js draws colour circles for colour attributes; pill keeps text pills.
    $swatches = ($args['swatches'] ?? 'auto') === 'pill' ? 'pill' : 'auto';
    $colors = $swatches === 'auto' && $product->is_type('variable') ? agency_storefront_swatch_colors($product) : [];
    ob_start();
    woocommerce_template_single_add_to_cart();
    $form = (string) ob_get_clean();
    return agency_storefront_product_preamble($product) . '<div class="storefront-product-buy" data-product-module="purchase" data-swatches="' . esc_attr($swatches) . '"'
        . ($colors ? ' data-swatch-colors="' . esc_attr((string) wp_json_encode($colors)) . '"' : '') . '>' . $form . '</div>';
});
