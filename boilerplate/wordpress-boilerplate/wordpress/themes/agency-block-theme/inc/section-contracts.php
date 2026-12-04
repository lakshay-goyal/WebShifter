<?php
/** Shared PHP/editor contracts for live, reusable storefront sections. */
declare(strict_types=1);
if (!defined('ABSPATH')) { exit; }

function agency_storefront_contracts(): array {
    $field = static fn (string $type, string $label, array $extra = []): array => ['type' => $type, 'label' => $label] + $extra;
    $title = $field('string', __('Heading', 'agency-block-theme'));
    $limit = $field('integer', __('Item limit', 'agency-block-theme'), ['minimum' => 1, 'maximum' => 24]);
    $product = $field('integer', __('Product ID (0 uses current product)', 'agency-block-theme'), ['minimum' => 0]);
    $columns = $field('integer', __('Desktop columns', 'agency-block-theme'), ['minimum' => 1, 'maximum' => 4]);
    $galleryStyle = $field('string', __('Gallery style (slider keeps the native Woo slider and lightbox)', 'agency-block-theme'), ['enum' => ['slider', 'grid', 'stack', 'single'], 'default' => 'slider']);
    $swatches = $field('string', __('Option style (auto draws colour swatches)', 'agency-block-theme'), ['enum' => ['auto', 'pill'], 'default' => 'auto']);
    $contracts = [];
    $aliases = ['value-props' => 'feature-grid', 'trust-badges' => 'trust-signals', 'testimonials' => 'testimonial', 'product-accordion' => 'faq'];
    foreach (agency_storefront_sections() as $id => $label) {
        $attributes = [];
        if (class_exists('Agency\\Modules\\Components\\Registry')) {
            $manifest = \Agency\Modules\Components\Registry::get($aliases[$id] ?? $id);
            if ($manifest) {
                $attributes = \Agency\Modules\Components\Registry::attributes($manifest);
                foreach (array_merge($manifest['props'], $manifest['slots']) as $entry) {
                    $attributes[$entry['name']]['label'] = $entry['label'] === 'Content' ? ucfirst($entry['name']) : $entry['label'];
                    if (isset($entry['format'])) { $attributes[$entry['name']]['format'] = $entry['format']; }
                }
                if (isset($attributes['items'])) { $attributes['items']['default'] = []; }
            }
        }
        $contracts[$id] = ['title' => $label, 'attributes' => $attributes];
    }
    $custom = [
        'home' => ['title' => $title, 'limit' => $limit],
        'header' => [
            'navigationId' => $field('integer', __('Navigation menu', 'agency-block-theme'), ['minimum' => 0, 'format' => 'navigation']),
            'searchPlaceholder' => $field('string', __('Search label', 'agency-block-theme')),
        ],
        'hero' => [
            'title' => $title, 'description' => $field('string', __('Description (empty uses collection)', 'agency-block-theme')),
            'image' => $field('string', __('Hero image URL', 'agency-block-theme'), ['format' => 'image']),
            'imageAlt' => $field('string', __('Image description', 'agency-block-theme')),
            'collection' => $field('string', __('Collection slug (empty uses first collection)', 'agency-block-theme')),
            'actionLabel' => $field('string', __('Button label', 'agency-block-theme')),
            'actionUrl' => $field('string', __('Button URL', 'agency-block-theme'), ['format' => 'url']),
            'variant' => $field('string', __('Layout', 'agency-block-theme'), ['enum' => ['auto', 'minimal', 'overlay', 'split', 'centered', 'compact']]),
            'tone' => $field('string', __('Tone', 'agency-block-theme'), ['enum' => ['transparent', 'surface', 'muted', 'brand', 'soft', 'contrast']]),
            'align' => $field('string', __('Alignment', 'agency-block-theme'), ['enum' => ['start', 'center']]),
            'mediaPosition' => $field('string', __('Media position', 'agency-block-theme'), ['enum' => ['start', 'end']]),
            'eyebrow' => $field('string', __('Eyebrow', 'agency-block-theme')),
            'secondaryActionLabel' => $field('string', __('Secondary button label', 'agency-block-theme')),
            'secondaryActionUrl' => $field('string', __('Secondary button URL', 'agency-block-theme'), ['format' => 'url']),
        ],
        'product-grid' => [
            'title' => $title, 'description' => $field('string', __('Description', 'agency-block-theme')), 'limit' => $limit, 'columns' => $columns,
            'variant' => $field('string', __('Layout', 'agency-block-theme'), ['enum' => ['grid', 'list', 'rail', 'carousel']]),
            'loading' => $field('boolean', __('Show loading placeholders', 'agency-block-theme')),
            'errorMessage' => $field('string', __('Request error message', 'agency-block-theme')),
            'category' => $field('string', __('Category slugs (comma separated)', 'agency-block-theme')),
            'tag' => $field('string', __('Tag slugs (comma separated)', 'agency-block-theme')),
            'include' => $field('array', __('Product IDs in display order', 'agency-block-theme')),
            'orderby' => $field('string', __('Sort products', 'agency-block-theme'), ['enum' => ['date', 'featured', 'price-asc', 'price-desc', 'rating', 'popularity', 'title', 'include']]),
            'onSale' => $field('boolean', __('Sale products only', 'agency-block-theme')),
            'featured' => $field('boolean', __('Featured products only', 'agency-block-theme')),
            'showWishlist' => $field('boolean', __('Show wishlist button', 'agency-block-theme')),
            'showRating' => $field('boolean', __('Show ratings', 'agency-block-theme')),
            'cardTone' => $field('string', __('Card colour block (cycle alternates tones)', 'agency-block-theme'), ['enum' => ['plain', 'accent', 'warm', 'cool', 'fresh', 'contrast', 'cycle']]),
            'actionLabel' => $field('string', __('Section link label', 'agency-block-theme')),
            'actionUrl' => $field('string', __('Section link URL', 'agency-block-theme'), ['format' => 'url']),
        ],
        'collection-grid' => [
            'title' => $title, 'description' => $field('string', __('Description', 'agency-block-theme')),
            'limit' => $limit, 'columns' => $columns,
            'variant' => $field('string', __('Layout', 'agency-block-theme'), ['enum' => ['grid', 'mosaic', 'rail', 'minimal']]),
            'slugs' => $field('string', __('Category slugs in display order (comma separated)', 'agency-block-theme')),
            'actionLabel' => $field('string', __('Section link label', 'agency-block-theme')),
            'actionUrl' => $field('string', __('Section link URL', 'agency-block-theme'), ['format' => 'url']),
        ],
        'product-spotlight' => ['productId' => $product],
        'product-details' => ['productId' => $product, 'galleryStyle' => $galleryStyle, 'swatches' => $swatches],
        'product-gallery' => ['productId' => $product, 'columns' => $columns, 'galleryStyle' => $galleryStyle],
        // Split product-page modules: merchants reorder them in the Site Editor.
        'product-summary' => [
            'productId' => $product,
            'showCategory' => $field('boolean', __('Show category eyebrow', 'agency-block-theme'), ['default' => true]),
            'showRating' => $field('boolean', __('Show rating link', 'agency-block-theme'), ['default' => true]),
        ],
        'product-excerpt' => ['productId' => $product],
        'product-purchase' => ['productId' => $product, 'swatches' => $swatches],
        'product-description' => [
            'productId' => $product, 'title' => $title,
            'showAdditional' => $field('boolean', __('Show additional information', 'agency-block-theme'), ['default' => true]),
            'showSku' => $field('boolean', __('Show SKU', 'agency-block-theme'), ['default' => true]),
        ],
        'product-dimensions' => ['productId' => $product, 'title' => $title],
        'product-specs' => ['productId' => $product, 'title' => $title],
        'collection-header' => [
            'style' => $field('string', __('Header style', 'agency-block-theme'), ['enum' => ['split', 'banner', 'display'], 'default' => 'split']),
            'eyebrow' => $field('string', __('Eyebrow (empty uses parent category)', 'agency-block-theme')),
            'showDescription' => $field('boolean', __('Show category description', 'agency-block-theme'), ['default' => true]),
            'showImage' => $field('boolean', __('Show category image', 'agency-block-theme'), ['default' => true]),
        ],
        'catalog' => [
            'showTitle' => $field('boolean', __('Show page heading (turn off under a collection header)', 'agency-block-theme'), ['default' => true]),
            'columns' => $field('integer', __('Desktop columns', 'agency-block-theme'), ['minimum' => 2, 'maximum' => 4]),
            'cardTone' => $field('string', __('Card colour block (cycle alternates tones)', 'agency-block-theme'), ['enum' => ['plain', 'accent', 'warm', 'cool', 'fresh', 'contrast', 'cycle']]),
            'filters' => $field('boolean', __('Show filters', 'agency-block-theme'), ['default' => true]),
        ],
        'product-reviews' => ['productId' => $product],
        'recommendations' => ['title' => $title, 'productId' => $product, 'limit' => $limit, 'columns' => $columns, 'strategy' => $field('string', __('Recommendation source', 'agency-block-theme'), ['enum' => ['related', 'upsell', 'cross-sell', 'cart']])],
        'product-accordion' => ['productId' => $product],
        'recently-viewed' => ['title' => $title, 'limit' => $limit, 'columns' => $columns],
        'testimonials' => ['title' => $title, 'items' => $field('array', __('Quotes: quote, author and role', 'agency-block-theme'), ['default' => []]), 'columns' => $columns],
        'rich-text' => ['title' => $title, 'content' => $field('string', __('Content HTML', 'agency-block-theme'), ['format' => 'html'])],
        'footer' => ['groups' => $field('array', __('Link groups: title and links (label, url)', 'agency-block-theme'))],
    ];
    foreach ($custom as $id => $attributes) { $contracts[$id]['attributes'] = $attributes; }
    return $contracts;
}

