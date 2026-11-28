<?php

declare(strict_types=1);

namespace Agency\Modules\WhatsAppAutomation;

/**
 * order_status lookup adapter for WooCommerce (runtime profile whatsapp/2).
 * The customer is verified by order number plus the WhatsApp phone or the captured email on the order.
 */
final class WooCommerceOrderStatusLookup
{

    public static function isAvailable(): bool
    {
        return function_exists('wc_get_order') && function_exists('wc_get_orders');
    }

    /** Normalize a customer-typed order number: trim and strip a leading '#'. */
    public static function normalizeOrderNumber(string $number): string
    {
        return ltrim(trim($number), '#');
    }

    /** Digits only; compare the last 10 digits, needing at least 7. */
    public static function phonesMatch(string $orderPhone, string $whatsAppPhone): bool
    {
        $a = preg_replace('/\D+/', '', $orderPhone);
        $b = preg_replace('/\D+/', '', $whatsAppPhone);
        if (strlen($a) < 7 || strlen($b) < 7) {
            return false;
        }
        return substr($a, -10) === substr($b, -10);
    }

    /**
     * Pure verification: true when the order belongs to this customer.
     * $order: ['billing_phone' => ..., 'shipping_phone' => ..., 'billing_email' => ...].
     */
    public static function orderMatchesCustomer(array $order, string $whatsAppPhone, string $email = ''): bool
    {
        foreach (['billing_phone', 'shipping_phone'] as $key) {
            if (!empty($order[$key]) && $whatsAppPhone !== '' && self::phonesMatch((string) $order[$key], $whatsAppPhone)) {
                return true;
            }
        }
        $email = strtolower(trim($email));
        return $email !== '' && !empty($order['billing_email']) && strtolower(trim((string) $order['billing_email'])) === $email;
    }

    public static function describeFulfillment(string $status, string $label): string
    {
        return match ($status) {
            'completed' => 'fulfilled',
            'processing', 'on-hold' => 'unfulfilled',
            default => $label,
        };
    }

    /** Shipment Tracking plugin link when present, else the customer's order view URL. */
    public static function trackingUrl(object $order): string
    {
        $items = method_exists($order, 'get_meta') ? $order->get_meta('_wc_shipment_tracking_items', true) : null;
        if (is_array($items) && isset($items[0]) && is_array($items[0])) {
            foreach (['custom_tracking_link', 'tracking_link'] as $key) {
                if (!empty($items[0][$key]) && is_string($items[0][$key])) {
                    return $items[0][$key];
                }
            }
        }
        return method_exists($order, 'get_view_order_url') ? (string) $order->get_view_order_url() : '';
    }

    /**
     * Run the lookup. $inputs: order_number, optional email. $phone: WhatsApp phone digits.
     * Returns ['outcome' => found|not_found|error, 'values' => [...]].
     */
    public static function lookUpOrderStatus(array $inputs, string $phone): array
    {
        try {
            $number = self::normalizeOrderNumber((string) ($inputs['order_number'] ?? ''));
            if ($number === '') {
                return ['outcome' => 'error', 'values' => []];
            }
            $candidates = [];
            if (ctype_digit($number)) {
                $order = wc_get_order((int) $number);
                if ($order) {
                    $candidates[] = $order;
                }
            }
            // Sequential order-number plugins store the visible number in _order_number.
            foreach (wc_get_orders(['limit' => 1, 'meta_key' => '_order_number', 'meta_value' => $number]) as $order) {
                $candidates[] = $order;
            }
            foreach ($candidates as $order) {
                if (!is_object($order) || !method_exists($order, 'get_status')) {
                    continue;
                }
                $facts = ['billing_phone' => (string) $order->get_billing_phone(), 'shipping_phone' => method_exists($order, 'get_shipping_phone') ? (string) $order->get_shipping_phone() : '', 'billing_email' => (string) $order->get_billing_email()];
                if (!self::orderMatchesCustomer($facts, $phone, (string) ($inputs['email'] ?? ''))) {
                    continue;
                }
                $status = (string) $order->get_status();
                $label = function_exists('wc_get_order_status_name') ? (string) wc_get_order_status_name($status) : $status;
                return ['outcome' => 'found', 'values' => [
                    'order.number' => '#' . ltrim((string) $order->get_order_number(), '#'),
                    'order.status' => $label,
                    'order.fulfillment_status' => self::describeFulfillment($status, $label),
                    'order.tracking_url' => self::trackingUrl($order),
                ]];
            }
            return ['outcome' => 'not_found', 'values' => []];
        } catch (\Throwable) {
            return ['outcome' => 'error', 'values' => []];
        }
    }
}
