<?php

declare(strict_types=1);

namespace Agency\Modules\MarketingData;

/**
 * Tier-neutral entry point for verified email events (the WordPress counterpart of the Shopify engine's
 * optional-plugin fan-out). Every source calls dispatch(); each installed email tier subscribes to one action:
 *
 *   do_action('agency_marketing_verified_email_event', $event, $userId, $subject, $values, ['source' => ...])
 *
 * Sources: 'woocommerce' (native hooks below), 'signed-rest' (the signed storefront bridge), 'custom-hook'
 * (the older agency_email_automation_event action) and 'email-automation' (events the one-time module derived
 * itself). The one-time module already captures native WooCommerce events with richer logic (guest buyers,
 * consent capture), so it only enrolls from the external sources. Email Agent Premium maps every event it
 * understands to its own event kinds. Callers must verify identity and provenance before dispatching.
 */
final class EmailVerifiedEvents
{
    public const ACTION = 'agency_marketing_verified_email_event';
    public const DAILY_JOB = 'agency_marketing_verified_events_daily';
    public const NOTIFY_POST_META = '_agency_email_notify_me';
    public const NOTIFY_USER_META = 'agency_email_notify_me';
    public const MAX_SUBSCRIBERS = 1000;

    /** Events a signed storefront bridge may send (same list as the Shopify engine). */
    public const STOREFRONT_EVENTS = ['customer.login', 'customer.created', 'customer.subscribed', 'cart.updated', 'checkout.started', 'order.placed', 'product.viewed'];
    /** Events trusted server sources (WooCommerce hooks, daily scans) may dispatch. */
    public const SERVER_EVENTS = [...self::STOREFRONT_EVENTS, 'fulfillment.shipped', 'customer.inactive', 'customer.unengaged', 'customer.birthday', 'inventory.back_in_stock'];
    public const LOOP_ITEM_FIELDS = ['title', 'variant_title', 'quantity', 'price', 'image_url', 'url'];

    /** @var array<string,true> per-request dedupe (user_register and woocommerce_created_customer both fire) */
    private static array $dispatched = [];

    public static function isSafeVariablePath(string $value): bool
    {
        if (!preg_match('/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/D', $value)) {
            return false;
        }
        return !array_intersect(explode('.', $value), ['__proto__', 'constructor', 'prototype']);
    }

    /** Shape check (port of the Shopify isWellFormedEmailEvent): WordPress user IDs instead of customer GIDs. */
    public static function isWellFormed(string $event, int $userId, string $subject, array $values, array $allowed): bool
    {
        if ($userId < 1 || !in_array($event, $allowed, true) || !preg_match('/^[a-zA-Z0-9:_-]{1,200}$/D', $subject)) {
            return false;
        }
        if (in_array($event, ['customer.login', 'customer.created', 'customer.subscribed'], true) && $subject !== 'customer:' . $userId) {
            return false;
        }
        if (in_array($event, ['customer.inactive', 'customer.unengaged', 'customer.birthday'], true) && !str_starts_with($subject, 'customer:' . $userId . ':')) {
            return false;
        }
        if (count($values) > 40) {
            return false;
        }
        $scope = explode('.', $event)[0];
        foreach ($values as $key => $value) {
            if (!is_string($key) || !self::isSafeVariablePath($key) || !str_starts_with($key, $scope . '.')) {
                return false;
            }
            if ($key === $scope . '.line_items') {
                if (!is_array($value) || !array_is_list($value) || count($value) > 50) {
                    return false;
                }
                foreach ($value as $item) {
                    if (!is_array($item) || array_is_list($item) && $item !== []) {
                        return false;
                    }
                    foreach ($item as $field => $v) {
                        if (!in_array($field, self::LOOP_ITEM_FIELDS, true) || !is_string($v) || strlen($v) > 2000) {
                            return false;
                        }
                    }
                }
            } elseif (!is_string($value) || strlen($value) > 2000) {
                return false;
            }
        }
        return true;
    }

    /** Fire the tier-neutral action once per request for a well-formed event. Returns false when rejected or repeated. */
    public static function dispatch(string $event, int $userId, string $subject, array $values = [], string $source = 'woocommerce'): bool
    {
        if (!self::isWellFormed($event, $userId, $subject, $values, self::SERVER_EVENTS)) {
            return false;
        }
        $key = $event . '|' . $userId . '|' . $subject . '|' . $source;
        if (isset(self::$dispatched[$key])) {
            return false;
        }
        self::$dispatched[$key] = true;
        if (function_exists('do_action')) {
            do_action(self::ACTION, $event, $userId, $subject, $values, ['source' => $source]);
        }
        return true;
    }

