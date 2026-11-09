<?php
/**
 * Cart service.
 *
 * All mutations go through WC_Cart. The service returns a normalised summary
 * so a REST route, a drawer component and a PHP template speak the same shape.
 * Product prices, stock and totals remain WooCommerce's responsibility.
 */

declare(strict_types=1);

namespace Agency\Modules\Commerce;

if (!defined('ABSPATH')) {
    exit;
}

final class Cart
{
    public static function available(): bool
    {
        if (!function_exists('WC')) {
            return false;
        }

        $woo = WC();
        if (!is_object($woo)) {
            return false;
        }

        if (method_exists($woo, 'initialize_session')) {
            $woo->initialize_session();
        }

        if ((!isset($woo->cart) || !is_object($woo->cart)) && method_exists($woo, 'initialize_cart')) {
            $woo->initialize_cart();
        }

        return isset($woo->cart) && is_object($woo->cart) && method_exists($woo->cart, 'get_cart');
    }

    /**
     * @param array<string, mixed> $variation
     * @param array<string, mixed> $cartItemData
     * @return array<string, mixed>|\WP_Error
     */
    public static function add(int $productId, int $quantity = 1, array $variation = [], array $cartItemData = []): array|\WP_Error
    {
        if (!self::available()) {
            return Permission::error('agency_cart_unavailable', __('The cart is not available right now.', 'agency-commerce'), 503);
        }

        $quantity = max(1, $quantity);
        $variationId = isset($variation['variation_id']) ? absint($variation['variation_id']) : 0;
        unset($variation['variation_id']);

        $product = function_exists('wc_get_product') ? wc_get_product($productId) : null;
        if (!is_object($product)) {
            return Permission::error('agency_product_missing', __('That product could not be found.', 'agency-commerce'), 404);
        }

        if (method_exists($product, 'is_purchasable') && !$product->is_purchasable()) {
            return Permission::error('agency_product_unavailable', __('That product is not available for purchase.', 'agency-commerce'), 409);
        }

        if (method_exists($product, 'is_in_stock') && !$product->is_in_stock()) {
            return Permission::error('agency_product_out_of_stock', __('That product is out of stock.', 'agency-commerce'), 409);
        }

        $min = method_exists($product, 'get_min_purchase_quantity') ? (int) $product->get_min_purchase_quantity() : 1;
        $max = method_exists($product, 'get_max_purchase_quantity') ? (int) $product->get_max_purchase_quantity() : 0;
        $quantity = max($min, $quantity);
        if ($max > 0) {
            $quantity = min($max, $quantity);
        }

        /**
         * Filter the arguments before they reach WC_Cart::add_to_cart().
         *
         * @param array<string, mixed> $args
         * @param int                  $productId
         */
        $args = (array) apply_filters('agency_commerce_add_to_cart_args', [
            'product_id' => $productId,
            'quantity' => $quantity,
            'variation_id' => $variationId,
            'variation' => $variation,
            'cart_item_data' => $cartItemData,
        ], $productId);

        $added = WC()->cart->add_to_cart(
            (int) $args['product_id'],
            (int) $args['quantity'],
            (int) $args['variation_id'],
            (array) $args['variation'],
            (array) $args['cart_item_data']
        );

        if (!$added) {
            return self::errorFromNotices(__('That product could not be added to the cart.', 'agency-commerce'));
        }

        do_action('agency_commerce_cart_added', $added, $product, $quantity);

        return self::summary();
    }

    /**
     * @return array<string, mixed>|\WP_Error
     */
    public static function update(string $key, int $quantity): array|\WP_Error
    {
        if (!self::available()) {
            return Permission::error('agency_cart_unavailable', __('The cart is not available right now.', 'agency-commerce'), 503);
        }

        $key = sanitize_text_field($key);
        if ($key === '' || !WC()->cart->get_cart_item($key)) {
            return Permission::error('agency_cart_line_missing', __('That cart line no longer exists.', 'agency-commerce'), 404);
        }

        $quantity = max(0, $quantity);
        $updated = WC()->cart->set_quantity($key, $quantity, true);
        if (!$updated) {
            return self::errorFromNotices(__('That quantity could not be applied.', 'agency-commerce'));
        }

        do_action('agency_commerce_cart_updated', $key, $quantity);

        return self::summary();
    }

