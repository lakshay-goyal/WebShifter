<?php
/** Product presentation; native Woo forms, price, stock and gallery stay authoritative. */
if (!defined('ABSPATH')) { exit; }
$id = !empty($args['productId']) ? absint($args['productId']) : get_queried_object_id();
if (post_password_required($id)) { echo get_the_password_form(get_post($id)); return; }
$product = wc_get_product($id);
if (!$product || get_post_type($id) !== 'product' || !$product->is_visible()) { return; }
$previousProduct = $GLOBALS['product'] ?? null;
$GLOBALS['product'] = $product;
try {
    do_action('woocommerce_before_single_product');
    $categories = wc_get_product_terms($id, 'product_cat');
    $category = !is_wp_error($categories) ? ($categories[0] ?? null) : null;
    $reviewsEnabled = \Agency\Modules\Commerce\Settings::bool('enable_reviews', true) && $product->get_reviews_allowed() && comments_open($id);
?>
<div id="product-<?php echo $id; ?>" class="product storefront-pdp">
    <div class="storefront-product-media"><?php echo agency_storefront_render('product-gallery', ['productId' => $id]); ?></div>
    <div class="storefront-purchase summary entry-summary">
        <div class="storefront-product-heading">
            <?php if ($category) : ?><a class="storefront-product-eyebrow" href="<?php echo esc_url(get_term_link($category)); ?>"><?php echo esc_html($category->name); ?></a><?php endif; ?>
            <h1 class="product_title entry-title"><?php echo esc_html($product->get_name()); ?></h1>
            <div class="storefront-product-price-row">
                <div class="storefront-price price"><?php echo wp_kses_post($product->get_price_html()); ?></div>
                <?php if (!$product->is_type('external')) : ?><span class="storefront-availability <?php echo $product->is_in_stock() ? 'is-available' : 'is-unavailable'; ?>"><?php echo esc_html($product->is_in_stock() ? ($product->is_on_backorder() ? __('Available on backorder', 'agency-block-theme') : __('In stock', 'agency-block-theme')) : __('Out of stock', 'agency-block-theme')); ?></span><?php endif; ?>
            </div>
            <?php if ($reviewsEnabled) : ?><a class="storefront-review-link" href="#reviews"><?php if ($product->get_rating_count() > 0) { echo wp_kses_post(wc_get_rating_html((float) $product->get_average_rating(), $product->get_rating_count())); } ?><?php echo esc_html($product->get_review_count() > 0 ? sprintf(_n('%s customer review', '%s customer reviews', $product->get_review_count(), 'agency-block-theme'), number_format_i18n($product->get_review_count())) : __('Be the first to review', 'agency-block-theme')); ?></a><?php endif; ?>
        </div>
        <?php if ($product->get_short_description() !== '') : ?><div class="storefront-product-intro woocommerce-product-details__short-description"><?php echo wp_kses_post(wpautop($product->get_short_description())); ?></div><?php endif; ?>
        <div class="storefront-product-buy"><?php woocommerce_template_single_add_to_cart(); ?></div>
        <div class="storefront-product-information">
            <?php if ($product->get_description() !== '') : ?><details open><summary><?php esc_html_e('Product details', 'agency-block-theme'); ?><span aria-hidden="true"></span></summary><div class="storefront-detail-content"><?php echo wp_kses_post(wpautop($product->get_description())); ?></div></details><?php endif; ?>
            <?php if ($product->has_attributes() || $product->has_dimensions() || $product->has_weight()) : ?><details><summary><?php esc_html_e('Additional information', 'agency-block-theme'); ?><span aria-hidden="true"></span></summary><div class="storefront-detail-content"><?php wc_display_product_attributes($product); ?></div></details><?php endif; ?>
        </div>
        <?php if ($product->get_sku() !== '') : ?><p class="storefront-product-reference"><?php esc_html_e('SKU', 'agency-block-theme'); ?>: <?php echo esc_html($product->get_sku()); ?></p><?php endif; ?>
    </div>
</div>
<?php
    do_action('woocommerce_after_single_product');
    if (is_singular('product') && get_queried_object_id() === $id && isset(WC()->structured_data)) { WC()->structured_data->generate_product_data($product); }
} finally { $GLOBALS['product'] = $previousProduct; }