    /** Native WooCommerce/WordPress sources, registered in every tier. Call on plugins_loaded. */
    public static function registerNativeSources(): void
    {
        add_action('woocommerce_checkout_order_processed', [self::class, 'dispatchOrderPlacedById']);
        add_action('woocommerce_store_api_checkout_order_processed', [self::class, 'dispatchOrderPlaced']);
        // Orders created outside checkout (admin, REST) still count once they are paid; same subject, so no double count.
        add_action('woocommerce_payment_complete', [self::class, 'dispatchOrderPlacedById']);
        add_action('woocommerce_order_status_completed', [self::class, 'dispatchOrderShipped']);
        add_action('user_register', [self::class, 'dispatchCustomerCreated']);
        add_action('woocommerce_created_customer', [self::class, 'dispatchCustomerCreated']);
        add_action('agency_email_automation_event', [self::class, 'dispatchFromLegacyCustomEvent'], 10, 4);
        if ((string) apply_filters('agency_email_storefront_signal_capture_owner', '') !== '') {
            return; // The one-time module consumes back-in-stock lists and derives birthdays itself.
        }
        add_action('woocommerce_product_set_stock_status', [self::class, 'dispatchBackInStock'], 10, 3);
        add_action('woocommerce_variation_set_stock_status', [self::class, 'dispatchBackInStock'], 10, 3);
        add_action(self::DAILY_JOB, [self::class, 'dispatchBirthdays']);
        add_action('init', static function (): void {
            if (!wp_next_scheduled(self::DAILY_JOB)) {
                wp_schedule_event(time() + 300, 'daily', self::DAILY_JOB);
            }
        });
    }

    public static function dispatchOrderPlacedById(int $orderId): void
    {
        self::dispatchOrderPlaced(function_exists('wc_get_order') ? wc_get_order($orderId) : null);
    }

    /** Registered customers only: guest buyers have no user ID for the email tiers to attach the event to. */
    public static function dispatchOrderPlaced(mixed $order): void
    {
        if (is_object($order) && method_exists($order, 'get_customer_id') && ($userId = (int) $order->get_customer_id())) {
            self::dispatch('order.placed', $userId, 'order:' . (int) $order->get_id(), ['order.id' => (string) (int) $order->get_id()]);
        }
    }

    public static function dispatchOrderShipped(int $orderId): void
    {
        $order = function_exists('wc_get_order') ? wc_get_order($orderId) : null;
        if (is_object($order) && ($userId = (int) $order->get_customer_id())) {
            self::dispatch('fulfillment.shipped', $userId, 'fulfillment:order-' . $orderId, ['fulfillment.order_id' => (string) $orderId]);
        }
    }

    public static function dispatchCustomerCreated(int $userId): void
    {
        self::dispatch('customer.created', $userId, 'customer:' . $userId);
    }

    /** The older custom action keeps working in every tier: only for the signed-in customer, as before. */
    public static function dispatchFromLegacyCustomEvent(string $event, int $userId, string $subject, array $values = []): void
    {
        if ($userId && get_current_user_id() === $userId && in_array($event, ['customer.created', 'customer.subscribed', 'order.placed'], true)) {
            self::dispatch($event, $userId, $subject, $values, 'custom-hook');
        }
    }

    /** Signed-in (or signature-verified) customer asks to hear when a product is back. Same storage in every tier. */
    public static function subscribeToBackInStock(int $userId, int $productId, ?int $now = null): array
    {
        $product = $userId && $productId && function_exists('wc_get_product') ? wc_get_product($productId) : null;
        if (!$product) {
            return ['subscribed' => false, 'reason' => 'unknown_product'];
        }
        if ($product->is_in_stock()) {
            return ['subscribed' => false, 'reason' => 'in_stock'];
        }
        $subscribers = get_post_meta($productId, self::NOTIFY_POST_META, true);
        $subscribers = is_array($subscribers) ? $subscribers : [];
        if (!in_array($userId, $subscribers, true)) {
            if (count($subscribers) >= self::MAX_SUBSCRIBERS) {
                return ['subscribed' => false, 'reason' => 'full'];
            }
            $subscribers[] = $userId;
            update_post_meta($productId, self::NOTIFY_POST_META, $subscribers);
        }
        $mine = get_user_meta($userId, self::NOTIFY_USER_META, true);
        $mine = is_array($mine) ? $mine : [];
        $mine[$productId] ??= ['id' => wp_generate_uuid4(), 'at' => $now ?? time()];
        update_user_meta($userId, self::NOTIFY_USER_META, array_slice($mine, -50, null, true));
        return ['subscribed' => true];
    }

