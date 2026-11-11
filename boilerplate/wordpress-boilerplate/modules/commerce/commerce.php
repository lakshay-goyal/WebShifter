<?php
/**
 * Commerce Services block.
 *
 * The reusable domain layer for a WooCommerce storefront. It owns catalogue
 * queries, money formatting, cart mutations, coupons, wishlist persistence,
 * customer authentication, checkout state, orders and the address book. All
 * behaviour is configured through typed settings or the documented filters.
 *
 * The block never writes order data directly: WooCommerce CRUD/HPOS remains the
 * source of truth for carts, customers and orders.
 */

declare(strict_types=1);

namespace Agency\Modules\Commerce;

if (!defined('ABSPATH')) {
    exit;
}

if (!defined('AGENCY_COMMERCE_DIR')) {
    define('AGENCY_COMMERCE_DIR', __DIR__);
}

if (!defined('AGENCY_COMMERCE_URL')) {
    $agency_commerce_url = function_exists('plugin_dir_url') ? plugin_dir_url(__FILE__) : '';
    define('AGENCY_COMMERCE_URL', $agency_commerce_url);
}
unset($agency_commerce_url);

require_once __DIR__ . '/lib/Permission.php';
require_once __DIR__ . '/lib/Settings.php';
require_once __DIR__ . '/lib/Money.php';
require_once __DIR__ . '/lib/Pagination.php';
require_once __DIR__ . '/lib/Search.php';
require_once __DIR__ . '/lib/Recommendations.php';
require_once __DIR__ . '/lib/Variants.php';
require_once __DIR__ . '/lib/Validation.php';
require_once __DIR__ . '/lib/ProductRepository.php';
require_once __DIR__ . '/lib/Collections.php';
require_once __DIR__ . '/lib/RecentlyViewed.php';
require_once __DIR__ . '/lib/Filters.php';
require_once __DIR__ . '/lib/Cart.php';
require_once __DIR__ . '/lib/Coupons.php';
require_once __DIR__ . '/lib/Wishlist.php';
require_once __DIR__ . '/lib/Auth.php';
require_once __DIR__ . '/lib/Orders.php';
require_once __DIR__ . '/lib/Checkout.php';
require_once __DIR__ . '/lib/Templates.php';
require_once __DIR__ . '/lib/Rest.php';
require_once __DIR__ . '/utils/helpers.php';

final class Plugin
{
    private static ?self $instance = null;

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public function boot(): void
    {
        if (!Settings::enabled()) {
            return;
        }

        add_action('init', [$this, 'init']);
        add_action('woocommerce_init', [Checkout::class, 'registerFields']);
        add_filter('pre_option_woocommerce_enable_guest_checkout', static fn ($value) => Settings::bool('checkout_guest', true) ? $value : 'no');
        foreach (['woocommerce_enable_myaccount_registration', 'woocommerce_enable_signup_and_login_from_checkout'] as $option) {
            add_filter('pre_option_' . $option, static fn ($value) => Settings::bool('auth_allow_registration', true) ? $value : 'no');
        }
        add_action('template_redirect', [RecentlyViewed::class, 'track'], 21);
        add_action('wp_enqueue_scripts', [$this, 'enqueueAssets'], 20);
        add_action('admin_notices', [$this, 'maybeRenderMissingWooNotice']);
    }

    public function init(): void
    {
        if (Settings::bool('rest_enabled', true)) {
            add_action('rest_api_init', [Rest::class, 'register']);
        }

        if (Settings::bool('enable_shortcodes', true)) {
            $this->registerShortcodes();
        }

        /**
         * Fires after the commerce services block has initialised its domain
         * layer. Integrations can register additional filters, routes or
         * template mappings here.
         */
        do_action('agency_commerce_ready', $this);
    }