    /**
     * @return array<string, mixed>|\WP_Error
     */
    public static function remove(string $key): array|\WP_Error
    {
        if (!self::available()) {
            return Permission::error('agency_cart_unavailable', __('The cart is not available right now.', 'agency-commerce'), 503);
        }

        $key = sanitize_text_field($key);
        if ($key === '' || !WC()->cart->get_cart_item($key)) {
            return Permission::error('agency_cart_line_missing', __('That cart line no longer exists.', 'agency-commerce'), 404);
        }

        WC()->cart->remove_cart_item($key);
        do_action('agency_commerce_cart_removed', $key);

        return self::summary();
    }

    /**
     * @return array<string, mixed>
     */
    public static function clear(): array
    {
        if (self::available()) {
            WC()->cart->empty_cart(true);
            do_action('agency_commerce_cart_cleared');
        }

        return self::summary();
    }

    /**
     * @return array<string, mixed>|\WP_Error
     */
    public static function applyCoupon(string $code): array|\WP_Error
    {
        if (!Settings::bool('coupons_enabled', true)) {
            return Permission::error('agency_coupons_disabled', __('Coupons are not available on this store.', 'agency-commerce'), 403);
        }

        if (!self::available()) {
            return Permission::error('agency_cart_unavailable', __('The cart is not available right now.', 'agency-commerce'), 503);
        }

        $code = sanitize_text_field($code);
        if ($code === '') {
            return Permission::error('agency_coupon_missing', __('Enter a coupon code.', 'agency-commerce'), 400);
        }

        if (!WC()->cart->apply_coupon($code)) {
            return self::errorFromNotices(__('That coupon could not be applied.', 'agency-commerce'));
        }

        do_action('agency_commerce_coupon_applied', $code);

        return self::summary();
    }

    /**
     * @return array<string, mixed>|\WP_Error
     */
    public static function removeCoupon(string $code): array|\WP_Error
    {
        if (!self::available()) {
            return Permission::error('agency_cart_unavailable', __('The cart is not available right now.', 'agency-commerce'), 503);
        }

        $code = sanitize_text_field($code);
        if ($code === '') {
            return Permission::error('agency_coupon_missing', __('Enter a coupon code.', 'agency-commerce'), 400);
        }

        if (!WC()->cart->remove_coupon($code)) {
            return self::errorFromNotices(__('That coupon could not be removed.', 'agency-commerce'));
        }

        do_action('agency_commerce_coupon_removed', $code);

        return self::summary();
    }

