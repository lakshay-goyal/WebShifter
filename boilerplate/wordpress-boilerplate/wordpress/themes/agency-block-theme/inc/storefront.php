<?php
/** Presentation adapters. Woo domain logic stays in modules/commerce. */
declare(strict_types=1);
if (!defined('ABSPATH')) { exit; }
require_once __DIR__ . '/section-contracts.php';

function agency_storefront_ready(): bool {
    return class_exists('\Agency\Modules\Commerce\ProductRepository') && function_exists('agency_component') && function_exists('wc_get_product');
}

function agency_storefront_sections(): array {
    return [
        'home' => 'Storefront home', 'header' => 'Storefront header', 'footer' => 'Storefront footer',
        'announcement-bar' => 'Announcement bar',
        'hero' => 'Hero', 'product-grid' => 'Product grid', 'collection-grid' => 'Collection grid',
        'catalog' => 'Collection / search results', 'product-details' => 'Product details',
        'product-gallery' => 'Product gallery', 'product-reviews' => 'Product reviews',
        'product-summary' => 'Product summary', 'product-excerpt' => 'Product excerpt',
        'product-purchase' => 'Product purchase', 'product-description' => 'Product description',
        'product-dimensions' => 'Product dimensions', 'product-specs' => 'Product specifications',
        'collection-header' => 'Collection header',
        'breadcrumbs' => 'Breadcrumbs', 'filters' => 'Collection filters',
        'cart-summary' => 'Cart summary', 'free-shipping-progress' => 'Free shipping progress',
        'wishlist' => 'Wishlist', 'recently-viewed' => 'Recently viewed',
        'faq' => 'FAQ', 'feature-grid' => 'Feature grid', 'trust-signals' => 'Trust signals',
        'testimonial' => 'Testimonial', 'promo-banner' => 'Promo banner', 'newsletter' => 'Newsletter',
        'product-accordion' => 'Product accordion', 'free-shipping' => 'Free shipping',
        'value-props' => 'Value propositions', 'testimonials' => 'Testimonials', 'rich-text' => 'Rich text',
        'trust-badges' => 'Trust badges',
        'pricing-comparison' => 'Pricing comparison', 'recommendations' => 'Recommendations',
        'editorial-story' => 'Editorial story', 'logo-cloud' => 'Logo cloud', 'marquee' => 'Marquee ribbon',
        'product-spotlight' => 'Product spotlight', 'product-comparison' => 'Product comparison',
        'reviews-section' => 'Reviews section', 'purchase-options' => 'Purchase options',
        'gallery' => 'Section gallery', 'design-system' => 'Component gallery',
    ];
}

function agency_storefront_render(string $section, array $args = []): string {
    if (!agency_storefront_ready()) {
        if ($section === 'announcement-bar') { return ''; }
        if ($section === 'header' || $section === 'footer') {
            return '<div class="storefront-container storefront-section"><a href="' . esc_url(home_url('/')) . '">' . esc_html(get_bloginfo('name')) . '</a></div>';
        }
        return '<p>' . esc_html__('Enable the commerce and components services for the storefront.', 'agency-block-theme') . '</p>';
    }
    if (!isset(agency_storefront_sections()[$section])) { return ''; }
    ob_start();
    // Section names come from the fixed registry, never a request-supplied path.
    $file = get_theme_file_path('/sections/' . $section . '.php');
    if (is_file($file)) { include $file; }
    else { echo agency_storefront_shared_section($section, $args); }
    return (string) ob_get_clean();
}

