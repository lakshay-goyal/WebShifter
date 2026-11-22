<?php
declare(strict_types=1);
namespace Agency\Modules\WhatsAppAgentPremium;
interface PremiumVerifiedCustomerLinkReader { public function findRecordById(string $id): ?array; }
interface PremiumConversationEvidenceReader extends PremiumVerifiedCustomerLinkReader { public function listRecords(string $kind, ?string $parent, int $limit, int $offset, bool $oldest): array; }

/** Adapt existing repositories without widening the evidence reader to include writes. */
final class PremiumReadOnlyRecordAdapter implements PremiumConversationEvidenceReader
{
    public function __construct(private readonly object $repository) {}
    public function findRecordById(string $id): ?array { return $this->repository->findRecordById($id); }
    public function listRecords(string $kind, ?string $parent, int $limit, int $offset, bool $oldest): array { return $this->repository->listRecords($kind, $parent, $limit, $offset, $oldest); }
}

/** Export bounded pages of retained evidence with consent and verified account-code links. */
final class PremiumStoreEvidenceFeed
{
    public function __construct(private readonly PremiumConversationEvidenceReader $conversations, private readonly PremiumVerifiedCustomerLinkReader $marketing) {}

    public static function readFeedCursor(?string $cursor): array
    {
        if ($cursor === null || $cursor === '') { return [0, 0]; }
        if (!preg_match('/^\d{1,2}:\d{1,7}$/D', $cursor)) { throw new \InvalidArgumentException('Invalid feed cursor'); }
        [$phase, $offset] = array_map('intval', explode(':', $cursor));
        if ($phase > 8 || $offset > 1000000 || $offset % 100 !== 0) { throw new \InvalidArgumentException('Invalid feed cursor range'); }
        return [$phase, $offset];
    }

    public function collectEvidencePage(string $tenantId, ?string $cursor): array
    {
        [$phase, $offset] = self::readFeedCursor($cursor);
        $fields = json_decode(file_get_contents(__DIR__ . '/../premium-feed-record-fields.json'), true, 32, JSON_THROW_ON_ERROR);
        $kinds = array_keys($fields);
        $account = $this->conversations->findRecordById('connection');
        if (empty($account['accountKey'])) { throw new \RuntimeException('Connect the matching WhatsApp account first'); }
        $records = $products = $orders = [];
        if ($phase < count($kinds)) {
            $kind = $kinds[$phase];
            $rows = $this->conversations->listRecords($kind, null, 100, $offset, true);
            foreach ($rows as $row) {
                $value = array_intersect_key($row['value'], array_flip($fields[$kind]));
                if ($kind === 'conversation') {
                    $link = $this->marketing->findRecordById($row['id']);
                    if (($link['method'] ?? '') === 'account_code') {
                        $value['verified_customer_id'] = (string) $link['customerId'];
                        if (class_exists('WC_Customer') && ctype_digit((string) $link['customerId']) && ($customer = new \WC_Customer((int) $link['customerId'])) && $customer->get_id()) {
                            $normalizePhone = static fn ($phone) => preg_replace('/\D/', '', $phone);
                            if ($normalizePhone($customer->get_billing_phone()) === $normalizePhone((string) ($value['phone'] ?? '')) && $normalizePhone($customer->get_billing_phone()) !== '') { $value['country'] = $customer->get_billing_country() ?: null; }
                        }
                    }
                }
                $records[] = ['id' => $row['id'], 'kind' => $kind, 'parent' => $row['parent'], 'value' => (object) $value];
            }
            $count = count($rows);
        } elseif ($phase === 7) {
            $rows = function_exists('wc_get_products') ? wc_get_products(['status' => 'publish', 'limit' => 100, 'offset' => $offset, 'orderby' => 'ID', 'order' => 'ASC']) : [];
            foreach ($rows as $product) {
                $price = $product->get_price();
                if ($price === '') { continue; }
                $products[] = ['id' => (string) $product->get_id(), 'title' => $product->get_name(), 'price' => (string) $price, 'currency' => get_woocommerce_currency(), 'available' => $product->is_purchasable() && $product->is_in_stock(), 'url' => $product->get_permalink(), 'facts' => (object) ['product_type' => $product->get_type()]];
            }
            $count = count($rows);
        } else {
            $rows = function_exists('wc_get_orders') ? wc_get_orders(['limit' => 100, 'offset' => $offset, 'orderby' => 'ID', 'order' => 'ASC', 'type' => 'shop_order']) : [];
            foreach ($rows as $order) {
                $date = $order->get_date_created();
                if (!$date) { continue; }
                $orders[] = ['id' => (string) $order->get_id(), 'customer_id' => $order->get_customer_id() ? (string) $order->get_customer_id() : 'guest-order:' . $order->get_id(), 'created_at' => gmdate('c', $date->getTimestamp()), 'total' => (string) $order->get_total(), 'refunded' => (string) $order->get_total_refunded(), 'currency' => $order->get_currency(), 'product_ids' => array_values(array_unique(array_map(static fn ($item) => (string) $item->get_product_id(), $order->get_items()))), 'status' => $order->is_paid() ? 'paid' : $order->get_status()];
            }
            $count = count($rows);
        }
        $next = $count === 100 ? $phase . ':' . ($offset + 100) : ($phase < 8 ? ($phase + 1) . ':0' : null);
        return ['commerce_available' => function_exists('wc_get_products') && function_exists('wc_get_orders'), 'version' => 1, 'tenant_id' => $tenantId, 'account_key' => $account['accountKey'], 'collected_at' => gmdate('c'), 'records' => $records, 'products' => $products, 'orders' => $orders, 'next_cursor' => $next];
    }
}