    /**
     * @return array<string, mixed>
     */
    public static function summary(): array
    {
        if (!self::available()) {
            return self::emptySummary();
        }

        $cart = WC()->cart;
        $items = self::items();
        $totals = self::totals($cart, $items);
        $urls = Settings::pageUrls();

        $coupons = [];
        foreach ((array) $cart->get_coupons() as $code => $coupon) {
            $discount = method_exists($cart, 'get_coupon_discount_amount') ? (float) $cart->get_coupon_discount_amount((string) $code) : 0.0;
            $coupons[] = [
                'code' => (string) $code,
                'label' => is_object($coupon) && method_exists($coupon, 'get_description') && $coupon->get_description() !== ''
                    ? (string) $coupon->get_description()
                    : (string) $code,
                'discount' => Money::format($discount),
                'discount_raw' => $discount,
            ];
        }

        return [
            'available' => true,
            'is_empty' => $items === [],
            'items' => $items,
            'item_count' => (int) $cart->get_cart_contents_count(),
            'currency' => Settings::currency(),
            'subtotal' => Money::format($totals['subtotal']),
            'subtotal_raw' => $totals['subtotal'],
            'discount' => Money::format($totals['discount']),
            'discount_raw' => $totals['discount'],
            'shipping' => Money::format($totals['shipping']),
            'shipping_raw' => $totals['shipping'],
            'tax' => Money::format($totals['tax']),
            'tax_raw' => $totals['tax'],
            'total' => Money::format($totals['total']),
            'total_raw' => $totals['total'],
            'savings' => Money::format($totals['savings']),
            'savings_raw' => $totals['savings'],
            'needs_shipping' => (bool) $cart->needs_shipping(),
            'coupons' => $coupons,
            'free_shipping' => self::freeShipping($cart),
            'urls' => $urls,
            'messages' => self::notices(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function emptySummary(): array
    {
        $urls = Settings::pageUrls();

        return [
            'available' => false,
            'is_empty' => true,
            'items' => [],
            'item_count' => 0,
            'currency' => Settings::currency(),
            'subtotal' => Money::format(0),
            'subtotal_raw' => 0.0,
            'discount' => Money::format(0),
            'discount_raw' => 0.0,
            'shipping' => Money::format(0),
            'shipping_raw' => 0.0,
            'tax' => Money::format(0),
            'tax_raw' => 0.0,
            'total' => Money::format(0),
            'total_raw' => 0.0,
            'savings' => Money::format(0),
            'savings_raw' => 0.0,
            'needs_shipping' => false,
            'coupons' => [],
            'free_shipping' => [
                'enabled' => false,
                'qualified' => false,
                'progress' => 0,
                'message' => '',
                'threshold' => '',
                'threshold_raw' => 0.0,
                'remaining' => '',
                'remaining_raw' => 0.0,
            ],
            'urls' => $urls,
            'messages' => [],
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function items(): array
    {
        if (!self::available()) {
            return [];
        }

        $items = [];
        foreach ((array) WC()->cart->get_cart() as $key => $item) {
            if (!is_array($item) || !isset($item['data']) || !is_object($item['data'])) {
                continue;
            }
            $items[] = self::normalizeItem((string) $key, $item);
        }

        return $items;
    }

    /**
     * @param array<string, mixed> $item
     * @return array<string, mixed>
     */
    private static function normalizeItem(string $key, array $item): array
    {
        $product = $item['data'];
        $quantity = max(1, (int) ($item['quantity'] ?? 1));
        $lineSubtotal = (float) ($item['line_subtotal'] ?? 0);
        $lineTotal = (float) ($item['line_total'] ?? 0);
        $unitPrice = $quantity > 0 ? $lineSubtotal / $quantity : $lineSubtotal;
        $image = null;
        $imageId = method_exists($product, 'get_image_id') ? (int) $product->get_image_id() : 0;
        if ($imageId > 0 && function_exists('wp_get_attachment_image_src')) {
            $src = wp_get_attachment_image_src($imageId, 'woocommerce_thumbnail');
            if (is_array($src) && isset($src[0])) {
                $image = ['src' => (string) $src[0], 'alt' => (string) get_post_meta($imageId, '_wp_attachment_image_alt', true)];
            }
        }

        $options = [];
        if (isset($item['variation']) && is_array($item['variation'])) {
            foreach ($item['variation'] as $attribute => $value) {
                if (!is_scalar($value) || (string) $value === '') {
                    continue;
                }
                $options[] = [
                    'label' => function_exists('wc_attribute_label') ? (string) wc_attribute_label((string) $attribute) : (string) $attribute,
                    'value' => (string) $value,
                ];
            }
        }

        $purchasable = method_exists($product, 'is_purchasable') ? (bool) $product->is_purchasable() : true;
        $inStock = method_exists($product, 'is_in_stock') ? (bool) $product->is_in_stock() : true;
        $state = $purchasable && $inStock ? 'default' : 'unavailable';

        $min = method_exists($product, 'get_min_purchase_quantity') ? max(1, (int) $product->get_min_purchase_quantity()) : 1;
        $max = method_exists($product, 'get_max_purchase_quantity') ? (int) $product->get_max_purchase_quantity() : 0;
        if ($max <= 0) {
            $max = 999;
        }

        return [
            'line_key' => $key,
            'lineKey' => $key,
            'product_id' => (int) (method_exists($product, 'get_id') ? $product->get_id() : 0),
            'variation_id' => (int) ($item['variation_id'] ?? 0),
            'name' => method_exists($product, 'get_name') ? (string) $product->get_name() : '',
            'url' => method_exists($product, 'get_permalink') ? (string) $product->get_permalink() : '',
            'sku' => method_exists($product, 'get_sku') ? (string) $product->get_sku() : '',
            'image' => $image,
            'quantity' => $quantity,
            'min' => $min,
            'max' => max($min, $max),
            'options' => $options,
            'unit_price' => Money::format($unitPrice),
            'price_current' => Money::format($lineTotal),
            'price_value' => Money::raw($lineTotal),
            'price_compare' => $lineSubtotal > $lineTotal ? Money::format($lineSubtotal) : '',
            'price_off' => $lineSubtotal > $lineTotal ? Money::discountLabel($lineSubtotal, $lineTotal) : '',
            'line_subtotal_raw' => $lineSubtotal,
            'line_total_raw' => $lineTotal,
            'delivery' => ProductRepository::deliveryNote(),
            'state' => $state,
        ];
    }

    /**
     * @param object               $cart
     * @param array<int, array<string, mixed>> $items
     * @return array{subtotal:float,discount:float,shipping:float,tax:float,total:float,savings:float}
     */
    private static function totals(object $cart, array $items): array
    {
        $subtotal = method_exists($cart, 'get_subtotal') ? (float) $cart->get_subtotal() : 0.0;
        $discount = method_exists($cart, 'get_discount_total') ? (float) $cart->get_discount_total() : 0.0;
        $shipping = method_exists($cart, 'get_shipping_total') ? (float) $cart->get_shipping_total() : 0.0;
        $tax = method_exists($cart, 'get_total_tax') ? (float) $cart->get_total_tax() : 0.0;
        $total = 0.0;
        if (method_exists($cart, 'get_total')) {
            $raw = $cart->get_total('edit');
            if (is_numeric($raw)) {
                $total = (float) $raw;
            } elseif (method_exists($cart, 'get_totals')) {
                $allTotals = $cart->get_totals();
                $total = is_array($allTotals) && isset($allTotals['total']) && is_numeric($allTotals['total'])
                    ? (float) $allTotals['total']
                    : max(0.0, $subtotal - $discount + $shipping + $tax);
            }
        }

        $savings = 0.0;
        foreach ($items as $item) {
            $lineSubtotal = (float) ($item['line_subtotal_raw'] ?? 0);
            $lineTotal = (float) ($item['line_total_raw'] ?? 0);
            if ($lineSubtotal > $lineTotal) {
                $savings += $lineSubtotal - $lineTotal;
            }
        }

        return [
            'subtotal' => $subtotal,
            'discount' => $discount,
            'shipping' => $shipping,
            'tax' => $tax,
            'total' => $total,
            'savings' => $savings,
        ];
    }

    /**
     * @param object $cart
     * @return array<string, mixed>
     */
    private static function freeShipping(object $cart): array
    {
        $threshold = Settings::float('free_shipping_threshold', 0);
        if ($threshold <= 0) {
            return [
                'enabled' => false,
                'qualified' => false,
                'progress' => 0,
                'message' => '',
                'threshold' => '',
                'threshold_raw' => 0.0,
                'remaining' => '',
                'remaining_raw' => 0.0,
            ];
        }

        $subtotal = method_exists($cart, 'get_displayed_subtotal') ? (float) $cart->get_displayed_subtotal() : 0.0;
        if ($subtotal <= 0 && method_exists($cart, 'get_subtotal')) {
            $subtotal = (float) $cart->get_subtotal();
        }

        $remaining = max(0.0, $threshold - $subtotal);
        $progress = $threshold > 0 ? (int) min(100, round(($subtotal / $threshold) * 100)) : 0;
        $qualified = $remaining <= 0;

        return [
            'enabled' => true,
            'qualified' => $qualified,
            'progress' => max(0, $progress),
            'message' => $qualified
                ? __('You have free shipping.', 'agency-commerce')
                : sprintf(
                    /* translators: %s: amount remaining before free shipping. */
                    __('Add %s more for free shipping.', 'agency-commerce'),
                    Money::format($remaining)
                ),
            'threshold' => Money::format($threshold),
            'threshold_raw' => $threshold,
            'remaining' => Money::format($remaining),
            'remaining_raw' => $remaining,
        ];
    }

    /**
     * @return array<int, string>
     */
    public static function notices(string $type = 'error'): array
    {
        if (!function_exists('wc_get_notices')) {
            return [];
        }

        $messages = [];
        foreach ((array) wc_get_notices($type) as $notice) {
            if (is_array($notice) && isset($notice['notice'])) {
                $messages[] = wp_strip_all_tags((string) $notice['notice']);
            } elseif (is_string($notice)) {
                $messages[] = wp_strip_all_tags($notice);
            }
        }

        return array_values(array_filter($messages));
    }

    private static function errorFromNotices(string $fallback): \WP_Error
    {
        $messages = self::notices('error');
        if ($messages === []) {
            return Permission::error('agency_cart_failed', $fallback, 409);
        }

        return Permission::error('agency_cart_failed', implode(' ', $messages), 409);
    }
}
