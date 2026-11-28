<?php

declare(strict_types=1);

namespace Agency\Modules\EmailAutomation;

/** Build the runtime profile's per-trigger values (`variables.by_trigger`) from WooCommerce objects. */
final class EmailWooCommerceEventAdapters
{
    public const MAX_LINE_ITEMS = 12;

    private static function httpsOrEmpty(mixed $url): string
    {
        return is_string($url) && preg_match('~^https://~i', $url) ? $url : '';
    }

    private static function money(mixed $amount): string
    {
        $s = is_float($amount) ? number_format($amount, 6, '.', '') : trim((string) $amount);
        if (str_contains($s, '.')) {
            $s = rtrim(rtrim($s, '0'), '.');
        }
        return preg_match('/^-?\d{1,15}(\.\d+)?$/D', $s) ? $s : '0';
    }

    private static function imageUrl(mixed $product): string
    {
        if (!is_object($product) || !method_exists($product, 'get_image_id') || !function_exists('wp_get_attachment_image_url')) {
            return '';
        }
        return self::httpsOrEmpty(wp_get_attachment_image_url((int) $product->get_image_id(), 'woocommerce_thumbnail'));
    }

    private static function variantTitle(mixed $product): string
    {
        if (!is_object($product) || !method_exists($product, 'is_type') || !$product->is_type('variation') || !function_exists('wc_get_formatted_variation')) {
            return '';
        }
        return trim(wp_strip_all_tags((string) wc_get_formatted_variation($product, true, false, false)));
    }

    private static function productTitle(mixed $product): string
    {
        if (!is_object($product)) {
            return '';
        }
        if (method_exists($product, 'is_type') && $product->is_type('variation') && function_exists('wc_get_product')) {
            $parent = wc_get_product($product->get_parent_id());
            if ($parent) {
                return (string) $parent->get_name();
            }
        }
        return (string) $product->get_name();
    }

    private static function lineItem(mixed $product, int $quantity, mixed $unitPrice, string $fallbackTitle = ''): array
    {
        $title = self::productTitle($product) ?: $fallbackTitle;
        return [
            'title' => $title !== '' ? $title : 'Item',
            'variant_title' => self::variantTitle($product),
            'quantity' => (string) max(1, $quantity),
            'price' => self::money($unitPrice),
            'image_url' => self::imageUrl($product),
            'url' => is_object($product) && function_exists('get_permalink') ? self::httpsOrEmpty(get_permalink($product->get_id())) : '',
        ];
    }

    /** Line items and product ids of the current WooCommerce cart. */
    public static function cartSnapshot(mixed $cart): array
    {
        $items = [];
        $products = [];
        if (is_object($cart) && method_exists($cart, 'get_cart')) {
            foreach ($cart->get_cart() as $row) {
                $product = $row['data'] ?? null;
                if (!is_object($product)) {
                    continue;
                }
                $products[] = (int) ($row['product_id'] ?? $product->get_id());
                if (!empty($row['variation_id'])) {
                    $products[] = (int) $row['variation_id'];
                }
                if (count($items) < self::MAX_LINE_ITEMS) {
                    $items[] = self::lineItem($product, (int) ($row['quantity'] ?? 1), $product->get_price());
                }
            }
        }
        return ['line_items' => $items, 'products' => array_values(array_unique(array_slice($products, 0, 100)))];
    }

    public static function orderLineItems(mixed $order): array
    {
        $items = [];
        foreach ($order->get_items() as $item) {
            if (count($items) >= self::MAX_LINE_ITEMS) {
                break;
            }
            $quantity = max(1, (int) $item->get_quantity());
            $items[] = self::lineItem($item->get_product(), $quantity, (float) $item->get_total() / $quantity, (string) $item->get_name());
        }
        return $items;
    }