function agency_storefront_attributes(array $contract): array {
    $result = [];
    foreach ($contract['attributes'] as $key => $field) {
        $result[$key] = array_intersect_key($field, array_flip(['type', 'default', 'enum', 'items']));
    }
    return $result;
}

/**
 * Render one product-page module with the WooCommerce `$product` global set,
 * then restore it. Returns '' for missing, hidden or protected products.
 *
 * @param callable(\WC_Product, int): string $render
 */
function agency_storefront_with_product(array $args, callable $render): string {
    $id = !empty($args['productId']) ? absint($args['productId']) : get_queried_object_id();
    if (!$id || get_post_type($id) !== 'product' || post_password_required($id)) { return ''; }
    $product = wc_get_product($id);
    if (!$product || !$product->is_visible()) { return ''; }
    $previousProduct = $GLOBALS['product'] ?? null;
    $GLOBALS['product'] = $product;
    try { return (string) $render($product, $id); }
    finally { $GLOBALS['product'] = $previousProduct; }
}

/** True the first time a key is seen in this request (notices, structured data). */
function agency_storefront_once(string $key): bool {
    static $seen = [];
    if (isset($seen[$key])) { return false; }
    $seen[$key] = true;
    return true;
}

/** Product notices, hooks and structured data once per product per request. */
function agency_storefront_product_preamble(\WC_Product $product): string {
    if (!agency_storefront_once('preamble-' . $product->get_id())) { return ''; }
    ob_start();
    do_action('woocommerce_before_single_product');
    if (is_singular('product') && get_queried_object_id() === $product->get_id() && isset(WC()->structured_data)) { WC()->structured_data->generate_product_data($product); }
    return (string) ob_get_clean();
}

