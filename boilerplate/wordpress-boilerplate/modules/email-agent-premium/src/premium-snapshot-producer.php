<?php

declare(strict_types=1);
namespace Agency\Modules\EmailAgentPremium;

require_once __DIR__.'/../../marketing-data/src/marketing-history-record-repository.php';
require_once __DIR__.'/../../marketing-data/src/email-customer-signals.php';
use Agency\Modules\MarketingData\EmailCustomerSignals;
use Agency\Modules\MarketingData\MarketingHistoryRecordStorage;

interface PremiumCommerceSource
{
    public function customers(int $limit): array;
    public function products(int $limit): array;
    public function orders(int $from, int $until, int $limit): array;
}

final class WordPressWooPremiumCommerceSource implements PremiumCommerceSource
{
    public function customers(int $limit): array
    {
        $users = get_users(['number' => $limit + 1, 'orderby' => 'ID', 'order' => 'ASC']);
        if (count($users) > $limit) { throw new \LengthException('Customer feed cap exceeded. Increase cap or use a paginated source.'); }
        $result = [];
        foreach ($users as $user) {
            $consent = EmailCustomerSignals::marketingConsent((int)$user->ID);
            $stamp = EmailCustomerSignals::consentUpdatedAt((int)$user->ID);
            $traits = [];
            if (get_user_meta($user->ID, 'agency_email_premium_b2b', true) === 'yes') { $traits['b2b'] = true; }
            $cycle = (int)get_user_meta($user->ID, 'agency_email_premium_reorder_days', true);
            if ($cycle > 0) { $traits['reorder_days'] = $cycle; }
            $item = ['id' => (string)$user->ID, 'email' => $user->user_email ?: null,
                'first_name' => (string)$user->first_name, 'marketing_consent' => $consent === 'yes' ? true : ($consent === 'no' ? false : null),
                'suppressed' => EmailCustomerSignals::isSuppressed((int)$user->ID),
                'traits' => $traits === [] ? (object)[] : $traits];
            if ($stamp > 0) { $item['consent_updated_at'] = gmdate('Y-m-d\TH:i:s\Z', $stamp); }
            $result[] = $item;
        }
        return $result;
    }
    public function products(int $limit): array
    {
        if (!function_exists('wc_get_products')) { throw new \RuntimeException('WooCommerce products unavailable.'); }
        $parents = wc_get_products(['limit' => $limit + 1, 'status' => 'publish', 'orderby' => 'ID', 'order' => 'ASC']);
        if (count($parents) > $limit) { throw new \LengthException('Product feed cap exceeded.'); }
        $catalog = [];
        foreach ($parents as $parent) {
            $items = $parent->is_type('variable') ? array_map('wc_get_product', $parent->get_children()) : [$parent];
            foreach ($items as $product) {
                if (!$product) { continue; }
                if (count($catalog) >= $limit) { throw new \LengthException('Variant feed cap exceeded.'); }
                $price = (string)$product->get_price();
                if (!preg_match('/^\d+(?:\.\d+)?$/D', $price)) { continue; }
                $quantity = $product->get_stock_quantity();
                $categories = wp_get_post_terms($parent->get_id(), 'product_cat', ['fields' => 'names']);
                $item = ['id' => (string)$product->get_id(), 'title' => (string)$product->get_name(),
                    'url' => (string)$product->get_permalink(), 'price' => $price, 'currency' => (string)get_woocommerce_currency(),
                    'inventory' => $quantity === null ? null : max(0, (int)$quantity),
                    'available' => $product->is_purchasable() && $product->is_in_stock(),
                    'categories' => is_array($categories) ? array_values($categories) : []];
                $replenishment = (int)$product->get_meta('agency_email_premium_replenishment_days', true);
                if ($replenishment > 0) { $item['replenishment_days'] = $replenishment; }
                $catalog[] = $item;
            }
        }
        return $catalog;
    }
    public function orders(int $from, int $until, int $limit): array
    {
        if (!function_exists('wc_get_orders')) { throw new \RuntimeException('WooCommerce orders unavailable.'); }
        $orders = wc_get_orders(['limit' => $limit + 1, 'date_created' => $from.'...'.($until - 1),
            'orderby' => 'ID', 'order' => 'ASC', 'type' => 'shop_order']);
        if (count($orders) > $limit) { throw new \LengthException('Order feed cap exceeded.'); }
        $result = [];
        foreach ($orders as $order) {
            $date = $order->get_date_created();
            if (!$date) { continue; }
            $at = $date->getTimestamp();
            if ($at < $from || $at >= $until) { continue; }
            $ids = [];
            foreach ($order->get_items() as $line) { $ids[] = (string)($line->get_variation_id() ?: $line->get_product_id()); }
            $status = (string)$order->get_status();
            $result[] = ['id' => (string)$order->get_id(), 'customer_id' => (string)$order->get_customer_id(),
                'occurred_at' => gmdate('Y-m-d\TH:i:s\Z', $at), 'total' => (string)$order->get_total(),
                'refunded' => (string)$order->get_total_refunded(), 'discount' => (string)$order->get_discount_total(),
                'currency' => (string)$order->get_currency(), 'product_ids' => array_values(array_unique($ids)),
                'status' => $order->is_paid() || in_array($status, ['completed','processing','refunded'], true) ? 'paid' : $status];
        }
        return $result;
    }
}

final class PremiumSnapshotProducer
{
    public function __construct(private readonly PremiumConnection $connection,
        private readonly MarketingHistoryRecordStorage $records, private readonly PremiumCommerceSource $commerce,
        private readonly int $historyDays = 180, private readonly string $trackingState = 'unknown') {}

