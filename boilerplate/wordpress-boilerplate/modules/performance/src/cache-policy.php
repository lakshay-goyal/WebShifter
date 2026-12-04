<?php
/**
 * Page cache decision, kept free of WordPress calls so it can be tested alone.
 *
 * Mirrors the Shopify storefront policy (apps/storefront/app/lib/cache-policy.ts):
 * anything that can carry a person's data is `no-store`. That covers logged-in
 * visitors, cart/checkout/account pages, requests carrying the WooCommerce cart
 * or session cookies, cart-changing query arguments, an Authorization header
 * and responses that set a cookie. Public HTML is sent with `Vary: Cookie`, so
 * a browser or Vary-aware cache never reuses the anonymous page once the
 * shopper has a cart cookie. Product search gets Hydrogen's short strategy.
 */

declare(strict_types=1);

namespace Agency\Modules\Performance;

final class CachePolicy
{
    public const NO_STORE = 'no-store, no-cache, must-revalidate, max-age=0';

    /** Anonymous catalogue and content pages. */
    public const PAGE = 'public, max-age=600, s-maxage=600, stale-while-revalidate=60';

    /** Hydrogen `Cache.short()`: fresh for a second, then stale while revalidating. */
    public const SHORT = 'public, max-age=1, stale-while-revalidate=9';

    /** Cookie names (or prefixes ending in `*`) that personalise the page. */
    public const PERSONAL_COOKIES = [
        'woocommerce_items_in_cart',
        'woocommerce_cart_hash',
        'wp_woocommerce_session_*',
        'wordpress_logged_in_*',
        'wp-postpass_*',
        'comment_author_*',
    ];

    /** Query arguments that change the cart or call WooCommerce AJAX. */
    public const PRIVATE_QUERY_ARGS = [
        'add-to-cart',
        'wc-ajax',
        'remove_item',
        'undo_item',
        'removed_item',
        'order_again',
        'apply_coupon',
        'remove_coupon',
    ];

    /**
     * Decide the Cache-Control value for a front-end request.
     *
     * Context keys (all optional):
     * - method (string), cookies (array name => value), query (array name => value),
     *   authorization (bool), response_headers (list of "Name: value" strings, as headers_list()),
     * - logged_in, private_page, password_required, uncacheable, search, product_search,
     *   html_document (bools filled from WordPress conditionals).
     *
     * @param array<string, mixed> $context
     * @return string|null Header value, or null when the request is not a GET page (leave headers alone).
     */
    public static function decide(array $context): ?string
    {
        $method = strtoupper((string) ($context['method'] ?? 'GET'));
        if ($method !== 'GET' && $method !== 'HEAD') {
            return null;
        }

        if (
            !empty($context['logged_in'])
            || !empty($context['private_page'])
            || !empty($context['password_required'])
            || !empty($context['authorization'])
            || self::hasPersonalCookie((array) ($context['cookies'] ?? []))
            || self::hasPrivateQueryArg((array) ($context['query'] ?? []))
            || self::setsCookie((array) ($context['response_headers'] ?? []))
            || !empty($context['uncacheable'])
        ) {
            return self::NO_STORE;
        }

        if (!empty($context['search'])) {
            return !empty($context['product_search']) ? self::SHORT : self::NO_STORE;
        }

        return !empty($context['html_document']) ? self::PAGE : self::NO_STORE;
    }

    public static function isPublic(?string $value): bool
    {
        return is_string($value) && preg_match('/^public\b/', $value) === 1;
    }

    /** @param array<string, mixed> $cookies */
    public static function hasPersonalCookie(array $cookies): bool
    {
        foreach (array_keys($cookies) as $name) {
            $name = (string) $name;
            foreach (self::PERSONAL_COOKIES as $pattern) {
                if (str_ends_with($pattern, '*')) {
                    if (str_starts_with($name, substr($pattern, 0, -1))) {
                        return true;
                    }
                } elseif ($name === $pattern) {
                    return true;
                }
            }
        }

        return false;
    }

    /** @param array<string, mixed> $query */
    public static function hasPrivateQueryArg(array $query): bool
    {
        foreach (self::PRIVATE_QUERY_ARGS as $arg) {
            if (array_key_exists($arg, $query)) {
                return true;
            }
        }

        return false;
    }

    /** @param list<string> $headers Lines from headers_list(). */
    public static function setsCookie(array $headers): bool
    {
        foreach ($headers as $line) {
            if (stripos((string) $line, 'set-cookie:') === 0) {
                return true;
            }
        }

        return false;
    }

    /**
     * The Vary value to send with public HTML, or null when Cookie is already covered.
     *
     * @param list<string> $headers Lines from headers_list().
     */
    public static function varyHeader(array $headers): ?string
    {
        $existing = [];
        foreach ($headers as $line) {
            if (stripos((string) $line, 'vary:') === 0) {
                foreach (explode(',', substr((string) $line, 5)) as $part) {
                    $part = trim($part);
                    if ($part !== '') {
                        $existing[] = $part;
                    }
                }
            }
        }

        foreach ($existing as $part) {
            if (strcasecmp($part, 'cookie') === 0 || $part === '*') {
                return null;
            }
        }

        $existing[] = 'Cookie';

        return implode(', ', array_values(array_unique($existing)));
    }
}
