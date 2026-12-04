<?php
/**
 * GA4 ecommerce event payloads.
 *
 * Pure builders: they turn WooCommerce products and cart lines into the GA4
 * `items` shape and wrap them in view_item, view_item_list, add_to_cart,
 * view_cart and begin_checkout parameters. Nothing here registers hooks or
 * prints markup except jsonScript(), which only formats a string.
 *
 * Run the tests: php modules/analytics/tests/ecommerce-events-tests.php
 */

declare(strict_types=1);

namespace Agency\Modules\Analytics;

final class EcommerceEvents
{
    public const LIST_LIMIT = 20;

    public const SCRIPT_ID = 'agency-ecommerce-events';

    /**
     * Read the GA4 fields from a WC_Product (or any object with the same
     * getters). Variations take their category from the parent product.
     *
     * @return array{id:int, sku:string, name:string, price:float, category:string, variant:string}
     */
    public static function productData(object $product): array
    {
        $id = method_exists($product, 'get_id') ? (int) $product->get_id() : 0;
        $parentId = method_exists($product, 'get_parent_id') ? (int) $product->get_parent_id() : 0;

        $price = function_exists('wc_get_price_to_display')
            ? wc_get_price_to_display($product)
            : (method_exists($product, 'get_price') ? $product->get_price() : 0);

        $variant = '';
        if ($parentId > 0) {
            if (function_exists('wc_get_formatted_variation')) {
                $variant = (string) wc_get_formatted_variation($product, true, false, false);
            } elseif (method_exists($product, 'get_variation_attributes')) {
                $variant = implode(', ', array_filter(array_map('strval', (array) $product->get_variation_attributes())));
            }
        }

        return [
            'id' => $id,
            'sku' => method_exists($product, 'get_sku') ? trim((string) $product->get_sku()) : '',
            'name' => method_exists($product, 'get_name') ? (string) $product->get_name() : '',
            'price' => is_numeric($price) ? (float) $price : 0.0,
            'category' => self::primaryCategory($parentId > 0 ? $parentId : $id),
            'variant' => trim(wp_strip_all_tags($variant)),
        ];
    }

    /**
     * One GA4 item. item_id is the SKU when there is one, otherwise the ID.
     *
     * @param array<string, mixed> $data Output of productData().
     * @return array<string, mixed>
     */
    public static function item(array $data, int $quantity = 1, ?int $index = null): array
    {
        $sku = trim((string) ($data['sku'] ?? ''));
        $id = (int) ($data['id'] ?? 0);

        $item = [
            'item_id' => $sku !== '' ? $sku : (string) $id,
            'item_name' => self::clean((string) ($data['name'] ?? '')),
            'price' => round((float) ($data['price'] ?? 0), 2),
            'quantity' => max(1, $quantity),
        ];

        $category = self::clean((string) ($data['category'] ?? ''));
        if ($category !== '') {
            $item['item_category'] = $category;
        }
        $variant = self::clean((string) ($data['variant'] ?? ''));
        if ($variant !== '') {
            $item['item_variant'] = $variant;
        }
        if ($index !== null) {
            $item['index'] = $index;
        }

        return $item;
    }

    /**
     * @param array<string, mixed> $item
     * @return array<string, mixed>
     */
    public static function viewItem(array $item, string $currency): array
    {
        return self::valued([$item], $currency);
    }

    /**
     * @param list<array<string, mixed>> $items
     * @return array<string, mixed>
     */
    public static function viewItemList(array $items, string $listId, string $listName, int $limit = self::LIST_LIMIT): array
    {
        $listId = self::listId($listId);
        $listName = self::clean($listName);
        $out = [];
        foreach (array_slice(array_values($items), 0, max(0, $limit)) as $position => $item) {
            $item['index'] = $position;
            $item['item_list_id'] = $listId;
            $item['item_list_name'] = $listName;
            unset($item['quantity']);
            $out[] = $item;
        }

        return [
            'item_list_id' => $listId,
            'item_list_name' => $listName,
            'items' => $out,
        ];
    }

    /**
     * Parameters for add_to_cart, view_cart and begin_checkout.
     *
     * @param list<array<string, mixed>> $items
     * @return array<string, mixed>
     */
    public static function cartEvent(array $items, string $currency): array
    {
        return self::valued(array_values($items), $currency);
    }

    /**
     * The list id and name for a catalog page.
     *
     * @param array{shop?:bool, search?:string, taxonomy?:string, slug?:string, name?:string} $context
     * @return array{0:string, 1:string}
     */
    public static function listContext(array $context): array
    {
        $taxonomy = (string) ($context['taxonomy'] ?? '');
        $slug = (string) ($context['slug'] ?? '');
        if ($taxonomy !== '' && $slug !== '') {
            $prefix = ['product_cat' => 'category', 'product_tag' => 'tag'][$taxonomy] ?? $taxonomy;
            $name = (string) ($context['name'] ?? $slug);

            return [self::listId($prefix . '_' . $slug), self::clean($name)];
        }
        if (isset($context['search']) && trim((string) $context['search']) !== '') {
            return ['search_results', 'Search results'];
        }

        return ['shop', 'Shop'];
    }

    /**
     * The page payload read by assets/ecommerce-events.js.
     *
     * @param list<array{name:string, params:array<string, mixed>}> $events
     * @param array<string, array<string, mixed>> $products Product ID => item, for add_to_cart.
     * @return array<string, mixed>
     */
    public static function pagePayload(string $currency, array $events, array $products): array
    {
        return [
            'currency' => strtoupper($currency),
            'events' => array_values($events),
            'products' => (object) $products,
        ];
    }

    /**
     * A JSON data island. The HEX flags stop `</script>` and quotes from
     * breaking out of the element.
     *
     * @param array<string, mixed> $payload
     */
    public static function jsonScript(string $id, array $payload): string
    {
        $json = wp_json_encode(
            $payload,
            JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
        );
        if (!is_string($json)) {
            return '';
        }

        return sprintf('<script type="application/json" id="%s">%s</script>', esc_attr($id), $json);
    }

    /**
     * @param list<array<string, mixed>> $items
     * @return array<string, mixed>
     */
    private static function valued(array $items, string $currency): array
    {
        $value = 0.0;
        foreach ($items as $item) {
            $value += (float) ($item['price'] ?? 0) * (int) ($item['quantity'] ?? 1);
        }

        return [
            'currency' => strtoupper($currency),
            'value' => round($value, 2),
            'items' => $items,
        ];
    }

    private static function primaryCategory(int $productId): string
    {
        if ($productId <= 0 || !function_exists('get_the_terms')) {
            return '';
        }
        $terms = get_the_terms($productId, 'product_cat');
        if (!is_array($terms) || $terms === []) {
            return '';
        }
        $first = reset($terms);

        return is_object($first) && isset($first->name) ? (string) $first->name : '';
    }

    private static function listId(string $value): string
    {
        $value = strtolower((string) preg_replace('/[^A-Za-z0-9_-]+/', '_', $value));

        return substr(trim($value, '_'), 0, 100);
    }

    private static function clean(string $value): string
    {
        $value = html_entity_decode(wp_strip_all_tags($value), ENT_QUOTES, 'UTF-8');

        return mb_substr(trim((string) preg_replace('/\s+/', ' ', $value)), 0, 100);
    }
}