function agency_storefront_shared_section(string $section, array $args): string {
    $templates = '\Agency\Modules\Commerce\Templates';
    $id = !empty($args['productId']) ? absint($args['productId']) : get_queried_object_id();
    if ($id && in_array($section, ['product-details', 'product-gallery', 'product-accordion', 'product-reviews', 'product-spotlight'], true) && post_password_required($id)) {
        return in_array($section, ['product-details', 'product-spotlight'], true) ? get_the_password_form(get_post($id)) : '';
    }
    switch ($section) {
        case 'product-reviews':
            if (!\Agency\Modules\Commerce\Settings::bool('enable_reviews', true) || !\Agency\Modules\Commerce\ProductRepository::find($id)) { return ''; }
            if (!is_singular('product') || get_queried_object_id() !== $id) { return $templates::reviews($id, $args + ['showForm' => false, 'showSort' => false]); }
            $previousProduct = $GLOBALS['product'] ?? null;
            $GLOBALS['product'] = wc_get_product($id);
            ob_start();
            try { comments_template(); return (string) ob_get_clean(); }
            finally { $GLOBALS['product'] = $previousProduct; }
        case 'product-accordion':
            $product = wc_get_product($id);
            if (!$product || !$product->is_visible()) { return ''; }
            return agency_component('faq', ['title' => __('Product details', 'agency-block-theme'), 'items' => [['question' => __('Description', 'agency-block-theme'), 'answer' => wp_strip_all_tags($product->get_description())]]]);
        case 'product-spotlight':
            return $templates::productSpotlight($id, $args);
        case 'recommendations':
            $limit = max(1, min(24, (int) ($args['limit'] ?? 4)));
            $strategy = (string) ($args['strategy'] ?? 'related');
            $items = $strategy === 'cart' ? \Agency\Modules\Commerce\Recommendations::forCart($limit) : \Agency\Modules\Commerce\Recommendations::products($id, $limit, $strategy);
            return $items ? agency_storefront_render('product-grid', $args + ['title' => __('You may also like', 'agency-block-theme'), 'include' => array_column($items, 'id'), 'limit' => $limit, 'orderby' => 'include']) : '';
        case 'value-props': return agency_component('feature-grid', $args + ['items' => []]);
        case 'trust-badges': return agency_component('trust-signals', $args + ['items' => []]);
        case 'testimonials':
            if (empty($args['items'])) { return ''; }
            $html = '<section class="storefront-container storefront-section">';
            if (!empty($args['title'])) { $html .= '<h2>' . esc_html($args['title']) . '</h2>'; }
            $html .= '<div class="storefront-testimonials" style="--storefront-columns:' . max(1, min(4, (int) ($args['columns'] ?? 3))) . '">';
            foreach (array_slice((array) $args['items'], 0, 24) as $item) {
                if (is_array($item) && !empty($item['quote'])) { $html .= agency_component('testimonial', $item + ['author' => '', 'role' => '']); }
            }
            return $html . '</div></section>';
        case 'rich-text': return '<section class="storefront-container storefront-section">' . (!empty($args['title']) ? '<h2>' . esc_html($args['title']) . '</h2>' : '') . wp_kses_post((string) ($args['content'] ?? '')) . '</section>';
        case 'filters': return $templates::filters($args);
        case 'cart-summary': return $templates::orderSummary($args);
        case 'wishlist': return $templates::wishlist($args);
        case 'breadcrumbs':
            ob_start(); woocommerce_breadcrumb(); return (string) ob_get_clean();
        case 'free-shipping-progress':
        case 'free-shipping':
            $shipping = \Agency\Modules\Commerce\Cart::summary()['free_shipping'] ?? [];
            if (empty($shipping['enabled'])) { return ''; }
            return agency_component('progress', ['value' => (int) ($shipping['progress'] ?? 0), 'label' => (string) ($shipping['message'] ?? '')]);
        case 'recently-viewed':
            // History lives in the browser (assets/recently-viewed.js), so the page itself stays cacheable.
            if (!\Agency\Modules\Commerce\RecentlyViewed::enabled()) { return ''; }
            $limit = max(1, min(24, (int) ($args['limit'] ?? 4)));
            if (isset($args['_ids']) && is_array($args['_ids'])) {
                $ids = array_slice($args['_ids'], 0, $limit);
                unset($args['_ids']);
                return $ids ? agency_storefront_render('product-grid', $args + ['title' => __('Recently viewed', 'agency-block-theme'), 'include' => $ids, 'limit' => $limit, 'orderby' => 'include']) : '';
            }
            wp_enqueue_script('agency-recently-viewed');
            return sprintf('<div class="agency-recently-viewed" data-agency-recently-viewed data-limit="%d" data-columns="%d" data-exclude="%d" hidden></div>', $limit, max(1, min(6, (int) ($args['columns'] ?? 4))), is_singular('product') ? (int) $id : 0);
        case 'newsletter':
            $form = apply_filters('agency_storefront_newsletter_form', '');
            // No fake subscription endpoint or success message.
            if (!is_string($form) || $form === '') { return ''; }
            return agency_component('newsletter', array_replace(['form' => $form], $args));
        default: return agency_component($section, $args);
    }
}

add_action('init', static function (): void {
    add_shortcode('agency_storefront', static function ($attrs): string {
        $attrs = is_array($attrs) ? $attrs : [];
        return agency_storefront_render((string) ($attrs['section'] ?? 'home'), $attrs);
    });
    wp_register_script('agency-storefront-editor', get_theme_file_uri('/assets/storefront-editor.js'), ['wp-blocks', 'wp-element', 'wp-block-editor', 'wp-components', 'wp-server-side-render', 'wp-data', 'wp-core-data'], (string) filemtime(get_theme_file_path('/assets/storefront-editor.js')), true);
    foreach (agency_storefront_contracts() as $id => $contract) {
        register_block_type('agency-storefront/' . $id, [
            'api_version' => 3, 'title' => $contract['title'], 'category' => 'agency-commerce',
            'attributes' => agency_storefront_attributes($contract),
            'supports' => ['html' => false, 'align' => ['wide', 'full']],
            'editor_script' => 'agency-storefront-editor',
            'render_callback' => static fn (array $attrs): string => agency_storefront_render($id, $attrs),
        ]);
    }
});

