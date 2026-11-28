<?php

/** WordPress-free checks for runtime settings, business hours, the WooCommerce order adapter, the worker lease and the settings form. */
declare(strict_types=1);

namespace {
    $GLOBALS['wa_test_orders'] = [];
    function wc_get_order(int $id)
    {
        return $GLOBALS['wa_test_orders'][$id] ?? false;
    }
    function wc_get_orders(array $query): array
    {
        return array_values(array_filter($GLOBALS['wa_test_orders'], static fn ($o) => ($query['meta_key'] ?? '') === '_order_number' && $o->meta['_order_number'] === $query['meta_value']));
    }
    function wc_get_order_status_name(string $status): string
    {
        return ucfirst($status);
    }
    function esc_textarea(string $text): string
    {
        return htmlspecialchars($text);
    }
}

namespace Agency\Modules\WhatsAppAutomation\Tests {
    require_once __DIR__ . '/../src/whatsapp-chatbot-workflow-engine.php';
    require_once __DIR__ . '/../src/woocommerce-order-status-lookup.php';
    require_once __DIR__ . '/../src/whatsapp-conversation-record-repository.php';
    require_once __DIR__ . '/../src/whatsapp-cloud-api-client.php';
    require_once __DIR__ . '/../src/whatsapp-workflow-and-inbox-dashboard.php';

    use Agency\Modules\WhatsAppAutomation\WhatsAppChatbotWorkflowEngine as Engine;
    use Agency\Modules\WhatsAppAutomation\WooCommerceOrderStatusLookup as Woo;
    use Agency\Modules\WhatsAppAutomation\WhatsAppConversationRecordRepository as Repository;
    use Agency\Modules\WhatsAppAutomation\WhatsAppSupportDashboardController as Dashboard;

    $count = 0;
    $check = static function (bool $condition, string $message) use (&$count): void {
        $count++;
        if (!$condition) {
            throw new \RuntimeException($message);
        }
    };
    $rejects = static function (callable $fn, string $message) use ($check): void {
        try {
            $fn();
            $check(false, $message);
        } catch (\InvalidArgumentException) {
            $check(true, $message);
        }
    };

    // Settings normalizer.
    $defaults = Engine::normalizeWhatsAppRuntimeSettings([]);
    $check($defaults['session_timeout_minutes'] === 60 && $defaults['start_keywords'] === ['start'] && $defaults['business_hours'] === null && $defaults['order_lookup_enabled'] === false, 'Defaults follow the runtime profile');
    $rejects(fn () => Engine::normalizeWhatsAppRuntimeSettings(['session_timeout_minutes' => 3]), 'Timeout below 5 rejected');
    $rejects(fn () => Engine::normalizeWhatsAppRuntimeSettings(['business_hours' => ['timezone' => 'Mars/Base', 'weekly' => []]]), 'Unknown timezone rejected');
    $rejects(fn () => Engine::normalizeWhatsAppRuntimeSettings(['business_hours' => ['timezone' => 'UTC', 'weekly' => ['mon' => [['18:00', '09:00']]]]]), 'Overnight range rejected');
    $rejects(fn () => Engine::normalizeWhatsAppRuntimeSettings(['stop_confirmation' => 'Bye {{name}}']), 'STOP copy with braces rejected');
    $rejects(fn () => Engine::normalizeWhatsAppRuntimeSettings(['start_keywords' => []]), 'Empty START keywords rejected');
    $normalized = Engine::normalizeWhatsAppRuntimeSettings(['business_hours' => ['timezone' => 'Asia/Kolkata', 'weekly' => ['fri' => [['09:00', '13:00']], 'mon' => [['09:00', '24:00']]]], 'store_name' => '  Shop ']);
    $check(array_keys($normalized['business_hours']['weekly']) === ['mon', 'fri'] && $normalized['store_name'] === 'Shop', 'Weekly days are ordered and text is trimmed');

