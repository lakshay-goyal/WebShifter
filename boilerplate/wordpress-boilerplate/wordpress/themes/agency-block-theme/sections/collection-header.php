<?php
/**
 * Collection header (Shopify collection-layout `header`): the page h1 with the
 * category description and image. Styles: split, banner, display.
 */
if (!defined('ABSPATH')) { exit; }
$style = in_array($args['style'] ?? 'split', ['split', 'banner', 'display'], true) ? (string) ($args['style'] ?? 'split') : 'split';
$term = get_queried_object();
$term = $term instanceof WP_Term && ($term->taxonomy === 'product_cat' || $term->taxonomy === 'product_tag' || str_starts_with($term->taxonomy, 'pa_')) ? $term : null;
$shopId = function_exists('wc_get_page_id') ? (int) wc_get_page_id('shop') : 0;
if (is_search()) {
    $title = sprintf(__('Search results for “%s”', 'agency-block-theme'), get_search_query());
} elseif ($term) {
    $title = $term->name;
} else {
    $title = $shopId > 0 ? get_the_title($shopId) : __('Shop all', 'agency-block-theme');
}
$description = '';
if (($args['showDescription'] ?? true) && !is_search()) {
    $description = $term ? (string) term_description($term->term_id, $term->taxonomy) : ($shopId > 0 ? (string) get_post_field('post_excerpt', $shopId) : '');
}
$imageId = ($args['showImage'] ?? true) && $term && $term->taxonomy === 'product_cat' ? (int) get_term_meta($term->term_id, 'thumbnail_id', true) : 0;
if ($imageId > 0 && !wp_attachment_is_image($imageId)) { $imageId = 0; }
$eyebrow = trim((string) ($args['eyebrow'] ?? ''));
if ($eyebrow === '' && $term && $term->parent) {
    $parent = get_term($term->parent, $term->taxonomy);
    $eyebrow = $parent instanceof WP_Term ? $parent->name : '';
}
$count = $term ? (int) $term->count : 0;
$countLabel = $count > 0 ? sprintf(_n('%s product', '%s products', $count, 'agency-block-theme'), number_format_i18n($count)) : '';
$descriptionHtml = $description !== '' ? '<div class="storefront-collection-header__description">' . wp_kses_post(wpautop($description)) . '</div>' : '';
$meta = $countLabel !== '' ? '<p class="storefront-collection-header__count">' . esc_html($countLabel) . '</p>' : '';
// The header image is the collection LCP candidate.
$image = static fn (string $class, string $alt): string => $imageId > 0 ? (string) wp_get_attachment_image($imageId, 'full', false, ['class' => $class, 'alt' => $alt, 'loading' => 'eager', 'fetchpriority' => 'high', 'decoding' => 'async', 'sizes' => '(min-width: 64rem) 50vw, 100vw']) : '';
$heading = agency_component('display-heading', [
    'level' => 'h1',
    'size' => $style === 'display' ? '3xl' : ($style === 'banner' ? '2xl' : 'xl'),
    'treatment' => $style === 'display' ? 'overlap' : 'solid',
    'tone' => $style === 'banner' && $imageId > 0 ? 'inverse' : 'text',
    'text' => $title,
    'eyebrow' => $eyebrow,
]);
if (!str_contains($heading, '<h1')) { $heading = ($eyebrow !== '' ? '<p class="storefront-collection-header__eyebrow">' . esc_html($eyebrow) . '</p>' : '') . '<h1>' . esc_html($title) . '</h1>'; }
?>
<header class="storefront-collection-header storefront-container" data-collection-module="header" data-header-style="<?php echo esc_attr($style); ?>"<?php echo $imageId > 0 ? ' data-has-image' : ''; ?>>
<?php if ($style === 'banner') : ?>
    <?php echo $image('storefront-collection-header__backdrop', ''); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_get_attachment_image. ?>
    <div class="storefront-collection-header__copy"><?php echo $heading . $descriptionHtml . $meta; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above. ?></div>
<?php elseif ($style === 'display') : ?>
    <div class="storefront-collection-header__copy"><?php echo $heading . $descriptionHtml . $meta; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above. ?></div>
    <?php if ($imageId > 0) : ?><div class="storefront-collection-header__art"><?php echo agency_component('layered-media', ['variant' => 'field', 'fieldShape' => 'arch', 'tone' => 'accent', 'ratio' => 'portrait', 'productId' => $imageId, 'productAlt' => $title, 'eager' => true, 'shadow' => false, 'sizes' => '(min-width: 64rem) 33vw, 80vw']); ?></div><?php endif; ?>
<?php else : ?>
    <div class="storefront-collection-header__copy"><?php echo $heading . $descriptionHtml . $meta; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above. ?></div>
    <?php if ($imageId > 0) : ?><div class="storefront-collection-header__media"><?php echo $image('storefront-collection-header__image', $title); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_get_attachment_image. ?></div><?php endif; ?>
<?php endif; ?>
</header>