    public function enqueueAssets(): void
    {
        if (!Settings::bool('enqueue_assets', true) || is_admin()) {
            return;
        }

        $version = '1.0.0';
        $style = AGENCY_COMMERCE_DIR . '/assets/commerce.css';
        $script = AGENCY_COMMERCE_DIR . '/assets/commerce.js';

        wp_register_style(
            'agency-commerce',
            AGENCY_COMMERCE_URL . 'assets/commerce.css',
            [],
            $version . '.' . (is_file($style) ? (string) filemtime($style) : '0')
        );
        wp_register_script(
            'agency-commerce',
            AGENCY_COMMERCE_URL . 'assets/commerce.js',
            [],
            $version . '.' . (is_file($script) ? (string) filemtime($script) : '0'),
            true
        );

        wp_enqueue_style('agency-commerce');
        wp_enqueue_script('agency-commerce');

        $urls = Settings::pageUrls();

        wp_localize_script('agency-commerce', 'agencyCommerce', [
            'restUrl' => esc_url_raw(rest_url('agency/v1/')),
            'nonce' => wp_create_nonce('wp_rest'),
            'cartUrl' => esc_url_raw($urls['cart']),
            'checkoutUrl' => esc_url_raw($urls['checkout']),
            'accountUrl' => esc_url_raw($urls['account']),
            'shopUrl' => esc_url_raw($urls['shop']),
            'miniCartMode' => Settings::string('mini_cart_mode', 'drawer'),
            'addToCartRedirect' => Settings::string('add_to_cart_redirect', 'none'),
            'addToCartRedirectUrl' => esc_url_raw(Settings::string('add_to_cart_redirect_url', '')),
            'enableWishlist' => Settings::bool('enable_wishlist', true),
            'strings' => [
                'added' => __('Added to cart.', 'agency-commerce'),
                'updated' => __('Cart updated.', 'agency-commerce'),
                'removed' => __('Removed from cart.', 'agency-commerce'),
                'wishlistAdded' => __('Saved to your wishlist.', 'agency-commerce'),
                'wishlistRemoved' => __('Removed from your wishlist.', 'agency-commerce'),
                'loginSuccess' => __('Signed in. Redirecting…', 'agency-commerce'),
                'registerSuccess' => __('Account created. Redirecting…', 'agency-commerce'),
                'error' => __('Something went wrong. Please try again.', 'agency-commerce'),
                'loading' => __('Working…', 'agency-commerce'),
            ],
        ]);
    }

    private function registerShortcodes(): void
    {
        $sections = [
            'agency_commerce_announcement' => static fn (array $atts): string => Templates::announcement($atts),
            'agency_commerce_footer' => static fn (array $atts): string => Templates::footer($atts),
            'agency_commerce_product' => static fn (array $atts): string => Templates::productDetail((int) ($atts['id'] ?? 0), $atts),
            'agency_commerce_product_grid' => static fn (array $atts): string => Templates::productGrid($atts, $atts),
            'agency_commerce_filters' => static fn (array $atts): string => Templates::filters($atts),
            'agency_commerce_toolbar' => static fn (array $atts): string => Templates::toolbar($atts),
            'agency_commerce_cart' => static fn (array $atts): string => Templates::cartDrawer($atts + ['variant' => 'page', 'open' => true]),
            'agency_commerce_order_summary' => static fn (array $atts): string => Templates::orderSummary($atts),
            'agency_commerce_checkout' => static fn (array $atts): string => Templates::checkoutForm($atts),
            'agency_commerce_account' => static fn (array $atts): string => Templates::accountNav($atts),
            'agency_commerce_auth' => static fn (array $atts): string => Templates::authForm($atts),
            'agency_commerce_wishlist' => static fn (array $atts): string => Templates::wishlist($atts),
            'agency_commerce_orders' => static fn (array $atts): string => Templates::orders($atts),
            'agency_commerce_reviews' => static fn (array $atts): string => Templates::reviews((int) ($atts['id'] ?? 0), $atts),
            'agency_commerce_category_nav' => static fn (array $atts): string => Templates::categoryNav($atts),
        ];

        foreach ($sections as $tag => $callback) {
            add_shortcode($tag, $callback);
        }
    }

    public function maybeRenderMissingWooNotice(): void
    {
        if (class_exists('\WooCommerce') || !current_user_can('activate_plugins')) {
            return;
        }

        echo '<div class="notice notice-warning"><p>';
        echo esc_html__('The Commerce Services block is enabled, but WooCommerce is not active. Cart, checkout, order and catalogue services stay dormant until WooCommerce is installed and activated.', 'agency-commerce');
        echo '</p></div>';
    }
}

Plugin::instance()->boot();