    // Business hours: 2027-01-04 06:00 UTC is Monday 11:30 in Kolkata.
    $monday = 1799042400000;
    $hours = ['timezone' => 'Asia/Kolkata', 'weekly' => ['mon' => [['09:00', '18:00']]]];
    $check(Engine::isWithinWhatsAppBusinessHours($hours, $monday), 'Inside Monday hours');
    $check(!Engine::isWithinWhatsAppBusinessHours($hours, $monday + 8 * 3600000), 'Monday 19:30 is closed');
    $check(!Engine::isWithinWhatsAppBusinessHours(['timezone' => 'Asia/Kolkata', 'weekly' => ['mon' => [['11:30', '12:00']]]], $monday - 60000), 'Start boundary is inclusive');
    $check(!Engine::isWithinWhatsAppBusinessHours(['timezone' => 'Asia/Kolkata', 'weekly' => ['mon' => [['09:00', '11:30']]]], $monday), 'End boundary is exclusive');
    $check(Engine::isWithinWhatsAppBusinessHours(null, $monday), 'No hours means always open');

    // Locale and names.
    $check(Engine::resolveSupportedWhatsAppLocale(['en', 'hi'], 'hi-IN') === 'hi' && Engine::resolveSupportedWhatsAppLocale(['en', 'hi'], 'fr') === null, 'Locale resolution');
    $check(Engine::sanitizeWhatsAppCustomerFirstName(' Zoë <b>van</b> ') === 'Zoë', 'First name keeps letters of the first word only');

    // WooCommerce adapter.
    $check(Woo::phonesMatch('+91 98765-43210', '919876543210') && !Woo::phonesMatch('12345', '12345') && !Woo::phonesMatch('+1 555 000 1111', '15550002222'), 'Phone comparison uses the last 10 digits with a 7-digit minimum');
    $check(Woo::orderMatchesCustomer(['billing_phone' => '', 'billing_email' => 'A@Example.com'], '15550001111', 'a@example.com'), 'Email verification is case-insensitive');
    $check(!Woo::orderMatchesCustomer(['billing_phone' => '+1 555 000 2222', 'billing_email' => 'a@example.com'], '15550001111'), 'Neither phone nor email matches');
    $check(Woo::describeFulfillment('completed', 'Completed') === 'fulfilled' && Woo::describeFulfillment('on-hold', 'On hold') === 'unfulfilled' && Woo::describeFulfillment('refunded', 'Refunded') === 'Refunded', 'Fulfilment mapping');
    $order = new class {
        public array $meta = ['_order_number' => 'NS-77', '_wc_shipment_tracking_items' => [['custom_tracking_link' => 'https://track.example/77']]];
        public function get_status(): string { return 'completed'; }
        public function get_billing_phone(): string { return '+1 (555) 000-1111'; }
        public function get_shipping_phone(): string { return ''; }
        public function get_billing_email(): string { return 'buyer@example.com'; }
        public function get_order_number(): string { return '1001'; }
        public function get_meta(string $key, bool $single) { return $this->meta[$key] ?? ''; }
        public function get_view_order_url(): string { return 'https://shop.example/my-account/view-order/1001'; }
    };
    $GLOBALS['wa_test_orders'] = [1001 => $order];
    $found = Woo::lookUpOrderStatus(['order_number' => '#1001'], '15550001111');
    $check($found['outcome'] === 'found' && $found['values'] === ['order.number' => '#1001', 'order.status' => 'Completed', 'order.fulfillment_status' => 'fulfilled', 'order.tracking_url' => 'https://track.example/77'], 'Verified order returns runtime variables');
    $check(Woo::lookUpOrderStatus(['order_number' => '1001'], '15559999999')['outcome'] === 'not_found', 'Wrong phone is not_found, never a leak');
    $check(Woo::lookUpOrderStatus(['order_number' => 'NS-77', 'email' => 'BUYER@example.com'], '')['outcome'] === 'found', 'Sequential order number plus email');
    $check(Woo::lookUpOrderStatus(['order_number' => ''], '15550001111')['outcome'] === 'error', 'Missing number is error');