    public static function orderProductIds(mixed $order): array
    {
        $ids = [];
        foreach ($order->get_items() as $item) {
            $ids[] = (int) $item->get_product_id();
            if ($item->get_variation_id()) {
                $ids[] = (int) $item->get_variation_id();
            }
        }
        return array_values(array_unique($ids));
    }

    private static function isoDate(mixed $date): string
    {
        return is_object($date) && method_exists($date, 'format') ? (string) $date->format('Y-m-d\TH:i:sP') : gmdate('Y-m-d\TH:i:s\Z');
    }

    /** Status URL: the account view for registered customers, the order-received page for guests. */
    public static function orderStatusUrl(mixed $order): string
    {
        $url = $order->get_customer_id() ? $order->get_view_order_url() : (method_exists($order, 'get_checkout_order_received_url') ? $order->get_checkout_order_received_url() : '');
        return self::httpsOrEmpty($url);
    }

    public static function orderValues(mixed $order): array
    {
        return [
            'order.id' => (string) $order->get_id(), 'order.number' => (string) $order->get_order_number(),
            'order.status_url' => self::orderStatusUrl($order), 'order.total_price' => self::money($order->get_total()), 'order.currency' => (string) $order->get_currency(),
            'order.created_at' => self::isoDate($order->get_date_created()), 'order.line_items' => self::orderLineItems($order),
        ];
    }

    /** fulfillment.* for a completed WooCommerce order; tracking comes from the common shipment-tracking meta when present. */
    public static function fulfillmentValues(mixed $order): array
    {
        $values = ['fulfillment.id' => 'order-' . $order->get_id(), 'fulfillment.order_id' => (string) $order->get_id(), 'fulfillment.order_number' => (string) $order->get_order_number(), 'fulfillment.status_url' => self::orderStatusUrl($order)];
        $tracking = $order->get_meta('_wc_shipment_tracking_items', true);
        if (is_array($tracking) && is_array($tracking[0] ?? null)) {
            $values['fulfillment.tracking_number'] = substr((string) ($tracking[0]['tracking_number'] ?? ''), 0, 200);
            $values['fulfillment.tracking_company'] = substr((string) ($tracking[0]['tracking_provider'] ?? $tracking[0]['custom_tracking_provider'] ?? ''), 0, 200);
            $values['fulfillment.tracking_url'] = self::httpsOrEmpty($tracking[0]['custom_tracking_link'] ?? '');
        } elseif ($order->get_meta('_tracking_number', true)) {
            $values['fulfillment.tracking_number'] = substr((string) $order->get_meta('_tracking_number', true), 0, 200);
        }
        return array_filter($values, static fn ($v) => $v !== '');
    }

    /** inventory.* for a back-in-stock subscription. */
    public static function inventoryValues(string $subscriptionId, mixed $product, string $currency): array
    {
        return array_filter([
            'inventory.id' => $subscriptionId, 'inventory.product_title' => self::productTitle($product), 'inventory.variant_title' => self::variantTitle($product),
            'inventory.product_url' => function_exists('get_permalink') ? self::httpsOrEmpty(get_permalink($product->get_id())) : '', 'inventory.image_url' => self::imageUrl($product),
            'inventory.price' => $product->get_price() !== '' ? self::money($product->get_price()) : '', 'inventory.currency' => $currency,
        ], static fn ($v) => $v !== '');
    }

    /** product.* for a browse-abandonment view snapshot. */
    public static function productViewValues(string $token, mixed $product, string $currency): array
    {
        return array_filter([
            'product.id' => $token, 'product.product_id' => (string) $product->get_id(), 'product.title' => self::productTitle($product),
            'product.url' => function_exists('get_permalink') ? self::httpsOrEmpty(get_permalink($product->get_id())) : '', 'product.image_url' => self::imageUrl($product),
            'product.price' => $product->get_price() !== '' ? self::money($product->get_price()) : '', 'product.currency' => $currency,
        ], static fn ($v) => $v !== '');
    }
}
