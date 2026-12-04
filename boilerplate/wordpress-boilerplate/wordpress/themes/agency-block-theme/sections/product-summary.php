<?php
/** Product summary module: category eyebrow, title, price, stock and rating link. */
if (!defined('ABSPATH')) { exit; }
$summaryId = !empty($args['productId']) ? absint($args['productId']) : get_queried_object_id();
if ($summaryId && get_post_type($summaryId) === 'product' && post_password_required($summaryId)) { echo get_the_password_form(get_post($summaryId)); return; }
echo agency_storefront_with_product($args, static function (\WC_Product $product, int $id) use ($args): string {
    $categories = wc_get_product_terms($id, 'product_cat');
    $category = ($args['showCategory'] ?? true) && !is_wp_error($categories) ? ($categories[0] ?? null) : null;
    $reviewsEnabled = ($args['showRating'] ?? true) && \Agency\Modules\Commerce\Settings::bool('enable_reviews', true) && $product->get_reviews_allowed() && comments_open($id);
    $stock = $product->is_in_stock() ? ($product->is_on_backorder() ? __('Available on backorder', 'agency-block-theme') : __('In stock', 'agency-block-theme')) : __('Out of stock', 'agency-block-theme');
    $html = agency_storefront_product_preamble($product) . '<div class="storefront-product-heading" data-product-module="summary">';
    if ($category) { $html .= '<a class="storefront-product-eyebrow" href="' . esc_url(get_term_link($category)) . '">' . esc_html($category->name) . '</a>'; }
    $html .= '<h1 class="product_title entry-title">' . esc_html($product->get_name()) . '</h1>';
    $html .= '<div class="storefront-product-price-row"><div class="storefront-price price">' . wp_kses_post($product->get_price_html()) . '</div>';
    if (!$product->is_type('external')) { $html .= '<span class="storefront-availability ' . ($product->is_in_stock() ? 'is-available' : 'is-unavailable') . '">' . esc_html($stock) . '</span>'; }
    $html .= '</div>';
    if ($reviewsEnabled) {
        $count = $product->get_review_count();
        $html .= '<a class="storefront-review-link" href="#reviews">' . ($product->get_rating_count() > 0 ? wp_kses_post(wc_get_rating_html((float) $product->get_average_rating(), $product->get_rating_count())) : '')
            . esc_html($count > 0 ? sprintf(_n('%s customer review', '%s customer reviews', $count, 'agency-block-theme'), number_format_i18n($count)) : __('Be the first to review', 'agency-block-theme')) . '</a>';
    }
    return $html . '</div>';
});
