<?php
/**
 * Customer order and address reads.
 *
 * Orders are always read through wc_get_orders()/WC_Order, and address writes
 * go through WC_Customer::save(). This keeps the service compatible with
 * High-Performance Order Storage and WordPress privacy erasers.
 */

declare(strict_types=1);

namespace Agency\Modules\Commerce;

if (!defined('ABSPATH')) {
    exit;
}

final class Orders
{
    /**
     * @return array{items:array<int,array<string,mixed>>,total:int,pages:int,page:int}
     */
    public static function customerOrders(int $limit = 10, int $page = 1): array
    {
        $userId = (int) get_current_user_id();
        if ($userId <= 0 || !function_exists('wc_get_orders')) {
            return ['items' => [], 'total' => 0, 'pages' => 0, 'page' => max(1, $page)];
        }

        $limit = max(1, min(50, $limit));
        $page = max(1, $page);

        $result = wc_get_orders([
            'customer_id' => $userId,
            'limit' => $limit,
            'page' => $page,
            'paginate' => true,
            'orderby' => 'date',
            'order' => 'DESC',
            'type' => 'shop_order',
        ]);

        $orders = is_object($result) && isset($result->orders) ? (array) $result->orders : (array) $result;
        $items = [];
        foreach ($orders as $order) {
            if (is_object($order) && method_exists($order, 'get_id')) {
                $items[] = self::normalize($order);
            }
        }

        return [
            'items' => $items,
            'total' => is_object($result) ? (int) ($result->total ?? count($items)) : count($items),
            'pages' => is_object($result) ? (int) ($result->max_num_pages ?? 1) : 1,
            'page' => $page,
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function find(int $orderId, bool $enforceOwner = true): ?array
    {
        if ($orderId <= 0 || !function_exists('wc_get_order')) {
            return null;
        }

        if ($enforceOwner && !Permission::order($orderId)) {
            return null;
        }

        $order = wc_get_order($orderId);
        if (!is_object($order) || !method_exists($order, 'get_id')) {
            return null;
        }

        return self::normalize($order);
    }

    /**
     * @return array<string, mixed>
     */
    public static function normalize(\WC_Order $order): array
    {
        $id = (int) $order->get_id();
        $status = (string) $order->get_status();
        $created = $order->get_date_created();
        $items = [];

        foreach ($order->get_items() as $item) {
            if (!is_object($item)) {
                continue;
            }
            $productId = method_exists($item, 'get_product_id') ? (int) $item->get_product_id() : 0;
            $product = $productId > 0 && function_exists('wc_get_product') ? wc_get_product($productId) : null;
            $image = null;
            if (is_object($product) && method_exists($product, 'get_image_id') && function_exists('wp_get_attachment_image_src')) {
                $src = wp_get_attachment_image_src((int) $product->get_image_id(), 'woocommerce_thumbnail');
                if (is_array($src) && isset($src[0])) {
                    $image = ['src' => (string) $src[0], 'alt' => (string) get_post_meta((int) $product->get_image_id(), '_wp_attachment_image_alt', true)];
                }
            }

            $items[] = [
                'name' => method_exists($item, 'get_name') ? (string) $item->get_name() : '',
                'quantity' => method_exists($item, 'get_quantity') ? (int) $item->get_quantity() : 0,
                'total' => method_exists($item, 'get_total') ? Money::format((float) $item->get_total()) : '',
                'total_raw' => method_exists($item, 'get_total') ? (float) $item->get_total() : 0.0,
                'product_id' => $productId,
                'variation_id' => method_exists($item, 'get_variation_id') ? (int) $item->get_variation_id() : 0,
                'url' => is_object($product) && method_exists($product, 'get_permalink') ? (string) $product->get_permalink() : '',
                'image' => $image,
            ];
        }

        $needsPayment = method_exists($order, 'needs_payment') ? (bool) $order->needs_payment() : false;
        $canCancel = method_exists($order, 'can_be_cancelled') ? (bool) $order->can_be_cancelled() : false;

        return [
            'id' => $id,
            'number' => (string) $order->get_order_number(),
            'status' => $status,
            'status_label' => function_exists('wc_get_order_status_name') ? (string) wc_get_order_status_name($status) : ucfirst($status),
            'date' => $created instanceof \WC_DateTime ? $created->date_i18n('Y-m-d') : '',
            'date_label' => $created instanceof \WC_DateTime ? $created->date_i18n(get_option('date_format', 'F j, Y')) : '',
            'total' => Money::format((float) $order->get_total()),
            'total_raw' => (float) $order->get_total(),
            'currency' => (string) $order->get_currency(),
            'item_count' => method_exists($order, 'get_item_count') ? (int) $order->get_item_count() : count($items),
            'items' => $items,
            'payment_method' => (string) $order->get_payment_method_title(),
            'shipping_method' => (string) $order->get_shipping_method(),
            'needs_payment' => $needsPayment,
            'can_cancel' => $canCancel,
            'urls' => [
                'view' => method_exists($order, 'get_view_order_url') ? (string) $order->get_view_order_url() : '',
                'pay' => $needsPayment && method_exists($order, 'get_checkout_payment_url') ? (string) $order->get_checkout_payment_url() : '',
                'cancel' => $canCancel && method_exists($order, 'get_cancel_order_url_raw') ? (string) $order->get_cancel_order_url_raw() : '',
                'reorder' => self::reorderUrl($order),
            ],
        ];
    }

    public static function reorderUrl(\WC_Order $order): string
    {
        if (!function_exists('wc_get_cart_url')) {
            return '';
        }

        $url = add_query_arg('order_again', $order->get_id(), wc_get_cart_url());

        return function_exists('wp_nonce_url') ? wp_nonce_url($url, 'woocommerce-order_again') : $url;
    }

    /**
     * @return array<string, mixed>
     */
    public static function addresses(): array
    {
        $userId = (int) get_current_user_id();
        if ($userId <= 0) {
            return ['billing' => [], 'shipping' => []];
        }

        $customer = self::customer($userId);
        if (!is_object($customer)) {
            return ['billing' => [], 'shipping' => []];
        }

        return [
            'billing' => self::addressArray($customer, 'billing'),
            'shipping' => self::addressArray($customer, 'shipping'),
        ];
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|\WP_Error
     */
    public static function saveAddress(array $data, string $type = 'billing'): array|\WP_Error
    {
        $userId = (int) get_current_user_id();
        if ($userId <= 0) {
            return Permission::error('agency_account_required', __('Sign in to update your address book.', 'agency-commerce'), 401);
        }

        $type = $type === 'shipping' ? 'shipping' : 'billing';
        $customer = self::customer($userId);
        if (!is_object($customer)) {
            return Permission::error('agency_customer_unavailable', __('Your customer profile is not available.', 'agency-commerce'), 503);
        }

        $fields = [
            'first_name' => 'sanitize_text_field',
            'last_name' => 'sanitize_text_field',
            'company' => 'sanitize_text_field',
            'address_1' => 'sanitize_text_field',
            'address_2' => 'sanitize_text_field',
            'city' => 'sanitize_text_field',
            'state' => 'sanitize_text_field',
            'postcode' => 'sanitize_text_field',
            'country' => 'sanitize_text_field',
        ];

        if ($type === 'billing') {
            $fields['email'] = 'sanitize_email';
            $fields['phone'] = 'sanitize_text_field';
        }

        foreach ($fields as $field => $sanitizer) {
            if (!array_key_exists($field, $data)) {
                continue;
            }
            $value = $sanitizer((string) $data[$field]);
            $setter = 'set_' . $type . '_' . $field;
            if (method_exists($customer, $setter)) {
                $customer->{$setter}($value);
            }
        }

        try {
            $customer->save();
        } catch (\Exception $exception) {
            return Permission::error('agency_address_invalid', $exception->getMessage(), 400);
        }

        do_action('agency_commerce_address_saved', $userId, $type);

        return self::addresses();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function downloads(): array
    {
        $userId = (int) get_current_user_id();
        if ($userId <= 0 || !function_exists('wc_get_customer_available_downloads')) {
            return [];
        }

        $downloads = [];
        foreach ((array) wc_get_customer_available_downloads($userId) as $download) {
            if (!is_array($download)) {
                continue;
            }
            $downloads[] = [
                'name' => (string) ($download['download_name'] ?? ''),
                'product' => (string) ($download['product_name'] ?? ''),
                'url' => (string) ($download['download_url'] ?? ''),
                'remaining' => isset($download['downloads_remaining']) ? (string) $download['downloads_remaining'] : '',
                'expires' => (string) ($download['access_expires'] ?? ''),
            ];
        }

        return $downloads;
    }

    /**
     * @return array{orders:int,spent:string,spent_raw:float,downloads:int,last_order:string}
     */
    public static function stats(): array
    {
        $userId = (int) get_current_user_id();
        $orders = $userId > 0 && function_exists('wc_get_customer_order_count') ? (int) wc_get_customer_order_count($userId) : 0;
        $spent = $userId > 0 && function_exists('wc_get_customer_total_spent') ? (float) wc_get_customer_total_spent($userId) : 0.0;
        $downloads = count(self::downloads());
        $latest = self::customerOrders(1);
        $lastOrder = (string) ($latest['items'][0]['number'] ?? '');

        return [
            'orders' => $orders,
            'spent' => Money::format($spent),
            'spent_raw' => $spent,
            'downloads' => $downloads,
            'last_order' => $lastOrder,
        ];
    }

    private static function customer(int $userId): mixed
    {
        if (!class_exists('\WC_Customer')) {
            return null;
        }

        return new \WC_Customer($userId);
    }

    /**
     * @return array<string, string>
     */
    private static function addressArray(mixed $customer, string $type): array
    {
        $fields = ['first_name', 'last_name', 'company', 'address_1', 'address_2', 'city', 'state', 'postcode', 'country'];
        if ($type === 'billing') {
            $fields[] = 'email';
            $fields[] = 'phone';
        }

        $customerId = is_object($customer) && method_exists($customer, 'get_id') ? (int) $customer->get_id() : 0;
        $address = [];
        foreach ($fields as $field) {
            $getter = 'get_' . $type . '_' . $field;
            if (is_object($customer) && method_exists($customer, $getter)) {
                $address[$field] = (string) $customer->{$getter}();
            } else {
                $address[$field] = $customerId > 0 ? (string) get_user_meta($customerId, $type . '_' . $field, true) : '';
            }
        }

        return $address;
    }
}
