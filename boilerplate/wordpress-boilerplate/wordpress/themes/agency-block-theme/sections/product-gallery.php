<?php
/** Full-resolution, responsive Woo gallery with native variation image updates. */
if (!defined('ABSPATH')) { exit; }
$id = !empty($args['productId']) ? absint($args['productId']) : get_queried_object_id();
if (post_password_required($id)) { return; }
$product = wc_get_product($id);
if (!$product || get_post_type($id) !== 'product' || !$product->is_visible()) { return; }
if (!is_product()) {
    // Editor and section-gallery previews do not load native product-page JS.
    $images = [];
    foreach (array_filter(array_merge([$product->get_image_id()], $product->get_gallery_image_ids())) as $imageId) {
        // Pass the attachment ID so media-gallery renders wp_get_attachment_image() with srcset.
        if (wp_attachment_is_image($imageId)) { $images[] = ['id' => (int) $imageId, 'src' => (string) wp_get_attachment_image_url($imageId, 'large'), 'alt' => (string) get_post_meta($imageId, '_wp_attachment_image_alt', true)]; }
    }
    echo agency_component('media-gallery', ['columns' => max(1, min(4, (int) ($args['columns'] ?? 1))), 'images' => $images]);
    return;
}
$previousProduct = $GLOBALS['product'] ?? null;
$GLOBALS['product'] = $product;
$columns = static fn (): int => max(1, min(4, (int) ($args['columns'] ?? 4)));
add_filter('woocommerce_product_thumbnails_columns', $columns);
try { woocommerce_show_product_images(); }
finally { remove_filter('woocommerce_product_thumbnails_columns', $columns); $GLOBALS['product'] = $previousProduct; }
