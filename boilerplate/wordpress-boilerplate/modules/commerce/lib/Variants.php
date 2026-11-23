<?php
/** Native variation selection and bounded public variation DTOs. */
declare(strict_types=1);
namespace Agency\Modules\Commerce;
if (!defined('ABSPATH')) { exit; }

final class Variants
{
    /** Native forms/AJAX remain authoritative for catalogues exceeding this DTO limit. */
    public static function forProduct(object $product, int $limit = 100): array
    {
        if (!($product instanceof \WC_Product_Variable)) { return []; }
        $items = [];
        foreach (array_slice($product->get_children(), 0, max(1, min(100, $limit))) as $id) {
            $variation = wc_get_product($id);
            if (!($variation instanceof \WC_Product_Variation) || !$variation->variation_is_visible()) { continue; }
            $items[] = ['id' => $variation->get_id(), 'price' => (float) $variation->get_price(),
                'regular_price' => (float) $variation->get_regular_price(), 'sale_price' => (float) $variation->get_sale_price(),
                'in_stock' => $variation->is_in_stock(), 'purchasable' => $variation->is_purchasable(),
                'stock_quantity' => $variation->get_stock_quantity(), 'attributes' => $variation->get_variation_attributes()];
        }
        return $items;
    }

    public static function match(int $productId, array $selection): ?array
    {
        if (!function_exists('wc_get_product') || ProductRepository::find($productId) === null) { return null; }
        $product = wc_get_product($productId);
        if (!($product instanceof \WC_Product_Variable)) { return null; }
        $attributes = [];
        foreach ($product->get_variation_attributes() as $name => $values) {
            $key = 'attribute_' . sanitize_title($name);
            $value = $selection[$key] ?? $selection[$name] ?? '';
            if (!is_scalar($value) || trim((string) $value) === '') { return null; }
            $value = (string) wc_clean((string) $value);
            if (!in_array($value, array_map('strval', $values), true)) { return null; }
            $attributes[$key] = $value;
        }
        $id = \WC_Data_Store::load('product')->find_matching_product_variation($product, $attributes);
        $variation = $id ? wc_get_product($id) : null;
        if (!($variation instanceof \WC_Product_Variation) || !$variation->variation_is_visible()) { return null; }
        return ['id' => $id, 'attributes' => $attributes, 'in_stock' => $variation->is_in_stock(), 'purchasable' => $variation->is_purchasable()];
    }
}
