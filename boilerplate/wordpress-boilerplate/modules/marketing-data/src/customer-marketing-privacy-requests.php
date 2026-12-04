<?php

declare(strict_types=1);

namespace Agency\Modules\MarketingData;

require_once __DIR__ . '/email-message-history-ledger.php';

/**
 * WordPress personal-data export and erasure (Tools → Export/Erase Personal Data) for customer marketing data:
 * email ledger messages and events, incoming queries, email user meta, the guest consent record, scheduled step
 * state, back-in-stock waiting lists, and WhatsApp conversations linked to the account or matched by the customer's
 * phone number (the account phone, or for a guest the phone on their recent orders).
 * Works for a registered customer and for a guest (an email address without a WordPress user).
 */
final class CustomerMarketingPrivacyRequests
{
    public const PAGE = 50;
    public const STEP_PAGE = 2000;
    public const CONVERSATION_SCAN_LIMIT = 5000;
    public const BACK_IN_STOCK_SCAN_LIMIT = 5000;
    /** Product post meta that lists the user ids waiting for a back-in-stock email (email-automation). */
    public const BACK_IN_STOCK_POST_META = '_agency_email_notify_me';
    public const USER_META = ['agency_email_marketing_consent', 'agency_email_consent_updated_at', 'agency_email_suppressed', 'agency_email_activity', 'agency_email_view', 'agency_email_notify_me', 'agency_email_cap_log', 'agency_email_ordered_at'];
    private const IN_FLIGHT = ['pending', 'submitting'];

    /** @var null|callable(string $conversationId): void */
    private $eraseConversation;

    /**
     * @param object|null $chatStore WhatsApp record store (findRecordById/listRecords); defaults to the module's repository
     * @param null|callable(string): void $eraseConversation defaults to the WhatsApp orchestrator's eraser
     */
    public function __construct(
        private readonly MarketingHistoryRecordStorage $store = new MarketingHistoryRecordRepository(),
        private ?object $chatStore = null,
        ?callable $eraseConversation = null,
    ) {
        if ($this->chatStore === null && class_exists('Agency\\Modules\\WhatsAppEngine\\WhatsAppConversationRecordRepository')) {
            $this->chatStore = new \Agency\Modules\WhatsAppEngine\WhatsAppConversationRecordRepository();
        }
        $this->eraseConversation = $eraseConversation ?? (class_exists('Agency\\Modules\\WhatsAppEngine\\WhatsAppConversationOrchestrator') && $this->chatStore
            ? fn (string $id) => (new \Agency\Modules\WhatsAppEngine\WhatsAppConversationOrchestrator($this->chatStore))->eraseStoredCustomerHistory($id)
            : null);
    }

    public static function guestCustomerId(string $email): string
    {
        return 'guest:' . hash('sha256', strtolower(trim($email)));
    }

    public static function guestOptionName(string $email): string
    {
        return 'agency_email_guest_' . hash('sha256', strtolower(trim($email)));
    }

    /** @return array{user:?object, email:string, guestId:string} */
    private function subject(string $email): array
    {
        $email = strtolower(trim($email));
        $user = function_exists('get_user_by') ? get_user_by('email', $email) : null;
        return ['user' => $user ?: null, 'email' => $email, 'guestId' => self::guestCustomerId($email)];
    }

    private static function item(string $group, string $label, string $id, array $data): array
    {
        return ['group_id' => $group, 'group_label' => $label, 'item_id' => $id, 'data' => $data];
    }

    /** Activity and view snapshots carry recovery tokens; export the facts without them. */
    private static function withoutTokens(mixed $value): mixed
    {
        if (!is_array($value)) {
            return $value;
        }
        unset($value['token']);
        if (isset($value['values']) && is_array($value['values'])) {
            foreach (array_keys($value['values']) as $key) {
                if (str_ends_with((string) $key, '.id')) {
                    unset($value['values'][$key]);
                }
            }
        }
        return $value;
    }

    /** Option names of scheduled email step state, one page. */
    private static function stepOptionNames(int $offset, int $limit): array
    {
        global $wpdb;
        if (!is_object($wpdb) || !method_exists($wpdb, 'get_col')) {
            return [];
        }
        $like = (method_exists($wpdb, 'esc_like') ? $wpdb->esc_like('agency_email_step_') : 'agency\\_email\\_step\\_') . '%';
        return array_map('strval', (array) $wpdb->get_col($wpdb->prepare("SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s ORDER BY option_id LIMIT %d OFFSET %d", $like, $limit, $offset)));
    }

