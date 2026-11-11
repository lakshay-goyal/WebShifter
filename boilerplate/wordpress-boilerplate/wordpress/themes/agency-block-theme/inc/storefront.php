<?php
/** Presentation adapters. Woo domain logic stays in modules/commerce. */
declare(strict_types=1);
if (!defined('ABSPATH')) { exit; }

function agency_storefront_ready(): bool {
    return class_exists('\Agency\Modules\Commerce\ProductRepository') && function_exists('agency_component') && function_exists('wc_get_product');
}

function agency_storefront_sections(): array {
    return [
        'home' => 'Storefront home', 'header' => 'Storefront header', 'footer' => 'Storefront footer',
        'hero' => 'Hero', 'product-grid' => 'Product grid', 'collection-grid' => 'Collection grid',
        'catalog' => 'Collection / search results', 'product-details' => 'Product details',
        'product-gallery' => 'Product gallery', 'product-reviews' => 'Product reviews',
        'breadcrumbs' => 'Breadcrumbs', 'filters' => 'Collection filters',
        'cart-summary' => 'Cart summary', 'free-shipping-progress' => 'Free shipping progress',
        'wishlist' => 'Wishlist', 'recently-viewed' => 'Recently viewed',
        'faq' => 'FAQ', 'feature-grid' => 'Feature grid', 'trust-signals' => 'Trust signals',
        'testimonial' => 'Testimonial', 'promo-banner' => 'Promo banner', 'newsletter' => 'Newsletter',
        'product-accordion' => 'Product accordion', 'free-shipping' => 'Free shipping',
        'value-props' => 'Value propositions', 'testimonials' => 'Testimonials', 'rich-text' => 'Rich text',
        'gallery' => 'Section gallery', 'design-system' => 'Component gallery',
    ];
}

function agency_storefront_render(string $section, array $args = []): string {
    if (!agency_storefront_ready()) {
        if ($section === 'header' || $section === 'footer') {
            return '<div class="storefront-container storefront-section"><a href="' . esc_url(home_url('/')) . '">' . esc_html(get_bloginfo('name')) . '</a></div>';
        }
        return '<p>' . esc_html__('Enable the commerce and components services for the storefront.', 'agency-block-theme') . '</p>';
    }
    if (!isset(agency_storefront_sections()[$section])) { return ''; }
    $args = array_filter($args, static fn ($value): bool => $value !== '' && $value !== 0);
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
    if ($id && in_array($section, ['product-details', 'product-gallery', 'product-accordion', 'product-reviews'], true) && post_password_required($id)) {
        return $section === 'product-details' ? get_the_password_form(get_post($id)) : '';
    }
    switch ($section) {
        case 'product-details':
            // Woo's native add-to-cart form resolves variation IDs, stock and nonces.
            $product = wc_get_product($id);
            if (!$product || !$product->is_visible()) { return ''; }
            $GLOBALS['product'] = $product;
            ob_start();
            do_action('woocommerce_before_single_product');
            echo '<div class="storefront-pdp">';
            echo agency_storefront_render('product-gallery', ['productId' => $id]);
            echo '<div class="storefront-purchase"><h1>' . esc_html($product->get_name()) . '</h1>';
            echo '<div class="storefront-price">' . wp_kses_post($product->get_price_html()) . '</div>';
            echo wp_kses_post(wpautop($product->get_short_description()));
            woocommerce_template_single_add_to_cart();
            echo '<details><summary>' . esc_html__('Product details', 'agency-block-theme') . '</summary>' . wp_kses_post(wpautop($product->get_description())) . '</details>';
            echo '</div></div>';
            $related = \Agency\Modules\Commerce\ProductRepository::related($id, 4);
            if ($related) { echo agency_storefront_render('product-grid', ['title' => __('You may also like', 'agency-block-theme'), 'include' => array_column($related, 'id'), 'limit' => 4]); }
            do_action('woocommerce_after_single_product');
            return (string) ob_get_clean();
        case 'product-gallery':
            $product = \Agency\Modules\Commerce\ProductRepository::find($id);
            if (!$product) { return ''; }
            $images = array_values(array_filter(array_merge([$product['image'] ?? null], $product['gallery'] ?? [])));
            return agency_component('media-gallery', ['columns' => 1, 'images' => $images]);
        case 'product-reviews': return $templates::reviews($id, $args);
        case 'product-accordion':
            $product = wc_get_product($id);
            if (!$product || !$product->is_visible()) { return ''; }
            return agency_component('faq', ['title' => __('Product details', 'agency-block-theme'), 'items' => [['question' => __('Description', 'agency-block-theme'), 'answer' => wp_strip_all_tags($product->get_description())]]]);
        case 'value-props': return agency_component('feature-grid', $args);
        case 'testimonials': return agency_component('testimonial', $args);
        case 'rich-text': return '<section class="storefront-container storefront-section">' . wp_kses_post((string) ($args['content'] ?? '<p>Add your store content in the block editor.</p>')) . '</section>';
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
            $ids = \Agency\Modules\Commerce\RecentlyViewed::ids($id);
            return $ids ? agency_storefront_render('product-grid', ['title' => __('Recently viewed', 'agency-block-theme'), 'include' => array_slice($ids, 0, 4)]) : '';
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
    foreach (agency_storefront_sections() as $id => $title) {
        register_block_type('agency-storefront/' . $id, [
            'api_version' => 3, 'title' => $title, 'category' => 'agency-commerce',
            'attributes' => [
                'title' => ['type' => 'string', 'default' => ''],
                'limit' => ['type' => 'integer', 'default' => 8],
                'productId' => ['type' => 'integer', 'default' => 0],
            ],
            'supports' => ['html' => false, 'align' => ['wide', 'full']],
            'editor_script' => 'agency-storefront-editor',
            'render_callback' => static fn (array $attrs): string => agency_storefront_render($id, $attrs),
        ]);
    }
});

add_action('enqueue_block_editor_assets', static function (): void {
    wp_enqueue_script('agency-storefront-editor', get_theme_file_uri('/assets/storefront-editor.js'), ['wp-blocks', 'wp-element', 'wp-block-editor', 'wp-components', 'wp-server-side-render'], '1.0.0', true);
    wp_add_inline_script('agency-storefront-editor', 'window.agencyStorefrontSections=' . wp_json_encode(agency_storefront_sections()) . ';', 'before');
});

add_filter('block_categories_all', static function (array $categories): array {
    $categories[] = ['slug' => 'agency-commerce', 'title' => __('Storefront sections', 'agency-block-theme')];
    return $categories;
});

add_action('wp_enqueue_scripts', static function (): void {
    wp_enqueue_style('agency-storefront', get_theme_file_uri('/assets/storefront.css'), ['agency-block-theme'], (string) filemtime(get_theme_file_path('/assets/storefront.css')));
    if (function_exists('is_product') && is_product()) { wp_enqueue_script('wc-add-to-cart-variation'); }
    if (is_page(['sections', 'design-system'])) { wp_enqueue_style('agency-ui-base'); }
});

add_filter('wp_robots', static function (array $robots): array {
    if (is_page(['sections', 'design-system'])) { $robots['noindex'] = true; $robots['nofollow'] = true; }
    return $robots;
});
