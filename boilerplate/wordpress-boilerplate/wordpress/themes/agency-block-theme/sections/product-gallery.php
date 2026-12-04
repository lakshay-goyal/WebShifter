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
$galleryStyle = in_array($args['galleryStyle'] ?? 'slider', ['grid', 'stack', 'single'], true) ? (string) $args['galleryStyle'] : 'slider';
$previousProduct = $GLOBALS['product'] ?? null;
$GLOBALS['product'] = $product;
if ($galleryStyle !== 'slider') {
    // grid / stack / single: every image in the page flow (Shopify product-layout
    // gallery styles). The `.images` wrapper and first `.wp-post-image` keep Woo's
    // variation image swap working; there is no flexslider on this markup.
    $imageIds = array_values(array_unique(array_filter(array_map('intval', array_merge([$product->get_image_id()], $product->get_gallery_image_ids())))));
    if ($galleryStyle === 'single') { $imageIds = array_slice($imageIds, 0, 1); }
    echo '<div class="storefront-gallery images" data-gallery-style="' . esc_attr($galleryStyle) . '" data-product-module="gallery" role="region" aria-label="' . esc_attr(sprintf(__('%s images', 'agency-block-theme'), $product->get_name())) . '" tabindex="0">';
    if (!$imageIds) { echo '<div class="woocommerce-product-gallery__image--placeholder">' . wc_placeholder_img('woocommerce_single') . '</div>'; }
    foreach ($imageIds as $index => $imageId) {
        $html = wc_get_gallery_image_html($imageId, $index === 0);
        // The first image is the LCP candidate; the rest stay lazy.
        echo $index === 0 ? str_replace('loading="lazy"', 'loading="eager" fetchpriority="high"', $html) : $html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Woo gallery HTML.
    }
    echo '</div>';
    $GLOBALS['product'] = $previousProduct;
    return;
}
$columns = static fn (): int => max(1, min(4, (int) ($args['columns'] ?? 4)));
add_filter('woocommerce_product_thumbnails_columns', $columns);
try { woocommerce_show_product_images(); }
finally { remove_filter('woocommerce_product_thumbnails_columns', $columns); $GLOBALS['product'] = $previousProduct; }
