<?php
/**
 * First-party "recently viewed" product history.
 *
 * Like the Shopify storefront (apps/storefront/app/lib/recently-viewed.ts), the history lives in the
 * shopper's browser (localStorage, written by the theme's assets/recently-viewed.js), never in a cookie.
 * A per-visitor cookie would make every product page uncacheable (modules/performance sends no-store
 * whenever a response sets a cookie). The server only turns a list of ids into visible products.
 */
declare(strict_types=1);
namespace Agency\Modules\Commerce;
if (!defined('ABSPATH')) { exit; }

final class RecentlyViewed
{
    public const LIMIT = 15;

    public static function enabled(): bool
    {
        return Settings::bool('recently_viewed_enabled', true);
    }

    /**
     * Visible product ids from a client-supplied list ("12,7,3" or an array), newest first,
     * de-duplicated, capped at LIMIT, without $exclude.
     *
     * @param string|array<int|string> $list
     * @return int[]
     */
    public static function fromList($list, int $exclude = 0): array
    {
        if (!self::enabled()) { return []; }
        $raw = is_array($list) ? $list : explode(',', (string) $list);
        $ids = [];
        foreach (array_slice($raw, 0, self::LIMIT * 2) as $value) {
            $id = is_int($value) ? $value : (ctype_digit(trim((string) $value)) ? (int) trim((string) $value) : 0);
            if ($id > 0 && $id !== $exclude && !in_array($id, $ids, true)) { $ids[] = $id; }
        }
        $visible = [];
        foreach ($ids as $id) {
            $product = function_exists('wc_get_product') ? wc_get_product($id) : null;
            if ($product && $product->is_visible() && get_post_status($id) === 'publish' && !post_password_required($id)) { $visible[] = $id; }
            if (count($visible) >= self::LIMIT) { break; }
        }
        return $visible;
    }

    /** @deprecated History is client-side now; kept so older templates calling it get an empty list. */
    public static function ids(int $exclude = 0): array
    {
        return [];
    }

    /** @deprecated No longer hooked. Setting a cookie here would make product pages uncacheable. */
    public static function track(): void
    {
    }
}