    private static function stepBelongsTo(mixed $value, array $subject): bool
    {
        $job = is_array($value) ? ($value['job'] ?? null) : null;
        if (!is_array($job)) {
            return false;
        }
        if (!empty($job['guest'])) {
            return strtolower((string) $job['guest']) === $subject['email'];
        }
        return $subject['user'] && (int) ($job['user'] ?? 0) === (int) $subject['user']->ID;
    }

    /**
     * Phone numbers for this email address, digits only (at least seven). A registered customer: the billing and
     * shipping phone on the account. A guest: the billing and shipping phone on their recent orders, so a guest who
     * ordered and then chatted on WhatsApp is still found.
     *
     * @return list<string>
     */
    public static function customerPhoneDigitsForEmail(string $email): array
    {
        $email = strtolower(trim($email));
        if ($email === '') {
            return [];
        }
        $user = function_exists('get_user_by') ? get_user_by('email', $email) : null;
        $phones = [];
        if ($user) {
            foreach (function_exists('get_user_meta') ? ['billing_phone', 'shipping_phone'] : [] as $key) {
                $phones[] = (string) get_user_meta((int) $user->ID, $key, true);
            }
        } elseif (function_exists('wc_get_orders')) {
            $orders = wc_get_orders(['billing_email' => $email, 'limit' => 50, 'return' => 'objects']);
            foreach (is_array($orders) ? $orders : [] as $order) {
                foreach (['get_billing_phone', 'get_shipping_phone'] as $getter) {
                    if (is_object($order) && method_exists($order, $getter)) {
                        $phones[] = (string) $order->{$getter}();
                    }
                }
            }
        }
        $out = [];
        foreach ($phones as $phone) {
            $digits = (string) preg_replace('/\D+/', '', $phone);
            if (strlen($digits) >= 7) {
                $out[] = $digits;
            }
        }
        return array_values(array_unique($out));
    }

    /** Last 10 digits, so +1 (555) 010-2000 and 5550102000 match; null when too short to compare safely. */
    public static function comparablePhoneDigits(?string $phone): ?string
    {
        $digits = (string) preg_replace('/\D+/', '', (string) $phone);
        return strlen($digits) >= 7 ? substr($digits, -10) : null;
    }

    /**
     * Back-in-stock alerts this customer is waiting for: product id => subscription facts. Reads the account's own
     * list and every product waiting list, because the account list keeps only the 50 newest alerts.
     *
     * @return array<int, array{at:mixed}>
     */
    private static function backInStockSubscriptions(int $userId): array
    {
        if ($userId <= 0 || !function_exists('get_post_meta')) {
            return [];
        }
        $mine = function_exists('get_user_meta') ? get_user_meta($userId, 'agency_email_notify_me', true) : [];
        $mine = is_array($mine) ? $mine : [];
        $candidates = array_map('intval', array_keys($mine));
        global $wpdb;
        if (is_object($wpdb) && method_exists($wpdb, 'get_col') && isset($wpdb->postmeta)) {
            $candidates = array_merge($candidates, array_map('intval', (array) $wpdb->get_col($wpdb->prepare("SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = %s ORDER BY meta_id LIMIT %d", self::BACK_IN_STOCK_POST_META, self::BACK_IN_STOCK_SCAN_LIMIT))));
        }
        $out = [];
        foreach (array_unique($candidates) as $productId) {
            $list = $productId > 0 ? get_post_meta($productId, self::BACK_IN_STOCK_POST_META, true) : null;
            if (is_array($list) && in_array($userId, array_map('intval', $list), true)) {
                $out[$productId] = ['at' => is_array($mine[$productId] ?? null) ? ($mine[$productId]['at'] ?? null) : null];
            }
        }
        return $out;
    }

