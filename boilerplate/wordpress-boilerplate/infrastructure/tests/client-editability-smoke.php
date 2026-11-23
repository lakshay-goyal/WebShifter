<?php
/** Run only against an isolated acceptance database; all fixtures are restored. */
if (!defined('ABSPATH') || wp_get_environment_type() !== 'development' || getenv('AGENCY_ACCEPTANCE_FIXTURE') !== '1') {
    throw new RuntimeException('Set AGENCY_ACCEPTANCE_FIXTURE=1 only for an isolated development client.');
}
use Agency\Core\ClientSettings;
use Agency\Modules\Commerce\Settings;
$check = static function (bool $ok, string $message): void { if (!$ok) throw new RuntimeException($message); };
$keys = [ClientSettings::OPTION, 'blogname', 'woocommerce_checkout_phone_field', 'woocommerce_checkout_company_field', 'woocommerce_enable_guest_checkout', 'woocommerce_enable_myaccount_registration'];
$old = []; $missing = new stdClass(); $navigation = 0; $user = get_current_user_id();
foreach ($keys as $key) $old[$key] = get_option($key, $missing);
try {
    wp_set_current_user(0);
    $check(is_wp_error(ClientSettings::save('components', ['accent_color' => '#123456'])), 'Anonymous settings mutation must fail.');
    $admins = get_users(['role' => 'administrator', 'number' => 1, 'fields' => 'ID']);
    $check(!empty($admins), 'Fixture administrator required.');
    wp_set_current_user((int) $admins[0]);
    $check(!is_wp_error(ClientSettings::save('components', ['accent_color' => '#123456'])), 'Authorized settings save.');
    $check(agency_config('components', 'accent_color') === '#123456', 'Persisted setting reaches runtime reader.');
    $check(str_contains(Agency\Modules\Components\Settings::css(), '--agency-ui-color-action:#123456'), 'Persisted design setting reaches CSS.');
    update_option('blogname', 'Fixture client brand');
    $check(Settings::brandName() === 'Fixture client brand', 'Native site title is authoritative.');
    update_option('woocommerce_checkout_phone_field', 'required');
    update_option('woocommerce_checkout_company_field', 'hidden');
    update_option('woocommerce_enable_guest_checkout', 'no');
    update_option('woocommerce_enable_myaccount_registration', 'no');
    $check(Settings::bool('checkout_phone_required') && !Settings::bool('checkout_guest') && !Settings::bool('auth_allow_registration'), 'Native Woo options reach commerce readers.');
    $check(get_option('woocommerce_checkout_company_field') === 'hidden', 'Generated config must not override native Woo options.');
    $navigation = wp_insert_post(['post_type' => 'wp_navigation', 'post_status' => 'publish', 'post_title' => 'Acceptance navigation', 'post_content' => '<!-- wp:navigation-link {"label":"First client link","url":"/first/","kind":"custom"} /-->'], true);
    $check(!is_wp_error($navigation), 'Create editable native navigation.');
    $check(str_contains(agency_storefront_render('header', ['navigationId' => $navigation]), 'First client link'), 'Header reads selected navigation.');
    wp_update_post(['ID' => $navigation, 'post_content' => '<!-- wp:navigation-link {"label":"Updated client link","url":"/updated/","kind":"custom"} /-->']);
    $check(str_contains(agency_storefront_render('header', ['navigationId' => $navigation]), 'Updated client link'), 'Saved navigation change reaches header without source edit.');
    $contracts = agency_storefront_contracts();
    $check(isset($contracts['hero']['attributes']['image'], $contracts['hero']['attributes']['variant'], $contracts['product-grid']['attributes']['columns']), 'Existing media and layout controls remain available.');
    WP_CLI::success('11 client editing, native authority and navigation integration checks passed.');
} finally {
    foreach ($old as $key => $value) { if ($value === $missing) delete_option($key); else update_option($key, $value); }
    if (is_int($navigation) && $navigation > 0) wp_delete_post($navigation, true);
    wp_set_current_user($user);
}
