<?php
/**
 * Wishlist persistence.
 *
 * Logged-in customers persist in user meta by default. A session mode uses the
 * WooCommerce session when present and otherwise a signed guest cookie mapped
 * to a transient. The service stores product ids only; product data stays in
 * the catalogue repository.
 */

declare(strict_types=1);

namespace Agency\Modules\Commerce;

if (!defined('ABSPATH')) {
    exit;
}

final class Wishlist
{
    private const META_KEY = '_agency_wishlist';

    private const COOKIE = 'agency_wishlist_token';

    /** @var array<int, int>|null */
    private static ?array $cache = null;

    public static function enabled(): bool
    {
        return Settings::bool('enable_wishlist', true);
    }

    /**
     * @return array<int, int>
     */
    public static function ids(): array
    {
        if (!self::enabled()) {
            return [];
        }

        if (self::$cache !== null) {
            return self::$cache;
        }

        $storage = Settings::string('wishlist_storage', 'user_meta');
        $ids = $storage === 'session' ? self::readSession() : self::readPersistent();
        $max = Settings::int('wishlist_max_items', 50);
        if ($max > 0) {
            $ids = array_slice($ids, 0, $max);
        }

        self::$cache = array_values(array_unique(array_filter(array_map('absint', $ids))));

        return self::$cache;
    }

    public static function has(int $productId): bool
    {
        return in_array($productId, self::ids(), true);
    }

    public static function count(): int
    {
        return count(self::ids());
    }

    /**
     * @return array<string, mixed>|\WP_Error
     */
    public static function add(int $productId): array|\WP_Error
    {
        if (!self::enabled()) {
            return Permission::error('agency_wishlist_disabled', __('The wishlist is not available.', 'agency-commerce'), 403);
        }

        $productId = absint($productId);
        if (!self::isPublishedProduct($productId)) {
            return Permission::error('agency_wishlist_product_missing', __('That product could not be found.', 'agency-commerce'), 404);
        }

        $ids = self::ids();
        if (in_array($productId, $ids, true)) {
            return self::summary($ids);
        }

        $max = Settings::int('wishlist_max_items', 50);
        if ($max <= 0) {
            return Permission::error('agency_wishlist_full', __('Saving products is disabled on this store.', 'agency-commerce'), 403);
        }

        if (count($ids) >= $max) {
            return Permission::error(
                'agency_wishlist_full',
                sprintf(
                    /* translators: %d: maximum number of saved products. */
                    __('You can save up to %d products.', 'agency-commerce'),
                    $max
                ),
                409
            );
        }

        $ids[] = $productId;
        self::save($ids);
        do_action('agency_commerce_wishlist_added', $productId);

        return self::summary($ids);
    }

    /**
     * @return array<string, mixed>|\WP_Error
     */
    public static function remove(int $productId): array|\WP_Error
    {
        $productId = absint($productId);
        $ids = array_values(array_filter(self::ids(), static fn (int $id): bool => $id !== $productId));
        self::save($ids);
        do_action('agency_commerce_wishlist_removed', $productId);

        return self::summary($ids);
    }

    /**
     * @return array<string, mixed>|\WP_Error
     */
    public static function toggle(int $productId): array|\WP_Error
    {
        return self::has(absint($productId)) ? self::remove($productId) : self::add($productId);
    }

    /**
     * @return array<string, mixed>
     */
    public static function clear(): array
    {
        self::save([]);
        do_action('agency_commerce_wishlist_cleared');

        return self::summary([]);
    }

    /**
     * @return array<string, mixed>
     */
    public static function summary(?array $ids = null): array
    {
        $ids ??= self::ids();
        $items = [];
        foreach ($ids as $id) {
            $product = ProductRepository::find($id);
            if ($product !== null) {
                $items[] = $product;
            }
        }

        return [
            'enabled' => self::enabled(),
            'ids' => array_values($ids),
            'count' => count($ids),
            'max' => Settings::int('wishlist_max_items', 50),
            'items' => $items,
            'url' => Settings::pageUrls()['account'],
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function items(): array
    {
        return (array) (self::summary()['items'] ?? []);
    }

    /**
     * @param array<int, int> $ids
     */
    public static function save(array $ids): void
    {
        $ids = array_values(array_unique(array_filter(array_map('absint', $ids))));
        self::$cache = $ids;
        $storage = Settings::string('wishlist_storage', 'user_meta');

        if ($storage === 'session' && self::writeSession($ids)) {
            return;
        }

        self::writePersistent($ids);
    }

    /**
     * @return array<int, int>
     */
    private static function readPersistent(): array
    {
        $userId = function_exists('get_current_user_id') ? (int) get_current_user_id() : 0;
        if ($userId > 0) {
            $value = get_user_meta($userId, self::META_KEY, true);

            return is_array($value) ? $value : [];
        }

        $token = self::token(false);
        if ($token === '') {
            return [];
        }

        $value = get_transient('agency_wishlist_' . $token);

        return is_array($value) ? $value : [];
    }

    /**
     * @param array<int, int> $ids
     */
    private static function writePersistent(array $ids): void
    {
        $userId = function_exists('get_current_user_id') ? (int) get_current_user_id() : 0;
        if ($userId > 0) {
            update_user_meta($userId, self::META_KEY, $ids);
            return;
        }

        $token = self::token(true);
        if ($token === '') {
            return;
        }

        $ttl = max(1, Settings::int('wishlist_ttl_days', 30)) * DAY_IN_SECONDS;
        set_transient('agency_wishlist_' . $token, $ids, $ttl);
    }

    /**
     * @return array<int, int>
     */
    private static function readSession(): array
    {
        if (function_exists('WC') && is_object(WC()) && isset(WC()->session) && is_object(WC()->session)) {
            $value = WC()->session->get('agency_wishlist', []);

            return is_array($value) ? $value : [];
        }

        return self::readPersistent();
    }

    /**
     * @param array<int, int> $ids
     */
    private static function writeSession(array $ids): bool
    {
        if (!function_exists('WC') || !is_object(WC()) || !isset(WC()->session) || !is_object(WC()->session)) {
            return false;
        }

        WC()->session->set('agency_wishlist', $ids);

        return true;
    }

    private static function token(bool $create): string
    {
        $existing = isset($_COOKIE[self::COOKIE]) ? (string) $_COOKIE[self::COOKIE] : '';
        if (preg_match('/^[a-f0-9]{32}$/', $existing) === 1) {
            return $existing;
        }

        if (!$create) {
            return '';
        }

        $token = bin2hex(random_bytes(16));
        $ttl = max(1, Settings::int('wishlist_ttl_days', 30)) * DAY_IN_SECONDS;

        if (!headers_sent()) {
            setcookie(self::COOKIE, $token, [
                'expires' => time() + $ttl,
                'path' => defined('COOKIEPATH') && COOKIEPATH !== '' ? COOKIEPATH : '/',
                'domain' => defined('COOKIE_DOMAIN') && is_string(COOKIE_DOMAIN) && COOKIE_DOMAIN !== '' ? COOKIE_DOMAIN : '',
                'secure' => function_exists('is_ssl') && is_ssl(),
                'httponly' => true,
                'samesite' => 'Lax',
            ]);
        }

        $_COOKIE[self::COOKIE] = $token;

        return $token;
    }

    private static function isPublishedProduct(int $productId): bool
    {
        if ($productId <= 0) {
            return false;
        }

        $post = get_post($productId);
        if (!$post instanceof \WP_Post || $post->post_type !== 'product' || $post->post_status !== 'publish') {
            return false;
        }

        return true;
    }
}