    private function allRecords(string $kind): array
    {
        $all = [];
        for ($offset = 0;; $offset += 1000) {
            $rows = $this->records->listRecords($kind, null, 1000, $offset);
            array_push($all, ...$rows);
            if (count($all) > $this->connection->recordLimit) { throw new \LengthException('Marketing feed cap exceeded.'); }
            if (count($rows) < 1000) { return $all; }
        }
    }
    public function collect(?int $now = null): array
    {
        $now ??= time(); $from = $now - max(14, min(3650, $this->historyDays)) * 86400;
        $snapshot = ['tenant_id' => $this->connection->tenantId, 'collected_at' => gmdate('Y-m-d\TH:i:s\Z', $now),
            'customers' => $this->commerce->customers($this->connection->recordLimit),
            'products' => $this->commerce->products($this->connection->recordLimit),
            'orders' => $this->commerce->orders($from, $now, $this->connection->recordLimit),
            'messages' => [], 'events' => [], 'workflows' => [],
            'coverage' => ['customers' => true,'products' => true,'orders' => true,
                'messages' => $this->connection->completeEmailLedger, 'events' => $this->trackingState === 'enabled', 'workflows' => false],
            'warnings' => ['History is limited to the configured retained window. Guest orders have customer ID 0 and cannot establish a marketing audience.',
                'Unmanaged stock quantities remain unknown; those products are not eligible for inventory-verified recommendations.'],
            'source' => 'wordpress-email_agent_premium'];
        $messages = [];
        $unknownClassification = false;
        foreach ($this->allRecords('email') as $row) {
            $m = $row['value'];
            if (($m['origin'] ?? '') === 'email_agent_premium') { continue; }
            $sent = isset($m['sentAt']) ? (int)floor($m['sentAt']/1000) : null;
            if ($sent === null || $sent < $from || $sent >= $now) { continue; }
            $id = 'wordpress-email:'.$m['id'];
            $messages[$m['id']] = ['id' => $id, 'customer_id' => (string)$m['customerId'],
                'campaign_id' => (string)$m['workflowId'], 'sent_at' => gmdate('Y-m-d\TH:i:s\Z', $sent),
                'category' => ($m['legalClass'] ?? '') === 'transactional' ? 'transactional' : 'marketing',
                'workflow_id' => (string)$m['workflowId'], 'template_version' => (string)$m['revision'],
                'provider_id' => $m['providerId'] ?? null];
            if (!isset($m['legalClass'])) { $unknownClassification = true; }
        }
        $snapshot['messages'] = array_values($messages);
        $kinds = ['accepted','sent','delivered','delayed','failed','bounced','complained','opened','clicked','unsubscribed'];
        foreach ($this->allRecords('event') as $row) {
            $e = $row['value'];
            $e['type'] = ['delivery_delayed' => 'delayed', 'suppressed' => 'unsubscribed'][$e['type'] ?? ''] ?? ($e['type'] ?? '');
            $original = (string)($e['messageId'] ?? $row['parent'] ?? '');
            if (!isset($messages[$original]) || !in_array($e['type'] ?? '', $kinds, true)) { continue; }
            $at = (int)floor(($e['at'] ?? 0)/1000);
            if ($at < $from || $at >= $now) { continue; }
            $snapshot['events'][] = ['id' => 'wordpress-email-event:'.(string)$e['id'], 'kind' => $e['type'],
                'occurred_at' => gmdate('Y-m-d\TH:i:s\Z', $at), 'customer_id' => $messages[$original]['customer_id'],
                'message_id' => $messages[$original]['id'], 'campaign_id' => $messages[$original]['campaign_id'],
                'source' => 'wordpress-email', 'properties' => (object)[]];
        }
        foreach ($this->allRecords('premium-event') as $row) {
            $event = $row['value']; $stamp = strtotime((string)$event['occurred_at']);
            if ($stamp !== false && $stamp >= $from && $stamp < $now) { $snapshot['events'][] = $event; }
        }
        foreach ($snapshot['customers'] as $customer) {
            $activity = EmailCustomerSignals::latestActivity((int)$customer['id']);
            $delay = EmailCustomerSignals::inactivityDelaySeconds();
            if (is_array($activity) && (int)($activity['count'] ?? 0) > 0
                && ($at = (int)($activity['time'] ?? 0) + max(1, $delay)) < $now && $at >= $from
                && EmailCustomerSignals::lastOrderedAt((int)$customer['id']) < (int)$activity['time']) {
                $scope = ($activity['scope'] ?? 'cart') === 'checkout' ? 'checkout' : 'cart';
                $snapshot['events'][] = ['id' => 'wordpress-abandonment:'.hash('sha256', $customer['id'].':'.$activity['token']),
                    'kind' => $scope.'.abandoned', 'occurred_at' => gmdate('Y-m-d\TH:i:s\Z', $at),
                    'customer_id' => $customer['id'], 'source' => 'wordpress-verified-activity',
                    'properties' => ['line_items_count' => (int)$activity['count']]];
            }
        }
        if (count($snapshot['events']) > $this->connection->recordLimit) { throw new \LengthException('Event feed cap exceeded.'); }
        if (!$this->connection->completeEmailLedger) { $snapshot['warnings'][] = 'Complete cross-system marketing send-ledger coverage has not been confirmed; frequency-dependent sending remains blocked.'; }
        if ($this->trackingState !== 'enabled') { $snapshot['warnings'][] = 'Provider engagement tracking is not confirmed enabled.'; }
        if ($unknownClassification) { $snapshot['warnings'][] = 'Historical messages lacking legal classification are conservatively counted as marketing.'; }
        return $snapshot;
    }
}
