<?php
/**
 * Permission and rate-limit boundaries for commerce REST routes.
 *
 * Nonces protect CSRF; they never replace authorisation. Routes that mutate
 * customer state require both a valid REST nonce and the appropriate account
 * or capability check.
 */

declare(strict_types=1);

namespace Agency\Modules\Commerce;

if (!defined('ABSPATH')) {
    exit;
}

final class Permission
{
    /**
     * Verify the standard WordPress REST nonce from the X-WP-Nonce header or a
     * _wpnonce request field. Works for signed-in customers and guest sessions.
     */
    public static function nonce(): bool
    {
        if (!function_exists('wp_verify_nonce')) {
            return false;
        }

        $nonce = '';

        if (isset($_SERVER['HTTP_X_WP_NONCE'])) {
            $nonce = sanitize_text_field(wp_unslash((string) $_SERVER['HTTP_X_WP_NONCE']));
        } elseif (isset($_REQUEST['_wpnonce'])) {
            $nonce = sanitize_text_field(wp_unslash((string) $_REQUEST['_wpnonce']));
        }

        return $nonce !== '' && (bool) wp_verify_nonce($nonce, 'wp_rest');
    }

    /**
     * Public catalogue reads are non-mutating and contain published data only.
     */
    public static function publicRead(): bool
    {
        return true;
    }

    public static function cart(): bool
    {
        return self::nonce() && self::rateLimit('cart_write', 120, 60);
    }

    public static function cartRead(): bool
    {
        return self::nonce() && self::rateLimit('cart_read', 240, 60);
    }

    public static function wishlist(): bool
    {
        return Settings::bool('enable_wishlist', true)
            && self::nonce()
            && self::rateLimit('wishlist_write', 120, 60);
    }

    public static function wishlistRead(): bool
    {
        return Settings::bool('enable_wishlist', true)
            && self::nonce()
            && self::rateLimit('wishlist_read', 240, 60);
    }

    /**
     * Authentication routes verify the REST nonce here. The Auth service owns
     * the attempt limiter so direct helper calls are limited too, without
     * double-counting through both layers.
     */
    public static function auth(): bool
    {
        return self::nonce();
    }

    public static function account(): bool
    {
        return function_exists('is_user_logged_in') && is_user_logged_in();
    }

    public static function accountRead(): bool
    {
        return self::nonce() && self::account() && self::rateLimit('account_read', 240, 60);
    }

    public static function accountWrite(): bool
    {
        return self::nonce() && self::account() && self::rateLimit('account_write', 60, 60);
    }

    public static function checkout(): bool
    {
        return self::nonce()
            && (Settings::bool('checkout_guest', true) || self::account())
            && self::rateLimit('checkout', 120, 60);
    }

    public static function manage(): bool
    {
        return function_exists('current_user_can') && current_user_can('manage_woocommerce');
    }

    /**
     * A customer may read an order only when it belongs to them. Store managers
     * may read any order.
     */
    public static function order(int $orderId, int $customerId = 0): bool
    {
        if (self::manage()) {
            return true;
        }

        if ($orderId <= 0 || !function_exists('wc_get_order')) {
            return false;
        }

        $order = wc_get_order($orderId);
        if (!is_object($order) || !method_exists($order, 'get_customer_id')) {
            return false;
        }

        $owner = (int) $order->get_customer_id();
        $current = $customerId > 0 ? $customerId : (int) get_current_user_id();

        return $owner > 0 && $owner === $current;
    }

    public static function rateLimit(string $bucket, int $limit, int $windowSeconds): bool
    {
        if (!function_exists('agency_rate_limit')) {
            return true;
        }

        return agency_rate_limit('commerce_' . $bucket, max(1, $limit), max(1, $windowSeconds));
    }

    public static function error(string $code, string $message, int $status = 400): \WP_Error
    {
        return new \WP_Error($code, $message, ['status' => $status]);
    }
}
