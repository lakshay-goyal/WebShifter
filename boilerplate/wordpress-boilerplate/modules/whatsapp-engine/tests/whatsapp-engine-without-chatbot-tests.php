<?php

declare(strict_types=1);
// Engine-only WhatsApp behaviour (Premium and engine-only sites): no chatbot responder is registered.
// Inbox recording, human replies, neutral STOP/START, activation without a flow, the outreach-owner filter
// and the legacy worker_batch_size fallback. In-memory $wpdb double; no WordPress, database or network.
// Run: php modules/whatsapp-engine/tests/whatsapp-engine-without-chatbot-tests.php

namespace {
    define('AUTH_KEY', 'test-auth-key');
    define('SECURE_AUTH_KEY', 'test-secure-auth-key');
    define('ARRAY_A', 'ARRAY_A');

    $GLOBALS['options'] = [];
    $GLOBALS['filters'] = [];
    function wp_json_encode($value, $flags = 0) { return json_encode($value, $flags); }
    function get_current_blog_id() { return 1; }
    function agency_setting($module, $key, $default = null) { return $default; }
    function get_option($key, $default = false) { return $GLOBALS['options'][$key] ?? $default; }
    function rest_url($path = '') { return 'https://shop.example/wp-json/' . $path; }
    function add_filter($hook, $callback) { $GLOBALS['filters'][$hook][] = $callback; }
    function apply_filters($hook, $value) { foreach ($GLOBALS['filters'][$hook] ?? [] as $callback) { $value = $callback($value); } return $value; }

    /** Minimal $wpdb for WhatsAppConversationRecordRepository's statements (prepare() returns a JSON envelope). */
    final class FakeWpdb
    {
        public string $prefix = 'wp_';
        public string $last_error = '';
        public array $rows = [];
        private ?array $snapshot = null;
        private int $sequence = 0;

        public function prepare(string $sql, ...$args): string { return json_encode([$sql, $args]); }

        private function decode(string $q): array
        {
            $q = preg_replace('/ FOR UPDATE$/', '', $q);
            $d = json_decode($q, true);
            return is_array($d) ? $d : [$q, []];
        }

        public function query(string $q)
        {
            [$sql, $a] = $this->decode($q);
            if ($sql === 'START TRANSACTION') { $this->snapshot = $this->rows; return 0; }
            if ($sql === 'COMMIT') { $this->snapshot = null; return 0; }
            if ($sql === 'ROLLBACK') { $this->rows = $this->snapshot ?? $this->rows; $this->snapshot = null; return 0; }
            if (str_starts_with($sql, 'INSERT IGNORE')) {
                if (isset($this->rows[$a[0]])) { return 0; }
                $this->rows[$a[0]] = ['id' => $a[0], 'kind' => $a[1], 'parent' => $a[2], 'payload' => $a[3], 'created_at' => ++$this->sequence, 'updated_at' => $a[5]];
                return 1;
            }
            if (str_starts_with($sql, 'INSERT INTO')) {
                $created = $this->rows[$a[0]]['created_at'] ?? ++$this->sequence;
                $this->rows[$a[0]] = ['id' => $a[0], 'kind' => $a[1], 'parent' => $a[2], 'payload' => $a[3], 'created_at' => $created, 'updated_at' => $a[5]];
                return 1;
            }
            if (str_contains($sql, 'WHERE id=%s AND payload=%s')) {
                if (($this->rows[$a[0]]['payload'] ?? null) === $a[1]) { unset($this->rows[$a[0]]); return 1; }
                return 0;
            }
            if (str_contains($sql, 'DELETE') && str_contains($sql, 'WHERE id=%s')) { unset($this->rows[$a[0]]); return 1; }
            if (str_contains($sql, 'DELETE') && str_contains($sql, 'WHERE parent=%s')) {
                $this->rows = array_filter($this->rows, static fn ($r) => $r['parent'] !== $a[0]);
                return 1;
            }
            throw new RuntimeException('Unsupported query: ' . $sql);
        }

