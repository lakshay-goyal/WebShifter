<?php
/** Local Woo integration regression checks. Fixtures are trashed with Woo CRUD. */
use Agency\Modules\Commerce\{ProductRepository, Pagination, Recommendations, Search, Validation, Variants, Checkout};
if (!defined('ABSPATH') || wp_get_environment_type() !== 'development') { throw new RuntimeException('Development site required.'); }
$checks = 0; $fixtures = [];
$nativeOptions = [];
$missingOption = new stdClass();
foreach (['woocommerce_checkout_company_field', 'woocommerce_checkout_phone_field', 'woocommerce_enable_guest_checkout', 'woocommerce_enable_myaccount_registration'] as $key) $nativeOptions[$key] = get_option($key, $missingOption);
$check = static function (bool $condition, string $message) use (&$checks): void {
    if (!$condition) { throw new RuntimeException($message); }
    $checks++;
};
$create = static function (string $name, string $status = 'publish', string $visibility = 'visible', bool $sale = false) use (&$fixtures): WC_Product_Simple {
    $p = new WC_Product_Simple(); $p->set_name($name); $p->set_status($status); $p->set_catalog_visibility($visibility);
    $p->set_regular_price('20'); if ($sale) { $p->set_sale_price('10'); }
    $p->set_stock_status('instock'); $p->save(); $fixtures[] = $p;
    return $p;
};
try {
    $suffix = wp_generate_uuid4();
    $public = $create('Storefront smoke ' . $suffix, 'publish', 'visible', true);
    $draft = $create('Draft ' . $suffix, 'draft');
    $hidden = $create('Hidden ' . $suffix, 'publish', 'hidden');
    $protected = $create('Protected ' . $suffix);
    wp_update_post(['ID' => $protected->get_id(), 'post_password' => wp_generate_password()]);
    $allIds = array_map(static fn ($p): int => $p->get_id(), $fixtures);
    $listed = ProductRepository::query(['include' => $allIds, 'per_page' => 100]);
    $check(array_column($listed['items'], 'id') === [$public->get_id()], 'Public catalogue must exclude drafts, hidden and protected products.');
    $check($listed['total'] === 1, 'Catalogue pagination total must use the same visibility constraints.');
    $sale = ProductRepository::query(['include' => $allIds, 'on_sale' => true]);
    $check(array_column($sale['items'], 'id') === [$public->get_id()], 'Sale query must use actual Woo sale IDs.');
    $check(ProductRepository::find($draft->get_id()) === null, 'Draft direct reads must fail.');
    $check(ProductRepository::find($protected->get_id()) === null, 'Protected direct reads must fail.');
    $check(ProductRepository::find($public->get_id()) !== null, 'Public product direct read must work.');
    $check(rest_do_request('/agency/v1/products/' . $draft->get_id())->get_status() === 404, 'Public product API must reject drafts.');
    $check(rest_do_request('/agency/v1/products/' . $public->get_id())->get_status() === 200, 'Public product API must accept published products.');
    $check(Search::normalize("  shirt \t green  ") === 'shirt green', 'Search whitespace normalization.');
    $check(Search::products('') === [], 'Empty suggestions must not enumerate the catalogue.');
    $check(array_column(Search::products($suffix), 'id') === [$public->get_id()], 'Search visibility must match public search rules.');
    $check(Pagination::state(0)['from'] === 0 && Pagination::state(0)['to'] === 0, 'Empty catalogue range.');
    $check(Pagination::state(13, 2, 12)['from'] === 13 && !Pagination::state(13, 2, 12)['has_next'], 'Last catalogue page.');
    $check(Pagination::size(10000) === 100, 'Page size must be bounded.');
    $check(!Validation::email('customer@example.test garbage'), 'Invalid email must not be silently repaired.');
    $check(Validation::form(['email' => 'bad'], ['email' => ['required' => true, 'email' => true]]) !== [], 'Form validation errors.');
    $public->set_upsell_ids([$hidden->get_id(), $draft->get_id()]); $public->save();
    $check(Recommendations::products($public->get_id(), 4, 'upsell') === [], 'Upsells must respect catalogue visibility.');
    $public->set_upsell_ids([$public->get_id()]); $public->save();
    $check(Recommendations::products($public->get_id(), 4, 'upsell') === [], 'Upsells must exclude seed product.');
    $variable = new WC_Product_Variable(); $variable->set_name('Variable smoke ' . $suffix); $variable->set_status('publish');
    $attribute = new WC_Product_Attribute(); $attribute->set_name('Size'); $attribute->set_options(['Small', 'Large']); $attribute->set_variation(true); $attribute->set_visible(true);
    $variable->set_attributes([$attribute]); $variable->save(); $fixtures[] = $variable;
    foreach (['Small', 'Large'] as $size) {
        $v = new WC_Product_Variation(); $v->set_parent_id($variable->get_id()); $v->set_attributes(['size' => $size]); $v->set_regular_price('20'); $v->set_status('publish'); $v->save(); $fixtures[] = $v;
    }
    WC_Product_Variable::sync($variable->get_id()); $variable = wc_get_product($variable->get_id());
    $check(count(Variants::forProduct($variable)) === 2, 'Variation DTO must include native variations.');
    $check(Variants::match($variable->get_id(), ['Size' => 'Small']) !== null, 'Native variation selection must resolve valid options.');
    $check(Variants::match($variable->get_id(), ['Size' => 'Unknown']) === null, 'Unknown variant combination must fail.');
    $check(Variants::match($variable->get_id(), []) === null, 'Incomplete variant selection must fail.');
    $contracts = agency_storefront_contracts();
    foreach ($contracts as $id => $contract) {
        $registered = WP_Block_Type_Registry::get_instance()->get_registered('agency-storefront/' . $id);
        $check($registered !== null && $registered->attributes === agency_storefront_attributes($contract) + array_diff_key($registered->attributes, agency_storefront_attributes($contract)), 'Server/editor section contract mismatch: ' . $id);
    }
    $check(isset($contracts['product-grid']['attributes']['category']), 'Live product-grid must expose collection selection.');
    $check(isset($contracts['faq']['attributes']['items']), 'FAQ items must be editable.');
    $grid = agency_storefront_render('product-grid', ['title' => 'Curated', 'include' => [$public->get_id()], 'columns' => 2, 'showRating' => false, 'actionLabel' => '']);
    $check(str_contains($grid, '--storefront-columns:2') && str_contains($grid, 'Curated'), 'Product-grid configuration must reach presentation.');
    $check(agency_storefront_render('testimonials', ['items' => []]) === '', 'Do not invent testimonial proof.');
    $quotes = agency_storefront_render('testimonials', ['items' => [['quote' => 'First', 'author' => 'A'], ['quote' => 'Second', 'author' => 'B']]]);
    $check(str_contains($quotes, 'First') && str_contains($quotes, 'Second'), 'Testimonial list rendering.');
    $rich = agency_storefront_render('rich-text', ['content' => '<script>bad()</script><p>Safe</p>']);
    $check(!str_contains($rich, '<script>') && str_contains($rich, '<p>Safe</p>'), 'Editorial HTML must be sanitized.');
    update_option('woocommerce_checkout_company_field', 'hidden');
    update_option('woocommerce_checkout_phone_field', 'required');
    update_option('woocommerce_enable_guest_checkout', 'no');
    update_option('woocommerce_enable_myaccount_registration', 'no');
    $check(get_option('woocommerce_checkout_company_field') === 'hidden', 'Saved native company field policy must not be overridden.');
    $check(apply_filters('style_loader_src', home_url('/theme.css?ver=123456789'), 'agency-test-theme') === home_url('/theme.css?ver=123456789'), 'Theme asset cache keys must survive security filters.');
    $check(!str_contains(apply_filters('style_loader_src', home_url('/core.css?ver=' . get_bloginfo('version')), 'agency-test-core'), 'ver='), 'Core version disclosure remains hidden.');
    $override = static fn ($value, $key) => $key === 'checkout_newsletter_opt_in' ? true : $value;
    add_filter('agency_commerce_setting', $override, 10, 2);
    $check(get_option('woocommerce_enable_guest_checkout') === 'no', 'Guest policy must reach native checkout.');
    $check(get_option('woocommerce_enable_myaccount_registration') === 'no', 'Registration policy must reach native account.');
    $check(get_option('woocommerce_checkout_phone_field') === 'required', 'Phone policy must reach native Store API schema.');
    Checkout::registerFields();
    $fields = wc_get_container()->get(Automattic\WooCommerce\Blocks\Domain\Services\CheckoutFields::class)->get_additional_fields();
    $check(isset($fields['agency/marketing-consent']) && $fields['agency/marketing-consent']['required'] === false, 'Native optional consent field registration.');
    remove_filter('agency_commerce_setting', $override, 10);
    WP_CLI::success($checks . ' storefront integration checks passed.');
} finally {
    foreach ($nativeOptions as $key => $value) { if ($value === $missingOption) delete_option($key); else update_option($key, $value); }
    foreach (array_reverse($fixtures) as $product) { $product->delete(false); }
}
