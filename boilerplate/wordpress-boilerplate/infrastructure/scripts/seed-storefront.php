<?php
/** Idempotent starter content. Never overwrite an edited page or an existing catalogue. */
if (!defined('ABSPATH')) { exit(1); }
$root = '/workspace';
$contentDir = $root . '/infrastructure/content/pages';
$commerce = class_exists('Agency\\Modules\\Commerce\\ProductRepository') && class_exists('WooCommerce') && \Agency\Modules\Commerce\Settings::enabled();
$legacy = json_decode(file_get_contents($root . '/infrastructure/content/legacy-page-hashes.json'), true);
function agency_seed_page(string $slug, string $title, string $content, array $legacy): int {
    $page = get_page_by_path($slug);
    $hash = hash('sha256', $content);
    if ($page) {
        $current = hash('sha256', $page->post_content);
        $previous = get_post_meta($page->ID, '_agency_seed_hash', true);
        if ($current !== $hash && $page->post_content !== '' && $current !== $previous && !in_array($current, $legacy[$slug] ?? [], true)) {
            WP_CLI::log("Preserved edited page: $slug");
            return $page->ID;
        }
        $id = wp_update_post(['ID' => $page->ID, 'post_content' => $content], true);
    } else {
        $id = wp_insert_post(['post_type' => 'page', 'post_title' => $title, 'post_name' => $slug, 'post_content' => $content, 'post_status' => 'publish'], true);
    }
    if (is_wp_error($id)) { WP_CLI::error($id->get_error_message()); }
    update_post_meta($id, '_agency_seed_hash', $hash);
    WP_CLI::log("Seeded page: $slug");
    return (int) $id;
}
$homeContent = $commerce ? file_get_contents($contentDir . '/home.html') : '<!-- wp:heading {"level":1} --><h1 class="wp-block-heading">Welcome</h1><!-- /wp:heading --><!-- wp:paragraph --><p>Add your client content in the block editor.</p><!-- /wp:paragraph -->';
$home = agency_seed_page('home', 'Home', $homeContent, $legacy);
update_option('show_on_front', 'page'); update_option('page_on_front', $home);
$privacy = agency_seed_page('privacy-policy', 'Privacy Policy', file_get_contents($contentDir . '/privacy.html'), $legacy);
update_option('wp_page_for_privacy_policy', $privacy);
agency_seed_page('accessibility', 'Accessibility', file_get_contents($contentDir . '/accessibility.html'), $legacy);
if ($commerce) {
    // A development preview must remain browsable after Woo's first admin init.
    // Production launch/visibility remains a merchant-controlled Woo setting.
    if (wp_get_environment_type() === 'development') { update_option('woocommerce_coming_soon', 'no'); }
    agency_seed_page('about', 'About', file_get_contents($contentDir . '/about.html'), $legacy);
    agency_seed_page('contact', 'Contact', file_get_contents($contentDir . '/contact.html'), $legacy);
    WC_Install::create_pages(); // Official Cart/Checkout blocks and account endpoint setup.
    foreach (['collections' => ['Collections','collection-grid'], 'wishlist' => ['Wishlist','wishlist'], 'search' => ['Search','catalog'], 'sections' => ['Sections','gallery'], 'design-system' => ['Design System','design-system']] as $slug => [$title,$section]) {
        $id = agency_seed_page($slug, $title, '<!-- wp:agency-storefront/' . $section . ' /-->', $legacy);
        // Collections gets its own template (the collections-index pattern); the rest use full width.
        if (!get_post_meta($id, '_wp_page_template', true)) { update_post_meta($id, '_wp_page_template', $slug === 'collections' ? 'page-collections' : 'page-full-width'); }
    }
    update_option('page_for_posts', 0);
    $pages = ['cart' => 'cart', 'checkout' => 'checkout', 'myaccount' => 'my-account', 'shop' => 'shop'];
    foreach ($pages as $key => $slug) {
        $page = get_page_by_path($slug);
        if ($page) { update_option('woocommerce_' . $key . '_page_id', $page->ID); }
    }
    // Demo catalogue is local-only, empty-store-only, with explicit opt out.
    $catalogue = new WP_Query(['post_type' => 'product', 'post_status' => ['publish', 'draft', 'pending', 'private', 'future'], 'posts_per_page' => 1, 'fields' => 'ids']);
    if (wp_get_environment_type() === 'development' && getenv('SEED_WOO') !== '0' && !$catalogue->found_posts) {
        require_once ABSPATH . 'wp-admin/includes/image.php';
        require_once ABSPATH . 'wp-admin/includes/file.php';
        require_once ABSPATH . 'wp-admin/includes/media.php';
        $rows = json_decode(file_get_contents($root . '/infrastructure/content/demo-products.json'), true);
        $categories = [];
        foreach ($rows as $row) {
            $category = $row['category'];
            if (!isset($categories[$category])) {
                $term = term_exists($category, 'product_cat') ?: wp_insert_term($category, 'product_cat', ['description' => 'Explore ' . strtolower($category) . ' in our demo collection.']);
                if (is_wp_error($term)) { WP_CLI::error($term->get_error_message()); }
                $categories[$category] = (int) $term['term_id'];
            }
            $product = !empty($row['sizes']) ? new WC_Product_Variable() : new WC_Product_Simple();
            $product->set_name($row['name']); $product->set_slug(sanitize_title($row['name']));
            $product->set_sku('agency-demo-' . sanitize_title($row['name']));
            $product->set_status('publish'); $product->set_catalog_visibility('visible');
            $product->set_description('Sample catalogue product for local development. Replace this content and image before launching your store.');
            $product->set_short_description('A demo product from the starter catalogue.');
            $product->set_category_ids([$categories[$category]]);
            $product->set_manage_stock(true); $product->set_stock_quantity(25);
            if (!empty($row['sizes'])) {
                $attribute = new WC_Product_Attribute(); $attribute->set_name('Size'); $attribute->set_options($row['sizes']); $attribute->set_visible(true); $attribute->set_variation(true);
                $product->set_attributes([$attribute]);
            } else { $product->set_regular_price((string) $row['price']); }
            $id = $product->save(); update_post_meta($id, '_agency_demo_product', '1');
            $image = media_sideload_image($row['image'], $id, $row['name'], 'id');
            if (is_wp_error($image)) { WP_CLI::warning('Image download failed: ' . $image->get_error_message()); }
            else { $product->set_image_id($image); $product->save(); update_term_meta($categories[$category], 'thumbnail_id', $image); }
            if (!empty($row['sizes'])) {
                foreach ($row['sizes'] as $size) {
                    $variation = new WC_Product_Variation(); $variation->set_parent_id($id); $variation->set_attributes(['size' => $size]);
                    $variation->set_regular_price((string) $row['price']); $variation->set_manage_stock(true); $variation->set_stock_quantity(10); $variation->save();
                }
                WC_Product_Variable::sync($id);
            }
            WP_CLI::log('Demo product: ' . $row['name']);
        }
    }
    $demoCount = (int) (new WP_Query(['post_type' => 'product', 'post_status' => 'publish', 'meta_key' => '_agency_demo_product', 'meta_value' => '1', 'posts_per_page' => 1]))->found_posts;
    if (wp_get_environment_type() === 'development' && $demoCount > 0 && $demoCount === (int) wp_count_posts('product')->publish && !get_option('agency_demo_store_configured')) {
        // Development fixtures only: an offline gateway and a real shipping rate
        // make the complete checkout testable without any payment credentials.
        update_option('woocommerce_default_country', 'US:CA');
        update_option('woocommerce_currency', 'USD');
        update_option('woocommerce_cod_settings', ['enabled' => 'yes', 'title' => 'Local test payment (no charge)', 'description' => 'Development checkout only. No payment is collected.', 'enable_for_virtual' => 'yes']);
        update_option('agency_demo_store_configured', 'yes');
        $zone = new WC_Shipping_Zone(0);
        if (!$zone->get_shipping_methods()) {
            $instance = $zone->add_shipping_method('flat_rate');
            update_option('woocommerce_flat_rate_' . $instance . '_settings', ['title' => 'Demo shipping', 'tax_status' => 'none', 'cost' => '5']);
        }
    }
}
update_option('agency_storefront_seed_version', '2');
flush_rewrite_rules();
WP_CLI::success('Starter content ready. Existing client edits and catalogues preserved.');