        public function get_var(string $q)
        {
            [, $a] = $this->decode($q);
            return $this->rows[$a[0]]['payload'] ?? null;
        }

        public function get_results(string $q, $mode = null): array
        {
            [$sql, $a] = $this->decode($q);
            $parent = str_contains($sql, 'parent=%s');
            $rows = array_values(array_filter($this->rows, static fn ($r) => $r['kind'] === $a[0] && (!$parent || $r['parent'] === $a[1])));
            usort($rows, static fn ($x, $y) => [$x['created_at'], $x['id']] <=> [$y['created_at'], $y['id']]);
            if (str_contains($sql, 'DESC')) { $rows = array_reverse($rows); }
            [$limit, $offset] = $parent ? [$a[2], $a[3]] : [$a[1], $a[2]];
            return array_slice($rows, $offset, $limit);
        }
    }
    $GLOBALS['wpdb'] = new FakeWpdb();

    require_once __DIR__ . '/../../agency-agents/src/agent-secret-box.php';
    require_once __DIR__ . '/../src/whatsapp-conversation-and-message-orchestrator.php';
}

namespace Agency\Modules\WhatsAppEngine\Tests {
    use Agency\Agents\AgentSecretBox;
    use Agency\Modules\WhatsAppEngine\WhatsAppCloudApiClient as Client;
    use Agency\Modules\WhatsAppEngine\WhatsAppConversationOrchestrator as Orchestrator;
    use Agency\Modules\WhatsAppEngine\WhatsAppConversationRecordRepository as Repository;
    use Agency\Modules\WhatsAppEngine\WhatsAppMessagingPrimitives as Primitives;

    $count = 0;
    $check = static function (bool $condition, string $message) use (&$count): void {
        if (!$condition) {
            throw new \RuntimeException('FAIL: ' . $message);
        }
        $count++;
    };

    $check(!class_exists('Agency\\Modules\\WhatsAppAutomation\\WhatsAppChatbotWorkflowEngine', false), 'The engine loads without the one-time chatbot');
    AgentSecretBox::$keysOverride = ['k1' => str_repeat("\x01", 32)];
    $credentials = ['appId' => '111111', 'wabaId' => '222222', 'phoneId' => '333333', 'apiVersion' => 'v27.0', 'token' => 'TEST_TOKEN_123', 'appSecret' => str_repeat('a', 32), 'verifyToken' => 'verify'];
    $store = new Repository();
    $service = new Orchestrator($store);
    $check($service->conversationResponder() === null, 'No conversation responder without whatsapp-automation');
    try {
        $service->saveWhatsAppWorkflowDraft(['version' => '1.0.0'], '');
        $check(false, 'draft without chatbot');
    } catch (\RuntimeException $e) {
        $check(str_contains($e->getMessage(), 'one-time'), 'Chatbot drafts are refused on engine-only sites');
    }

    $now = Primitives::getCurrentTimeInMilliseconds();
    $store->saveRecord('connection', 'connection', '', ['credentials' => Client::encryptWhatsAppCloudApiCredentials($credentials), 'accountKey' => '222222:333333', 'active' => false, 'generation' => 'g1', 'retentionDays' => 30, 'verifiedAt' => $now, 'webhookVerifiedAt' => $now, 'subscribedAt' => $now]);
    $service->setWorkflowSendingEnabled(true);
    $check(!empty($store->findRecordById('connection')['active']), 'Sending activates after connection checks without a published flow');
    $service->saveWhatsAppRuntimeSettings(['stop_confirmation' => 'You will not receive more messages. Reply START to rejoin.', 'start_keywords' => ['start', 'rejoin']]);

