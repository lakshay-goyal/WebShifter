<?php
/**
 * Backward-compatible composite product page. It renders the split modules
 * (gallery, summary, excerpt, purchase, details) in the classic fixed order.
 * Templates that want a merchant-arranged page use those blocks directly.
 */
if (!defined('ABSPATH')) { exit; }
$id = !empty($args['productId']) ? absint($args['productId']) : get_queried_object_id();
if (post_password_required($id)) { echo get_the_password_form(get_post($id)); return; }
$product = wc_get_product($id);
if (!$product || get_post_type($id) !== 'product' || !$product->is_visible()) { return; }
$moduleArgs = ['productId' => $id];
$previousProduct = $GLOBALS['product'] ?? null;
$GLOBALS['product'] = $product;
try {
    echo agency_storefront_product_preamble($product); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Woo notices and hooks.
?>
<div id="product-<?php echo $id; ?>" class="product storefront-pdp">
    <div class="storefront-product-media"><?php echo agency_storefront_render('product-gallery', $moduleArgs + ['galleryStyle' => (string) ($args['galleryStyle'] ?? 'slider')]); ?></div>
    <div class="storefront-purchase summary entry-summary">
        <?php
        echo agency_storefront_render('product-summary', $moduleArgs);
        echo agency_storefront_render('product-excerpt', $moduleArgs);
        echo agency_storefront_render('product-purchase', $moduleArgs + ['swatches' => (string) ($args['swatches'] ?? 'auto')]);
        echo agency_storefront_render('product-description', $moduleArgs);
        ?>
    </div>
</div>
<?php
    do_action('woocommerce_after_single_product');
} finally { $GLOBALS['product'] = $previousProduct; }