    /** Remove the user from every product back-in-stock list. Returns the number of lists changed. */
    private static function removeFromBackInStockLists(int $userId): int
    {
        $changed = 0;
        foreach (array_keys(self::backInStockSubscriptions($userId)) as $productId) {
            $list = get_post_meta($productId, self::BACK_IN_STOCK_POST_META, true);
            $rest = array_values(array_filter(is_array($list) ? $list : [], static fn ($id) => (int) $id !== $userId));
            $rest ? update_post_meta($productId, self::BACK_IN_STOCK_POST_META, $rest) : delete_post_meta($productId, self::BACK_IN_STOCK_POST_META);
            $changed++;
        }
        return $changed;
    }

    /** @return list<string> conversation ids linked to the customer account */
    private function linkedConversationIds(string $customerId): array
    {
        $ids = [];
        for ($offset = 0; ; $offset += 1000) {
            $batch = $this->store->listRecords('link', $customerId, 1000, $offset);
            foreach ($batch as $row) {
                $ids[] = (string) $row['id'];
            }
            if (count($batch) < 1000) {
                break;
            }
        }
        return $ids;
    }

    /** Conversations matched by the customer's phone (account or guest orders) that are not linked to the account. */
    public function unlinkedConversationIds(string $email, array $exclude = []): array
    {
        if (!$this->chatStore) {
            return [];
        }
        $phones = self::customerPhoneDigitsForEmail($email);
        if (!$phones) {
            return [];
        }
        $found = [];
        $orchestrator = 'Agency\\Modules\\WhatsAppEngine\\WhatsAppConversationOrchestrator';
        $connection = $this->chatStore->findRecordById('connection');
        $account = is_array($connection) ? (string) ($connection['accountKey'] ?? '') : '';
        foreach ($phones as $digits) {
            foreach (array_unique([$account, '']) as $key) {
                $id = class_exists($orchestrator) ? $orchestrator::buildWhatsAppConversationId($digits, $key) : 'conversation:' . hash('sha256', $key ? $key . ':' . $digits : $digits);
                if ($this->chatStore->findRecordById($id)) {
                    $found[$id] = true;
                }
            }
        }
        $tails = array_map(static fn ($d) => self::comparablePhoneDigits($d), $phones);
        for ($offset = 0; $offset < self::CONVERSATION_SCAN_LIMIT; $offset += 1000) {
            $batch = $this->chatStore->listRecords('conversation', null, 1000, $offset);
            foreach ($batch as $row) {
                foreach (['contact', 'phone'] as $field) {
                    $comparable = self::comparablePhoneDigits((string) ($row['value'][$field] ?? ''));
                    if ($comparable !== null && in_array($comparable, $tails, true)) {
                        $found[(string) $row['id']] = true;
                    }
                }
            }
            if (count($batch) < 1000) {
                break;
            }
        }
        return array_values(array_diff(array_keys($found), $exclude));
    }

    /**
     * The WhatsApp numbers on conversations matched by this customer's phone. WhatsApp agent events are keyed by the
     * provider number (international format), which can differ from the local format on an order.
     *
     * @return list<string>
     */
    public function phoneMatchedWhatsAppNumbers(string $email): array
    {
        $numbers = [];
        foreach ($this->unlinkedConversationIds($email) as $id) {
            $chat = $this->chatStore ? $this->chatStore->findRecordById($id) : null;
            foreach (['phone', 'contact'] as $field) {
                $digits = (string) preg_replace('/\D+/', '', (string) (is_array($chat) ? ($chat[$field] ?? '') : ''));
                if (strlen($digits) >= 7) {
                    $numbers[] = $digits;
                }
            }
        }
        return array_values(array_unique($numbers));
    }

    private function exportConversation(string $id, ?array $link): ?array
    {
        $chat = $this->chatStore ? $this->chatStore->findRecordById($id) : null;
        if (!$chat) {
            return null;
        }
        $history = ['conversation' => $chat, 'link' => $link];
        foreach (['message', 'query', 'interaction', 'transition', 'consent-evidence'] as $kind) {
            $history[$kind] = [];
            for ($p = 0; ; $p += 1000) {
                $batch = $this->chatStore->listRecords($kind, $id, 1000, $p);
                foreach ($batch as $row) {
                    $history[$kind][] = $row['value'];
                }
                if (count($batch) < 1000) {
                    break;
                }
            }
        }
        return $history;
    }

