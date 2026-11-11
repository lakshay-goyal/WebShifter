<?php
/** Session-only, first-party product history, independent of legacy widgets. */
declare(strict_types=1);
namespace Agency\Modules\Commerce;
if (!defined('ABSPATH')) { exit; }

final class RecentlyViewed
{
    public static function ids(int $exclude = 0): array
    {
        if (!Settings::bool('recently_viewed_enabled', true)) { return []; }
        $cookie = $_COOKIE['woocommerce_recently_viewed'] ?? '';
        if (!is_string($cookie)) { return []; }
        $ids = array_slice(array_unique(array_filter(array_map('absint', explode('|', wp_unslash($cookie))))), -15);
        return array_values(array_diff(array_reverse($ids), [$exclude]));
    }

    public static function track(): void
    {
        if (!Settings::bool('recently_viewed_enabled', true) || !is_singular('product') || !function_exists('wc_setcookie')) { return; }
        $id = get_queried_object_id();
        $product = wc_get_product($id);
        if (!$product || !$product->is_visible()) { return; }
        $ids = array_reverse(self::ids($id));
        $ids[] = $id;
        wc_setcookie('woocommerce_recently_viewed', implode('|', array_slice($ids, -15)));
    }
}