/** Colour values for a product's colour attribute terms, keyed by term slug. */
function agency_storefront_swatch_colors(\WC_Product $product): array {
    $colors = [];
    $keys = (array) apply_filters('agency_storefront_swatch_meta_keys', ['agency_swatch', 'swatch_color', 'color']);
    foreach ($product->get_attributes() as $name => $attribute) {
        if (!is_object($attribute) || !$attribute->is_taxonomy() || preg_match('/colou?r/i', (string) $name . ' ' . wc_attribute_label((string) $name)) !== 1) { continue; }
        $terms = wc_get_product_terms($product->get_id(), (string) $name);
        foreach (is_wp_error($terms) ? [] : $terms as $term) {
            foreach ($keys as $key) {
                $value = trim((string) get_term_meta($term->term_id, (string) $key, true));
                if ($value !== '' && preg_match('/^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,24}|(?:rgb|hsl)a?\([0-9.,%\s\/]+\))$/', $value) === 1) { $colors[$term->slug] = $value; break; }
            }
        }
    }
    return $colors;
}

// Gallery, collection-header and catalog layout styles for the split storefront blocks.
$agency_storefront_pages_style = static function (): void {
    $path = get_theme_file_path('/assets/storefront-pages.css');
    if (is_file($path)) { wp_enqueue_style('agency-storefront-pages', get_theme_file_uri('/assets/storefront-pages.css'), ['agency-storefront'], (string) filemtime($path)); }
};
add_action('wp_enqueue_scripts', $agency_storefront_pages_style, 20);
add_action('enqueue_block_editor_assets', static function (): void {
    $path = get_theme_file_path('/assets/storefront-pages.css');
    if (is_file($path)) { wp_enqueue_style('agency-storefront-pages-editor', get_theme_file_uri('/assets/storefront-pages.css'), [], (string) filemtime($path)); }
});