    // Worker lease with a fake store.
    $store = new class {
        public array $records = [];
        public function insertRecordIfMissing(string $id, string $kind, string $parent, array $value): bool
        {
            if (isset($this->records[$id])) {
                return false;
            }
            $this->records[$id] = ['kind' => $kind, 'parent' => $parent, 'value' => $value];
            return true;
        }
        public function findRecordById(string $id): ?array { return $this->records[$id]['value'] ?? null; }
        public function saveRecord(string $id, string $kind, string $parent, array $value): void { $this->records[$id] = ['kind' => $kind, 'parent' => $parent, 'value' => $value]; }
        public function deleteRecordById(string $id, ?array $expected = null): void
        {
            if ($expected === null || ($this->records[$id]['value'] ?? null) === $expected) {
                unset($this->records[$id]);
            }
        }
        public function listRecords(string $kind, ?string $parent = null, int $limit = 50): array
        {
            $rows = [];
            foreach ($this->records as $id => $r) {
                if ($r['kind'] === $kind && ($parent === null || $r['parent'] === $parent)) {
                    $rows[] = ['id' => $id, 'value' => $r['value']];
                }
            }
            return $rows;
        }
    };
    $now = 1800000000000;
    $first = Repository::acquireWhatsAppWorkerLease($store, $now, 1, 0);
    $check($first['expiresAt'] === $now + 120000, 'Lease carries an expiry');
    try {
        Repository::acquireWhatsAppWorkerLease($store, $now + 1000, 2, 0);
        $check(false, 'A live lease blocks a second worker');
    } catch (\RuntimeException) {
        $check(true, 'A live lease blocks a second worker');
    }
    $store->saveRecord('message:1', 'message', 'conversation:x', ['id' => 'message:1', 'conversationId' => 'conversation:x', 'status' => 'sending']);
    $store->saveRecord('outbox:message:1', 'outbox', 'sending', ['messageId' => 'message:1', 'state' => 'sending']);
    $second = Repository::acquireWhatsAppWorkerLease($store, $now + 121000, 2, 0);
    $check($second['token'] !== $first['token'] && $store->findRecordById('lock') === $second, 'An expired lease is taken over');
    $check($store->records['outbox:message:1']['parent'] === 'held' && $store->findRecordById('message:1')['status'] === 'held', 'Uncertain sends are held, not retried');
    $store->saveRecord('lock', 'lock', '', ['token' => 'legacy', 'acquiredAt' => $now - 200000]);
    $check(Repository::acquireWhatsAppWorkerLease($store, $now, 2, 0)['token'] !== 'legacy', 'A legacy lease without expiresAt expires after the TTL');

    // Dashboard settings form.
    $form = ['timezone' => 'Asia/Kolkata', 'hours_mon' => '9:00-13:00, 14:00-18:00', 'hours_sat' => '', 'sessionTimeoutMinutes' => '30', 'stopConfirmation' => 'Unsubscribed.', 'startKeywords' => 'start, resume', 'orderLookupEnabled' => 'yes', 'storeName' => 'Shop'];
    $parsed = Dashboard::parseWhatsAppRuntimeSettingsForm($form);
    $check($parsed['business_hours']['weekly'] === ['mon' => [['09:00', '13:00'], ['14:00', '18:00']]] && $parsed['start_keywords'] === ['start', 'resume'] && $parsed['order_lookup_enabled'] === true && $parsed['session_timeout_minutes'] === 30, 'Settings form parses hours, keywords and toggles');
    $check(Dashboard::parseWhatsAppRuntimeSettingsForm(['alwaysOpen' => 'yes'])['business_hours'] === null, 'Always open clears business hours');
    $rejects(fn () => Dashboard::parseBusinessHoursRanges('9 to 5'), 'Malformed hours rejected');
    $check(Dashboard::formatBusinessHoursRanges([['09:00', '18:00']]) === '09:00-18:00', 'Hours round-trip for the form');
    $check(Dashboard::decryptSavedCredentialsOrNull(['credentials' => 'not.valid.ciphertext']) === null, 'Undecryptable credentials show reconnect-required instead of a fatal');

    echo "WordPress runtime settings, adapter and lease: $count assertions passed\n";
}
