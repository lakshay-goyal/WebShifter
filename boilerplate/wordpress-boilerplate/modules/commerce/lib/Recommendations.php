<?php
/** Related products, curated upsells and cart cross-sells through Woo CRUD. */
declare(strict_types=1);
namespace Agency\Modules\Commerce;
if (!defined('ABSPATH')) { exit; }

final class Recommendations
{
    public static function products(int $id, int $limit = 4, string $strategy = 'related'): array
    {
        if (!function_exists('wc_get_product') || ProductRepository::find($id) === null) { return []; }
        $product = wc_get_product($id);
        $ids = match ($strategy) {
            'upsell' => $product->get_upsell_ids(),
            'cross-sell' => $product->get_cross_sell_ids(),
            default => wc_get_related_products($id, max(1, min(24, $limit))),
        };
        $ids = array_values(array_diff(array_unique(array_map('absint', $ids)), [$id, 0]));
        return $ids ? ProductRepository::query(['include' => $ids, 'per_page' => max(1, min(24, $limit)), 'orderby' => 'include'])['items'] : [];
    }

    public static function forCart(int $limit = 4): array
    {
        if (!function_exists('WC') || !WC()->cart) { return []; }
        $cart = WC()->cart;
        $exclude = array_values(array_unique(array_map(static fn (array $line): int => (int) $line['product_id'], $cart->get_cart())));
        $ids = array_values(array_diff($cart->get_cross_sells(), $exclude));
        return $ids ? ProductRepository::query(['include' => $ids, 'exclude' => $exclude, 'per_page' => max(1, min(24, $limit)), 'orderby' => 'include'])['items'] : [];
    }
}