add_action('enqueue_block_editor_assets', static function (): void {
    wp_enqueue_script('agency-storefront-editor');
    wp_add_inline_script('agency-storefront-editor', 'window.agencyStorefrontSections=' . wp_json_encode(agency_storefront_contracts()) . ';window.agencyStorefrontNavigationUrl=' . wp_json_encode(admin_url('site-editor.php?path=/navigation')) . ';', 'before');
    wp_enqueue_style('agency-block-theme', get_stylesheet_uri(), [], wp_get_theme()->get('Version'));
    wp_enqueue_style('agency-storefront-editor', get_theme_file_uri('/assets/storefront.css'), ['agency-block-theme'], (string) filemtime(get_theme_file_path('/assets/storefront.css')));
});

add_filter('block_categories_all', static function (array $categories): array {
    $categories[] = ['slug' => 'agency-commerce', 'title' => __('Storefront sections', 'agency-block-theme')];
    return $categories;
});

add_action('rest_api_init', static function (): void {
    register_rest_route('agency/v1', '/recently-viewed', [
        'methods' => 'GET',
        // Public: the response only lists products anyone can already see; it carries no visitor data.
        'permission_callback' => '__return_true',
        'args' => [
            'ids' => ['type' => 'string', 'required' => true, 'validate_callback' => static fn ($v): bool => is_string($v) && strlen($v) <= 200 && preg_match('/^[0-9,]*$/', $v) === 1],
            'exclude' => ['type' => 'integer', 'default' => 0, 'minimum' => 0],
            'limit' => ['type' => 'integer', 'default' => 4, 'minimum' => 1, 'maximum' => 24],
            'columns' => ['type' => 'integer', 'default' => 4, 'minimum' => 1, 'maximum' => 6],
        ],
        'callback' => static function (WP_REST_Request $request): WP_REST_Response {
            $ready = agency_storefront_ready() && class_exists('\Agency\Modules\Commerce\RecentlyViewed');
            $ids = $ready ? \Agency\Modules\Commerce\RecentlyViewed::fromList((string) $request['ids'], (int) $request['exclude']) : [];
            $html = $ids ? agency_storefront_render('recently-viewed', ['_ids' => $ids, 'limit' => (int) $request['limit'], 'columns' => (int) $request['columns']]) : '';
            $response = new WP_REST_Response(['html' => $html, 'count' => count($ids)]);
            $response->header('Cache-Control', 'public, max-age=300');
            return $response;
        },
    ]);
});

add_action('wp_enqueue_scripts', static function (): void {
    wp_register_script('agency-recently-viewed', get_theme_file_uri('/assets/recently-viewed.js'), [], (string) filemtime(get_theme_file_path('/assets/recently-viewed.js')), ['in_footer' => true, 'strategy' => 'defer']);
    $recentlyViewed = class_exists('\Agency\Modules\Commerce\RecentlyViewed') && \Agency\Modules\Commerce\RecentlyViewed::enabled();
    if ($recentlyViewed) {
        wp_localize_script('agency-recently-viewed', 'agencyRecentlyViewed', ['endpoint' => esc_url_raw(rest_url('agency/v1/recently-viewed')), 'current' => function_exists('is_product') && is_product() ? (int) get_queried_object_id() : 0, 'max' => 15]);
        // Product pages record the view even when no recently viewed section is on the page.
        if (function_exists('is_product') && is_product()) { wp_enqueue_script('agency-recently-viewed'); }
    }
    wp_enqueue_style('agency-storefront', get_theme_file_uri('/assets/storefront.css'), ['agency-block-theme'], (string) filemtime(get_theme_file_path('/assets/storefront.css')));
    if (function_exists('is_product') && is_product()) {
        wp_enqueue_style('agency-product', get_theme_file_uri('/assets/product.css'), ['agency-storefront'], (string) filemtime(get_theme_file_path('/assets/product.css')));
        // The legacy Woo gallery is explicitly hosted by our native block theme.
        wp_enqueue_script('wc-flexslider');
        wp_enqueue_script('wc-zoom');
        wp_enqueue_script('wc-photoswipe-ui-default');
        wp_enqueue_style('photoswipe-default-skin');
        wp_enqueue_script('wc-single-product');
        wp_enqueue_script('wc-add-to-cart-variation');
        wp_enqueue_script('agency-product', get_theme_file_uri('/assets/product.js'), ['wc-single-product', 'wc-add-to-cart-variation'], (string) filemtime(get_theme_file_path('/assets/product.js')), true);
        wp_localize_script('agency-product', 'agencyProduct', ['decrease' => __('Decrease quantity', 'agency-block-theme'), 'increase' => __('Increase quantity', 'agency-block-theme'), 'quantity' => __('Quantity', 'agency-block-theme'), 'selection' => __('Choose an option', 'agency-block-theme')]);
        add_action('wp_footer', 'woocommerce_photoswipe');
    }
    if (is_page(['sections', 'design-system'])) { wp_enqueue_style('agency-ui-base'); }
});

add_filter('wp_robots', static function (array $robots): array {
    if (is_page(['sections', 'design-system'])) { $robots['noindex'] = true; $robots['nofollow'] = true; }
    return $robots;
});