    private function exportMessages(string $customerId, int $offset, array &$data): int
    {
        $rows = $this->store->listRecords('email', $customerId, self::PAGE, $offset);
        foreach ($rows as $r) {
            $m = $r['value'];
            $events = [];
            for ($p = 0; ; $p += 1000) {
                $batch = $this->store->listRecords('event', (string) $m['id'], 1000, $p);
                foreach ($batch as $e) {
                    $events[] = $e['value'];
                }
                if (count($batch) < 1000) {
                    break;
                }
            }
            $data[] = self::item('agency-marketing', 'Customer marketing history', (string) $m['id'], [
                ['name' => 'Message and metrics', 'value' => wp_json_encode($m + EmailMessageHistoryLedger::calculateObservedEmailEngagementTimes($m))],
                ['name' => 'Events', 'value' => wp_json_encode($events)],
            ]);
        }
        return count($rows);
    }

    public function export(string $email, int $page = 1): array
    {
        $page = max(1, $page);
        $s = $this->subject($email);
        $offset = ($page - 1) * self::PAGE;
        $data = [];
        $full = false;
        $userId = $s['user'] ? (string) $s['user']->ID : '';
        if ($page === 1) {
            if ($s['user'] && function_exists('get_user_meta')) {
                $meta = [];
                foreach (self::USER_META as $key) {
                    $value = get_user_meta((int) $s['user']->ID, $key, true);
                    if ($value !== '' && $value !== null && $value !== false && $value !== []) {
                        $meta[] = ['name' => $key, 'value' => is_scalar($value) ? (string) $value : wp_json_encode(self::withoutTokens($value))];
                    }
                }
                if ($meta) {
                    $data[] = self::item('agency-marketing-email-preferences', 'Email marketing preferences and activity', 'email-meta-' . $userId, $meta);
                }
            }
            if ($s['user']) {
                foreach (self::backInStockSubscriptions((int) $s['user']->ID) as $productId => $subscription) {
                    $title = function_exists('get_the_title') ? (string) get_the_title($productId) : '';
                    $data[] = self::item('agency-marketing-back-in-stock', 'Back-in-stock alerts', 'back-in-stock-' . $productId, [
                        ['name' => 'Product', 'value' => $title !== '' ? $title : '#' . $productId],
                        ['name' => 'Product ID', 'value' => (string) $productId],
                        ['name' => 'Subscribed at', 'value' => is_scalar($subscription['at']) ? (string) $subscription['at'] : ''],
                    ]);
                }
            }
            $guest = function_exists('get_option') ? get_option(self::guestOptionName($s['email']), null) : null;
            if (is_array($guest) && $guest) {
                $data[] = self::item('agency-marketing-email-preferences', 'Email marketing preferences and activity', 'email-guest-' . substr(hash('sha256', $s['email']), 0, 16), [['name' => 'Guest email consent and send history', 'value' => wp_json_encode($guest)]]);
            }
            $linked = $userId !== '' ? $this->linkedConversationIds($userId) : [];
            foreach ($this->unlinkedConversationIds($s['email'], $linked) as $id) {
                $history = $this->exportConversation($id, null);
                if ($history) {
                    $data[] = self::item('agency-marketing-whatsapp', 'WhatsApp history matched by phone number', $id, [['name' => 'Conversation and interactions', 'value' => wp_json_encode($history)]]);
                }
            }
        }
        $steps = self::stepOptionNames(($page - 1) * self::STEP_PAGE, self::STEP_PAGE);
        $full = $full || count($steps) >= self::STEP_PAGE;
        $mine = [];
        foreach ($steps as $name) {
            $value = get_option($name, null);
            if (self::stepBelongsTo($value, $s)) {
                $job = $value['job'];
                $mine[] = ['name' => $name, 'value' => wp_json_encode(['state' => $value['state'] ?? '', 'at' => $value['at'] ?? 0, 'workflow' => $job['workflow'] ?? '', 'step' => $job['step'] ?? '', 'due_at' => $job['due_at'] ?? null])];
            }
        }
        if ($mine) {
            $data[] = self::item('agency-marketing-email-steps', 'Scheduled email sequence steps', 'email-steps-' . $page, $mine);
        }
        $full = $full || $this->exportMessages($s['guestId'], $offset, $data) >= self::PAGE;
        if ($userId !== '') {
            $full = $this->exportMessages($userId, $offset, $data) >= self::PAGE || $full;
            $incoming = $this->store->listRecords('incoming', $userId, self::PAGE, $offset);
            foreach ($incoming as $r) {
                $data[] = self::item('agency-marketing-incoming', 'Incoming customer queries', (string) $r['id'], [['name' => 'Incoming query', 'value' => wp_json_encode($r['value'])]]);
            }
            $links = $this->store->listRecords('link', $userId, self::PAGE, $offset);
            foreach ($links as $link) {
                $history = $this->exportConversation((string) $link['id'], $link['value']);
                if ($history) {
                    $data[] = self::item('agency-marketing-whatsapp', 'Linked WhatsApp history', (string) $link['id'], [['name' => 'Conversation and interactions', 'value' => wp_json_encode($history)]]);
                }
            }
            $full = $full || count($incoming) >= self::PAGE || count($links) >= self::PAGE;
        }
        return ['data' => $data, 'done' => !$full];
    }

