<?php
/**
 * Typed access to the generated commerce configuration.
 *
 * Every consumer goes through this class so an environment variable, a client
 * config or the agency_commerce_setting filter can override behaviour without
 * touching PHP. No store value is hard-coded here.
 */

declare(strict_types=1);

namespace Agency\Modules\Commerce;

if (!defined('ABSPATH')) {
    exit;
}

final class Settings
{
    public static function enabled(): bool
    {
        return self::bool('enabled', true);
    }

    public static function get(string $key, mixed $default = null): mixed
    {
        $value = function_exists('agency_setting')
            ? agency_setting('commerce', $key, $default)
            : $default;

        /**
         * Filter one resolved commerce setting.
         *
         * @param mixed  $value
         * @param string $key
         * @param mixed  $default
         */
        return apply_filters('agency_commerce_setting', $value, $key, $default);
    }

    public static function bool(string $key, bool $default = false): bool
    {
        $value = self::get($key, $default);

        if (is_bool($value)) {
            return $value;
        }

        if (is_string($value)) {
            return in_array(strtolower($value), ['1', 'true', 'yes', 'on'], true);
        }

        return (bool) $value;
    }

    public static function int(string $key, int $default = 0): int
    {
        $value = self::get($key, $default);

        return is_numeric($value) ? (int) $value : $default;
    }

    public static function float(string $key, float $default = 0.0): float
    {
        $value = self::get($key, $default);

        return is_numeric($value) ? (float) $value : $default;
    }

    public static function string(string $key, string $default = ''): string
    {
        $value = self::get($key, $default);

        return is_scalar($value) ? trim((string) $value) : $default;
    }

    /**
     * @return array<int|string, mixed>
     */
    public static function array(string $key, array $default = []): array
    {
        $value = self::get($key, $default);

        return is_array($value) ? $value : $default;
    }

    /**
     * Resolve the canonical storefront URLs once per request.
     *
     * @return array{cart:string,checkout:string,account:string,shop:string,terms:string,home:string}
     */
    public static function pageUrls(): array
    {
        static $urls = null;
        if (is_array($urls)) {
            return $urls;
        }

        $urls = [
            'cart' => self::pageUrl('cart', 'cart'),
            'checkout' => self::pageUrl('checkout', 'checkout'),
            'account' => self::pageUrl('account', 'my-account'),
            'shop' => self::pageUrl('shop', 'shop'),
            'terms' => self::termsUrl(),
            'home' => function_exists('home_url') ? home_url('/') : '/',
        ];

        /**
         * Filter the resolved storefront URLs used by links and templates.
         *
         * @param array<string, string> $urls
         */
        $urls = (array) apply_filters('agency_commerce_page_urls', $urls);

        return $urls;
    }

    public static function pageUrl(string $key, string $fallbackSlug = ''): string
    {
        $settingKeys = [
            'cart' => 'cart_page',
            'checkout' => 'checkout_page',
            'account' => 'account_page',
            'shop' => 'shop_page',
        ];

        $slug = self::string($settingKeys[$key] ?? '', $fallbackSlug);

        $wooFunctions = [
            'cart' => 'wc_get_cart_url',
            'checkout' => 'wc_get_checkout_url',
            'account' => 'wc_get_page_permalink',
            'shop' => 'wc_get_page_permalink',
        ];

        if ($slug === '' && isset($wooFunctions[$key]) && function_exists($wooFunctions[$key])) {
            $url = $key === 'account' || $key === 'shop'
                ? $wooFunctions[$key]($key === 'account' ? 'myaccount' : 'shop')
                : $wooFunctions[$key]();

            return is_string($url) ? $url : '';
        }

        if ($slug !== '' && function_exists('get_page_by_path')) {
            $page = get_page_by_path($slug);
            if ($page instanceof \WP_Post) {
                $url = get_permalink($page);
                if (is_string($url) && $url !== '') {
                    return $url;
                }
            }
        }

        if (isset($wooFunctions[$key]) && function_exists($wooFunctions[$key])) {
            $url = $key === 'account' || $key === 'shop'
                ? $wooFunctions[$key]($key === 'account' ? 'myaccount' : 'shop')
                : $wooFunctions[$key]();

            return is_string($url) ? $url : '';
        }

        return function_exists('home_url') ? home_url('/' . ltrim($slug, '/') . '/') : '/' . ltrim($slug, '/') . '/';
    }

    public static function termsUrl(): string
    {
        $slug = self::string('checkout_terms_page', '');
        if ($slug !== '' && function_exists('get_page_by_path')) {
            $page = get_page_by_path($slug);
            if ($page instanceof \WP_Post) {
                $url = get_permalink($page);
                if (is_string($url) && $url !== '') {
                    return $url;
                }
            }
        }

        $pageId = function_exists('get_option') ? (int) get_option('woocommerce_terms_page_id', 0) : 0;
        if ($pageId > 0) {
            $url = get_permalink($pageId);

            return is_string($url) ? $url : '';
        }

        return '';
    }

    public static function authLoginRedirect(): string
    {
        $configured = self::string('auth_login_redirect', '');

        return $configured !== '' ? $configured : self::pageUrls()['account'];
    }

    public static function authLogoutRedirect(): string
    {
        $configured = self::string('auth_logout_redirect', '');

        return $configured !== '' ? $configured : self::pageUrls()['home'];
    }

    public static function addToCartRedirect(): string
    {
        return match (self::string('add_to_cart_redirect', 'none')) {
            'cart' => self::pageUrls()['cart'],
            'checkout' => self::pageUrls()['checkout'],
            'url' => self::string('add_to_cart_redirect_url', ''),
            default => '',
        };
    }

    public static function brandName(): string
    {
        $brand = function_exists('agency_config') ? (string) agency_config('core', 'brand_name', '') : '';
        if ($brand !== '') {
            return $brand;
        }

        return function_exists('get_bloginfo') ? (string) get_bloginfo('name') : '';
    }

    public static function currency(): string
    {
        $currency = strtoupper(self::string('store_currency', ''));
        if ($currency !== '' && preg_match('/^[A-Z]{3}$/', $currency) === 1) {
            return $currency;
        }

        return function_exists('get_woocommerce_currency')
            ? (string) get_woocommerce_currency()
            : 'USD';
    }

    /**
     * Replace the {threshold} placeholder with a formatted amount.
     */
    public static function interpolate(string $template, array $values = []): string
    {
        $replacements = [];
        foreach ($values as $key => $value) {
            $replacements['{' . $key . '}'] = is_scalar($value) ? (string) $value : '';
        }

        return strtr($template, $replacements);
    }
}