    $delivered = [];
    $deliver = static function (array $c, array $payload) use (&$delivered): string {
        $delivered[] = $payload;
        return 'wamid.' . count($delivered);
    };
    $n = 0;
    $send = static function (string $contact, string $text) use ($store, $service, $deliver, &$n): void {
        $id = 'wamid.in.' . (++$n);
        $at = Primitives::getCurrentTimeInMilliseconds();
        $store->insertRecordIfMissing('inbound:' . Orchestrator::hashWhatsAppRecordIdentifier($id), 'inbound', 'pending', ['kind' => 'inbound', 'id' => $id, 'account' => '222222:333333', 'contact' => $contact, 'phone' => '15550001', 'userId' => '', 'timestamp' => $at, 'event' => ['kind' => 'text', 'choice' => '', 'text' => $text, 'metadata' => [], 'context' => '', 'contact' => $contact, 'timestamp' => $at, 'profileName' => '']]);
        $service->processPendingProviderMessages($deliver);
    };
    $id = Orchestrator::buildWhatsAppConversationId('15550001', '222222:333333');

    $send('15550001', 'Where is my order?');
    $chat = $store->findRecordById($id);
    $check(($chat['status'] ?? '') === 'waiting_for_human' && $delivered === [], 'Customer text lands in the inbox for a person; no bot reply');
    $check(count($store->listRecords('message', $id, 50)) === 1 && count($store->listRecords('query', $id, 50)) === 1, 'Inbound message and open support query recorded');

    $service->applyWhatsAppSupportInboxAction($id, 'takeover', 'staff-1');
    $service->applyWhatsAppSupportInboxAction($id, 'reply', 'staff-1', 'It ships today.');
    $service->processPendingProviderMessages($deliver);
    $check(count($delivered) === 1 && ($delivered[0]['text']['body'] ?? '') === 'It ships today.', 'Human reply is sent inside the customer-service window');

    $send('15550001', ' Stop ');
    $chat = $store->findRecordById($id);
    $check($chat['status'] === 'suppressed' && $chat['resolution'] === 'opted_out' && ($chat['consent']['status'] ?? '') === 'opted_out', 'STOP suppresses the conversation with keyword consent');
    $check(count($store->listRecords('consent-evidence', $id, 50)) === 1, 'STOP writes consent evidence');
    $check(count($delivered) === 2 && str_starts_with($delivered[1]['text']['body'] ?? '', 'You will not receive'), 'Configured STOP confirmation is sent once');
    try {
        $service->applyWhatsAppSupportInboxAction($id, 'reply', 'staff-1', 'Hello again');
        $check(false, 'reply to suppressed');
    } catch (\Throwable $e) {
        $check(true, 'Replies to a suppressed conversation are refused');
    }
    $send('15550001', 'UNSUBSCRIBE');
    $check(count($delivered) === 2, 'A repeated STOP word sends no second confirmation');

    $send('15550001', 'rejoin');
    $chat = $store->findRecordById($id);
    $check($chat['status'] === 'waiting_for_human' && ($chat['consent']['status'] ?? '') === 'opted_in', 'A START word lifts suppression and returns the chat to a person');

    $check(Primitives::matchWhatsAppOptOutKeyword(['start_keywords' => ['start']], 'please stop') === null, 'Only whole-message keywords count');

    add_filter('agency_whatsapp_marketing_outreach_owner', static fn ($owner) => 'WhatsApp Premium');
    try {
        $service->queueReviewedWhatsAppTemplateCampaign('not-reviewed', 'staff-1');
        $check(false, 'owner filter');
    } catch (\RuntimeException $e) {
        $check(str_contains($e->getMessage(), 'WhatsApp Premium owns'), 'A composed outreach owner blocks the support-inbox campaign queue');
    }

    $check(Orchestrator::readWorkerBatchSize() === 20, 'Worker batch size defaults to 20');
    $GLOBALS['options']['agency_client_settings'] = ['whatsapp-automation' => ['worker_batch_size' => 7]];
    $check(Orchestrator::readWorkerBatchSize() === 7, 'A batch size saved under whatsapp-automation still applies');

    echo "WhatsApp engine without chatbot: {$count} assertions passed\n";
}
