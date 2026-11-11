<?php
/**
 * WooCommerce Storefront block.
 *
 * Owns store-level policy that is safe to express as filters: HPOS declaration,
 * cart fragments, checkout fields, currency/country defaults, COD and a
 * free-shipping threshold. It never writes options or order data at load time.
 */

declare(strict_types=1);

namespace Agency\Modules\WooCommerce;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private static ?self $instance = null;

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public function boot(): void
    {
        if (!(bool) agency_config('woocommerce', 'enabled', true)) {
            return;
        }

        add_action('before_woocommerce_init', [$this, 'declareHposCompatibility']);
        add_action('wp_enqueue_scripts', [$this, 'maybeDisableCartFragments'], 99);
        add_action('admin_notices', [$this, 'maybeRenderMissingWooNotice']);
        add_action('admin_menu', [$this, 'maybeRemoveAnalyticsMenu'], 99);

        add_filter('woocommerce_checkout_fields', [$this, 'filterCheckoutFields']);
        // These options also drive native Checkout Blocks and Store API schemas.
        add_filter('pre_option_woocommerce_checkout_company_field', [$this, 'companyFieldMode']);
        add_filter('pre_option_woocommerce_checkout_phone_field', [$this, 'phoneFieldMode']);
        add_filter('woocommerce_currency', [$this, 'filterCurrency']);
        add_filter('woocommerce_package_rates', [$this, 'applyFreeShippingThreshold'], 100, 2);
        add_filter('option_woocommerce_cod_settings', [$this, 'filterCodSettings']);
        add_filter('woocommerce_admin_features', [$this, 'filterAnalyticsFeatures']);

        add_filter('default_checkout_billing_country', [$this, 'filterDefaultBillingCountry']);
        add_filter('default_checkout_shipping_country', [$this, 'filterDefaultShippingCountry']);
        add_filter('default_checkout_billing_state', [$this, 'filterDefaultBillingState']);
        add_filter('default_checkout_shipping_state', [$this, 'filterDefaultShippingState']);
    }

    private function isWooActive(): bool
    {
        return class_exists('\WooCommerce') || defined('WC_VERSION');
    }

    /**
     * HPOS compatibility is a declaration, not a data migration. The third
     * argument true means "this plugin is compatible"; WooCommerce stores the
     * declaration and suppresses the incompatibility warning.
     */
    public function declareHposCompatibility(): void
    {
        if (!(bool) agency_config('woocommerce', 'declare_hpos_compatibility', true)) {
            return;
        }

        if (class_exists('\Automattic\WooCommerce\Utilities\FeaturesUtil')) {
            \Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility(
                'custom_order_tables',
                __FILE__,
                true
            );
        }
    }

    public function maybeDisableCartFragments(): void
    {
        if (!(bool) agency_config('woocommerce', 'disable_cart_fragments', true)) {
            return;
        }

        if (is_admin() || !function_exists('is_cart') || !function_exists('is_checkout')) {
            return;
        }

        // Cart and checkout still need fragments for quantity updates.
        if (is_cart() || is_checkout()) {
            return;
        }

        wp_dequeue_script('wc-cart-fragments');
    }

    /**
     * @param array<string, mixed> $fields
     * @return array<string, mixed>
     */
    public function filterCheckoutFields(array $fields): array
    {
        $company = $this->fieldMode((string) agency_config('woocommerce', 'checkout_company_field', 'optional'));
        $phone = $this->phoneFieldMode();

        $targets = [
            'billing' => ['billing_company' => $company, 'billing_phone' => $phone],
            'shipping' => ['shipping_company' => $company],
        ];

        foreach ($targets as $group => $mapping) {
            foreach ($mapping as $key => $mode) {
                if (!isset($fields[$group][$key]) || !is_array($fields[$group][$key])) {
                    continue;
                }

                if ($mode === 'hidden') {
                    unset($fields[$group][$key]);
                    continue;
                }

                $fields[$group][$key]['required'] = $mode === 'required';
            }
        }

        return $fields;
    }

    private function fieldMode(string $mode): string
    {
        return in_array($mode, ['hidden', 'optional', 'required'], true) ? $mode : 'optional';
    }

    public function companyFieldMode(mixed $previous = false): string
    {
        return $this->fieldMode((string) agency_config('woocommerce', 'checkout_company_field', 'optional'));
    }

    public function phoneFieldMode(mixed $previous = false): string
    {
        if (class_exists('Agency\\Modules\\Commerce\\Settings') && \Agency\Modules\Commerce\Settings::enabled() && \Agency\Modules\Commerce\Settings::bool('checkout_phone_required', false)) {
            return 'required';
        }
        return $this->fieldMode((string) agency_config('woocommerce', 'checkout_phone_field', 'optional'));
    }

    public function filterCurrency(?string $currency): string
    {
        $currency ??= '';
        $configured = strtoupper(trim((string) agency_config('woocommerce', 'currency', '')));
        if ($configured === '' || !preg_match('/^[A-Z]{3}$/', $configured)) {
            return $currency;
        }

        return $configured;
    }

    public function filterDefaultBillingCountry(?string $country): string
    {
        return $this->countryPart($country ?? '', 0);
    }

    public function filterDefaultShippingCountry(?string $country): string
    {
        return $this->countryPart($country ?? '', 0);
    }

    public function filterDefaultBillingState(?string $state): string
    {
        return $this->countryPart($state ?? '', 1);
    }

    public function filterDefaultShippingState(?string $state): string
    {
        return $this->countryPart($state ?? '', 1);
    }

    /**
     * Accepts "GB" or "GB:ENG". The first segment overrides the country, the
     * optional second segment overrides the state. Invalid input is ignored.
     */
    private function countryPart(string $fallback, int $segment): string
    {
        $configured = trim((string) agency_config('woocommerce', 'country', ''));
        if ($configured === '') {
            return $fallback;
        }

        $parts = explode(':', $configured, 2);
        if ($segment === 0) {
            $country = strtoupper(trim($parts[0]));
            return preg_match('/^[A-Z]{2}$/', $country) ? $country : $fallback;
        }

        if (!isset($parts[1])) {
            return $fallback;
        }

        $state = strtoupper(trim($parts[1]));
        return preg_match('/^[A-Z0-9-]{1,10}$/', $state) ? $state : $fallback;
    }

    /**
     * Sets shipping cost to zero when the displayed cart subtotal reaches the
     * configured threshold. This intentionally modifies shipping totals, never
     * product prices, coupons or taxes. Document it to the client.
     *
     * @param array<string, mixed> $rates
     * @param array<string, mixed> $package
     * @return array<string, mixed>
     */
    public function applyFreeShippingThreshold(array $rates, array $package): array
    {
        $threshold = (float) agency_config('woocommerce', 'free_shipping_threshold', 0);
        if ($threshold <= 0 || !function_exists('WC')) {
            return $rates;
        }

        $cart = WC()->cart;
        if (!is_object($cart)) {
            return $rates;
        }

        $subtotal = method_exists($cart, 'get_displayed_subtotal')
            ? (float) $cart->get_displayed_subtotal()
            : (float) $cart->get_subtotal();

        /**
         * Allow a client-specific threshold, for example a role-based value.
         *
         * @param float                $threshold
         * @param array<string, mixed> $package
         */
        $threshold = (float) apply_filters('agency_woocommerce_free_shipping_threshold', $threshold, $package);
        if ($threshold <= 0 || $subtotal < $threshold) {
            return $rates;
        }

        foreach ($rates as $rate) {
            if (!is_object($rate) || !method_exists($rate, 'set_cost')) {
                continue;
            }
            $rate->set_cost(0);
            if (method_exists($rate, 'set_taxes')) {
                $rate->set_taxes([]);
            }
        }

        do_action('agency_woocommerce_free_shipping_applied', $rates, $subtotal, $threshold);

        return $rates;
    }

    /**
     * WooCommerce stores COD settings in the woocommerce_cod_settings option.
     * Filtering the option keeps this block read-only: it enables the gateway
     * and title without writing to the database during a request.
     *
     * @param mixed $settings
     * @return mixed
     */
    public function filterCodSettings($settings)
    {
        if (!(bool) agency_config('woocommerce', 'enable_cod', false)) {
            return $settings;
        }

        if (!is_array($settings)) {
            $settings = [];
        }

        $settings['enabled'] = 'yes';

        $title = trim((string) agency_config('woocommerce', 'cod_title', ''));
        if ($title !== '') {
            $settings['title'] = $title;
        }

        return $settings;
    }

    /**
     * @param array<int, string> $features
     * @return array<int, string>
     */
    public function filterAnalyticsFeatures(array $features): array
    {
        if (!(bool) agency_config('woocommerce', 'disable_woocommerce_analytics', false)) {
            return $features;
        }

        return array_values(array_filter(
            $features,
            static fn ($feature): bool => $feature !== 'analytics'
        ));
    }

    public function maybeRemoveAnalyticsMenu(): void
    {
        if (!(bool) agency_config('woocommerce', 'disable_woocommerce_analytics', false)) {
            return;
        }

        if (!function_exists('remove_submenu_page')) {
            return;
        }

        remove_submenu_page('woocommerce', 'wc-admin&path=/analytics/overview');
        remove_submenu_page('woocommerce', 'wc-admin&path=/analytics');
    }

    public function maybeRenderMissingWooNotice(): void
    {
        if ($this->isWooActive() || !current_user_can('activate_plugins')) {
            return;
        }

        $installUrl = admin_url('plugin-install.php?s=woocommerce&tab=search&type=term');

        echo '<div class="notice notice-warning"><p>';
        echo esc_html__('The WooCommerce block is enabled, but WooCommerce is not active. Store settings are dormant until the plugin is installed and activated.', 'agency-woocommerce');
        echo ' ';
        printf(
            '<a href="%s">%s</a>',
            esc_url($installUrl),
            esc_html__('Install WooCommerce', 'agency-woocommerce')
        );
        echo '</p></div>';
    }
}

Plugin::instance()->boot();
