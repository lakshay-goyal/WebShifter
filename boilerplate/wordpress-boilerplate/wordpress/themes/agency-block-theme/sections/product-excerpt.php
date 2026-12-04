<?php
/** Product excerpt module: the WooCommerce short description. */
if (!defined('ABSPATH')) { exit; }
echo agency_storefront_with_product($args, static function (\WC_Product $product): string {
    if ($product->get_short_description() === '') { return ''; }
    return '<div class="storefront-product-intro woocommerce-product-details__short-description" data-product-module="excerpt">' . wp_kses_post(wpautop($product->get_short_description())) . '</div>';
});