    /**
     * Take (and clear) a product's back-in-stock list.
     * @return list<array{0:int,1:array{id:string,at:int}}> [userId, subscription]
     */
    public static function consumeBackInStockSubscriptions(int $productId): array
    {
        $subscribers = get_post_meta($productId, self::NOTIFY_POST_META, true);
        if (!is_array($subscribers) || !$subscribers) {
            return [];
        }
        delete_post_meta($productId, self::NOTIFY_POST_META);
        $out = [];
        foreach (array_slice($subscribers, 0, self::MAX_SUBSCRIBERS) as $userId) {
            $mine = get_user_meta((int) $userId, self::NOTIFY_USER_META, true);
            $subscription = is_array($mine) ? ($mine[$productId] ?? null) : null;
            if (!is_array($subscription) || empty($subscription['id'])) {
                continue;
            }
            unset($mine[$productId]);
            update_user_meta((int) $userId, self::NOTIFY_USER_META, $mine);
            $out[] = [(int) $userId, $subscription];
        }
        return $out;
    }

    public static function dispatchBackInStock($productId, $status = '', $product = null): void
    {
        if ($status !== 'instock') {
            return;
        }
        $productId = (int) $productId;
        $product = is_object($product) ? $product : (function_exists('wc_get_product') ? wc_get_product($productId) : null);
        if (!$product) {
            return;
        }
        foreach (self::consumeBackInStockSubscriptions($productId) as [$userId, $subscription]) {
            self::dispatch('inventory.back_in_stock', $userId, 'inventory:' . $subscription['id'], self::inventoryValues($productId, $product));
        }
    }

    /** @return array<string,string> */
    public static function inventoryValues(int $productId, object $product): array
    {
        $values = ['inventory.product_id' => (string) $productId];
        if (method_exists($product, 'get_name')) {
            $values['inventory.product_title'] = substr((string) $product->get_name(), 0, 2000);
        }
        if (method_exists($product, 'get_permalink')) {
            $values['inventory.product_url'] = substr((string) $product->get_permalink(), 0, 2000);
        }
        return $values;
    }

    /** Daily birthday scan for sites without the one-time module (it derives birthdays itself). */
    public static function dispatchBirthdays(?int $now = null): int
    {
        if (!function_exists('get_users')) {
            return 0;
        }
        $timezone = function_exists('agency_agents_setting') ? (string) agency_agents_setting('email-automation', 'timezone', '') : '';
        $timezone = $timezone !== '' ? $timezone : (function_exists('wp_timezone_string') ? (string) wp_timezone_string() : 'UTC');
        try {
            $zone = new \DateTimeZone($timezone);
        } catch (\Throwable) {
            $zone = new \DateTimeZone('UTC');
        }
        $today = (new \DateTimeImmutable('@' . ($now ?? time())))->setTimezone($zone);
        $year = (int) $today->format('Y');
        $days = [$today->format('m-d')];
        if ($today->format('m-d') === '02-28' && !checkdate(2, 29, $year)) {
            $days[] = '02-29';
        }
        $sent = 0;
        foreach ($days as $md) {
            foreach (get_users(['meta_key' => 'birth_date', 'meta_value' => '-' . $md, 'meta_compare' => 'LIKE', 'number' => 500, 'fields' => 'ID']) as $found) {
                $userId = is_object($found) ? (int) $found->ID : (int) $found;
                $birth = (string) get_user_meta((int) $userId, 'birth_date', true);
                if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $birth, $m) && checkdate((int) $m[2], (int) $m[3], (int) $m[1]) && "$m[2]-$m[3]" === $md
                    && self::dispatch('customer.birthday', (int) $userId, 'customer:' . $userId . ':' . $year, ['customer.birth_date' => $birth])) {
                    $sent++;
                }
            }
        }
        return $sent;
    }
}
