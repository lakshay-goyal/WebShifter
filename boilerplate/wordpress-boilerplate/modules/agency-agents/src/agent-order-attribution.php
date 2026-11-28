<?php

declare(strict_types=1);

namespace Agency\Agents;

/**
 * One order_attributed event per WooCommerce order, credited last-touch within 7 days:
 *  1. the landing URL recorded by WooCommerce Order Attribution (_wc_order_attribution_session_entry) or the
 *     order's own landing meta carries amid=<message id> → the email that was clicked;
 *  2. utm_source=agency&utm_medium=email in the attribution data → email (no message id);
 *     utm_source=pinterest → pinterest;
 *  3. otherwise the order's customer (user id, billing email, billing phone) clicked an email or chatted on
 *     WhatsApp within 7 days before the order → the most recent touching channel.
 * Revenue is the order total in the order currency.
 */
final class AgentOrderAttribution
{
    public const WINDOW_SECONDS = 7 * 86400;
    private const TOUCH_TYPES = ['clicked', 'message_in', 'choice_selected', 'pin_click'];

    public function __construct(private readonly AgentEventStore $store, private readonly string $tenant)
    {
    }

    public static function forSite(): self
    {
        return new self(AgentEventRecorder::store(), AgentEventRecorder::tenant());
    }

    public static function register(): void
    {
        foreach (['woocommerce_order_status_processing', 'woocommerce_order_status_completed', 'woocommerce_payment_complete'] as $hook) {
            add_action($hook, [self::class, 'handleOrder'], 30, 1);
        }
    }

    public static function handleOrder($orderId): void
    {
        try {
            $order = function_exists('wc_get_order') ? wc_get_order((int) $orderId) : null;
            if ($order) {
                self::forSite()->attribute(self::orderFacts($order));
            }
        } catch (\Throwable) {
            // Attribution never blocks order processing.
        }
    }

    /** Facts read from a WooCommerce order (kept separate so tests and other platforms can supply them). */
    public static function orderFacts(object $order): array
    {
        $meta = static fn (string $key): string => method_exists($order, 'get_meta') ? (string) $order->get_meta($key, true) : '';
        $created = method_exists($order, 'get_date_created') ? $order->get_date_created() : null;
        return [
            'order_id' => (string) $order->get_id(),
            'total' => (float) $order->get_total(),
            'currency' => method_exists($order, 'get_currency') ? (string) $order->get_currency() : '',
            'created_at' => is_object($created) && method_exists($created, 'getTimestamp') ? (int) $created->getTimestamp() : time(),
            'user_id' => (int) $order->get_customer_id(),
            'email' => method_exists($order, 'get_billing_email') ? (string) $order->get_billing_email() : '',
            'phone' => method_exists($order, 'get_billing_phone') ? (string) $order->get_billing_phone() : '',
            'landing' => $meta('_wc_order_attribution_session_entry') ?: $meta('_agency_landing_url'),
            'utm_source' => strtolower($meta('_wc_order_attribution_utm_source')),
            'utm_medium' => strtolower($meta('_wc_order_attribution_utm_medium')),
            'utm_campaign' => $meta('_wc_order_attribution_utm_campaign'),
            'utm_content' => $meta('_wc_order_attribution_utm_content'),
        ];
    }

    /** @return array|null the recorded attribution, or null when no agent touched the order */
    public function attribute(array $facts): ?array
    {
        $orderId = (string) ($facts['order_id'] ?? '');
        if ($orderId === '' || $this->store->find($this->tenant, 'order_attributed:' . $orderId)) {
            return null;
        }
        $at = (int) ($facts['created_at'] ?? time());
        $refs = array_values(array_filter([
            !empty($facts['user_id']) ? AgentEventRecorder::customerRef((int) $facts['user_id'], $this->tenant) : null,
            !empty($facts['email']) ? AgentEventRecorder::customerRef(['email' => $facts['email']], $this->tenant) : null,
            !empty($facts['phone']) ? AgentEventRecorder::customerRef(['phone' => $facts['phone']], $this->tenant) : null,
        ]));
        $credit = null;
        $query = [];
        if (is_string($facts['landing'] ?? null) && $facts['landing'] !== '') {
            parse_str((string) parse_url($facts['landing'], PHP_URL_QUERY), $query);
        }
        $amid = is_string($query['amid'] ?? null) && preg_match('/^[a-f0-9]{64}$/D', $query['amid']) ? $query['amid'] : '';
        if ($amid !== '') {
            $sent = $this->store->find($this->tenant, 'email:sent:' . $amid);
            $sentAt = $sent ? (int) strtotime($sent['occurred_at']) : 0;
            if ($sent && $sentAt >= $at - self::WINDOW_SECONDS && $sentAt <= $at + 60) {
                $credit = ['agent' => 'email', 'method' => 'amid', 'workflow_id' => $sent['workflow_id'], 'step_id' => $sent['step_id'], 'package_rev' => $sent['package_rev'], 'customer_ref' => $sent['customer_ref'], 'message_id' => $amid];
            }
        }
        $source = strtolower((string) ($query['utm_source'] ?? ($facts['utm_source'] ?? '')));
        $medium = strtolower((string) ($query['utm_medium'] ?? ($facts['utm_medium'] ?? '')));
        if (!$credit && $source === 'agency' && $medium === 'email') {
            $credit = ['agent' => 'email', 'method' => 'utm', 'workflow_id' => (string) ($query['utm_campaign'] ?? ($facts['utm_campaign'] ?? '')) ?: null, 'step_id' => (string) ($query['utm_content'] ?? ($facts['utm_content'] ?? '')) ?: null];
        }
        if (!$credit && $source === 'pinterest') {
            $credit = ['agent' => 'pinterest', 'method' => 'utm'];
        }
        if (!$credit && $refs) {
            $touches = $this->store->query(['tenant' => $this->tenant, 'customer_refs' => $refs, 'types' => self::TOUCH_TYPES, 'from' => gmdate('Y-m-d H:i:s', $at - self::WINDOW_SECONDS), 'to' => gmdate('Y-m-d H:i:s', $at + 1)], 1, 0, true);
            if ($touches) {
                $t = $touches[0];
                $credit = ['agent' => $t['agent'], 'method' => 'last_touch', 'workflow_id' => $t['workflow_id'], 'step_id' => $t['step_id'], 'package_rev' => $t['package_rev'], 'customer_ref' => $t['customer_ref'], 'touch' => $t['type']];
            }
        }
        if (!$credit) {
            return null;
        }
        $event = [
            'id' => 'order_attributed:' . $orderId,
            'tenant' => $this->tenant,
            'agent' => $credit['agent'],
            'type' => 'order_attributed',
            'package_rev' => $credit['package_rev'] ?? null,
            'workflow_id' => $credit['workflow_id'] ?? null,
            'step_id' => $credit['step_id'] ?? null,
            'customer_ref' => $credit['customer_ref'] ?? ($refs[0] ?? null),
            'order_id' => $orderId,
            'revenue' => (float) ($facts['total'] ?? 0),
            'currency' => (string) ($facts['currency'] ?? ''),
            'attrs' => array_filter(['method' => $credit['method'], 'message_id' => $credit['message_id'] ?? null, 'touch' => $credit['touch'] ?? null]),
            'occurred_at' => $at,
        ];
        $row = AgentEventRecorder::normalize($event);
        if ($row && $this->store->insert($row)) {
            return $row;
        }
        return null;
    }
}