    private function countMessages(string $customerId): int
    {
        $n = 0;
        for ($offset = 0; ; $offset += 1000) {
            $batch = count($this->store->listRecords('email', $customerId, 1000, $offset));
            $n += $batch;
            if ($batch < 1000) {
                return $n;
            }
        }
    }

    /** @return array{items_removed:int, items_retained:bool, messages:list<string>, done:bool} */
    public function erase(string $email, int $page = 1): array
    {
        $s = $this->subject($email);
        $removed = 0;
        $messages = [];
        $retained = 0;
        $userId = $s['user'] ? (string) $s['user']->ID : '';
        $page = max(1, $page);
        // Scheduled step state: delete finished/queued state, keep in-flight sends for reconciliation.
        $names = [];
        for ($offset = 0, $pages = 0; $pages < 10; $pages++, $offset += self::STEP_PAGE) {
            $batch = self::stepOptionNames($offset, self::STEP_PAGE);
            array_push($names, ...$batch);
            if (count($batch) < self::STEP_PAGE) {
                break;
            }
        }
        $more = isset($batch) && count($batch) >= self::STEP_PAGE;
        foreach ($names as $name) {
            $value = get_option($name, null);
            if (!self::stepBelongsTo($value, $s)) {
                continue;
            }
            if (in_array((string) ($value['state'] ?? ''), self::IN_FLIGHT, true)) {
                $retained++;
                continue;
            }
            delete_option($name);
            $removed++;
        }
        if ($retained) {
            $messages[] = sprintf('%d email sequence step(s) were being sent and were kept so the delivery can be reconciled; erase again after they finish.', $retained);
        }
        if ($s['user']) {
            // Before the account's own list is deleted: take the customer off each product waiting list too.
            $removed += self::removeFromBackInStockLists((int) $s['user']->ID);
        }
        if ($s['user'] && function_exists('get_user_meta')) {
            foreach (self::USER_META as $key) {
                $value = get_user_meta((int) $s['user']->ID, $key, true);
                if ($value !== '' && $value !== null && $value !== false) {
                    delete_user_meta((int) $s['user']->ID, $key);
                    $removed++;
                }
            }
        }
        $guestOption = self::guestOptionName($s['email']);
        if (get_option($guestOption, null) !== null) {
            delete_option($guestOption);
            $removed++;
        }
        $ledger = new EmailMessageHistoryLedger($this->store);
        foreach (array_filter([$userId, $s['guestId']]) as $customerId) {
            $count = $this->countMessages($customerId);
            if ($customerId === $userId) {
                $count += count($this->store->listRecords('incoming', $customerId, 1000));
            }
            $ledger->eraseCustomerEmailHistory($customerId);
            $removed += $count;
        }
        $linked = $userId !== '' ? $this->linkedConversationIds($userId) : [];
        $conversations = array_merge($linked, $this->unlinkedConversationIds($s['email'], $linked));
        foreach ($conversations as $id) {
            if (!$this->eraseConversation) {
                $messages[] = 'WhatsApp history could not be erased because the WhatsApp module is not loaded.';
                break;
            }
            try {
                ($this->eraseConversation)($id);
                $removed++;
            } catch (\Throwable) {
                $retained++;
                $messages[] = 'A WhatsApp conversation could not be erased right now (the worker is busy); run the erasure again.';
            }
        }
        return ['items_removed' => $removed, 'items_retained' => $retained > 0, 'messages' => array_values(array_unique($messages)), 'done' => !$more || $page >= 5];
    }
}
