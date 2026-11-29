<?php

declare(strict_types=1);
// Agency Agents telemetry from the WhatsApp orchestrator, the worker.lease_expired audit and v2/legacy credential
// encryption. Uses the real repository over an in-memory $wpdb double; no WordPress, database or network.
// Run: php modules/whatsapp-automation/tests/whatsapp-agent-telemetry-and-credential-tests.php

namespace {
    define('AUTH_KEY', 'test-auth-key');
    define('SECURE_AUTH_KEY', 'test-secure-auth-key');
    define('ARRAY_A', 'ARRAY_A');

    function wp_json_encode($value, $flags = 0) { return json_encode($value, $flags); }
    function get_current_blog_id() { return 1; }
    function agency_setting($module, $key, $default = null) { return $default; }
    function get_option($key, $default = false) { return $default; }

    $GLOBALS['agentEvents'] = [];
    function agency_record_agent_event(array $event): bool
    {
        if (!empty($GLOBALS['throwTelemetry'])) {
            throw new RuntimeException('recorder down');
        }
        $GLOBALS['agentEvents'][$event['id']] ??= $event;
        return true;
    }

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
    require_once __DIR__ . '/../src/whatsapp-chatbot-workflow-engine.php';
    require_once __DIR__ . '/../../whatsapp-engine/src/whatsapp-conversation-and-message-orchestrator.php';
    require_once __DIR__ . '/../src/whatsapp-chatbot-conversation-responder.php';
    \Agency\Modules\WhatsAppEngine\WhatsAppConversationOrchestrator::useDefaultConversationResponder(static fn () => new \Agency\Modules\WhatsAppAutomation\WhatsAppChatbotConversationResponder());
}

namespace Agency\Modules\WhatsAppAutomation\Tests {
    use Agency\Agents\AgentSecretBox;
    use Agency\Modules\WhatsAppAutomation\WhatsAppChatbotWorkflowEngine as Engine;
    use Agency\Modules\WhatsAppEngine\WhatsAppCloudApiClient as Client;
    use Agency\Modules\WhatsAppEngine\WhatsAppConversationOrchestrator as Orchestrator;
    use Agency\Modules\WhatsAppEngine\WhatsAppConversationRecordRepository as Repository;

    $count = 0;
    $check = static function (bool $condition, string $message) use (&$count): void {
        if (!$condition) {
            throw new \RuntimeException('FAIL: ' . $message);
        }
        $count++;
    };

    // Credentials: v2 (AgentSecretBox) and the legacy salt-derived format.
    AgentSecretBox::$keysOverride = ['k1' => str_repeat("\x01", 32)];
    $credentials = ['appId' => '111111', 'wabaId' => '222222', 'phoneId' => '333333', 'apiVersion' => 'v27.0', 'token' => 'TEST_TOKEN_123', 'appSecret' => str_repeat('a', 32), 'verifyToken' => 'verify'];
    $v2 = Client::encryptWhatsAppCloudApiCredentials($credentials);
    $check(str_starts_with($v2, 'v2.') && !str_contains($v2, 'TEST_TOKEN'), 'New credentials use the v2 AgentSecretBox format');
    $check(Client::decryptWhatsAppCloudApiCredentials($v2) === $credentials, 'v2 credentials decrypt');
    $iv = random_bytes(12);
    $tag = '';
    $body = openssl_encrypt(json_encode($credentials), 'aes-256-gcm', hash('sha256', AUTH_KEY . SECURE_AUTH_KEY . 1, true), OPENSSL_RAW_DATA, $iv, $tag, '1');
    $legacy = implode('.', array_map('base64_encode', [$iv, $tag, $body]));
    $check(Client::decryptWhatsAppCloudApiCredentials($legacy) === $credentials, 'Legacy salt-derived credentials still decrypt');
    $rotated = AgentSecretBox::$keysOverride;
    AgentSecretBox::$keysOverride = ['k2' => str_repeat("\x02", 32)];
    try {
        Client::decryptWhatsAppCloudApiCredentials($v2);
        $check(false, 'missing key');
    } catch (\RuntimeException $e) {
        $check(str_contains($e->getMessage(), 'reconnect'), 'A v2 value without its key asks to reconnect');
    }
    AgentSecretBox::$keysOverride = $rotated;

    // Worker lease takeover: audit + error telemetry.
    $store = new Repository();
    $now = Engine::getCurrentTimeInMilliseconds();
    $store->saveRecord('lock', 'lock', '', ['token' => 'stale', 'acquiredAt' => $now - 300000, 'expiresAt' => $now - 180000]);
    $store->saveRecord('outbox:message:x', 'outbox', 'sending', ['messageId' => 'message:x', 'state' => 'sending']);
    $store->saveRecord('message:x', 'message', 'conversation:x', ['id' => 'message:x', 'conversationId' => 'conversation:x', 'status' => 'sending']);
    $lease = Repository::acquireWhatsAppWorkerLease($store, $now, 2, 0);
    $store->deleteRecordById('lock', $lease);
    $audits = array_values(array_filter($store->listRecords('audit', '', 50), static fn ($r) => $r['value']['action'] === 'worker.lease_expired'));
    $check(count($audits) === 1 && $audits[0]['value']['actor'] === 'system' && $audits[0]['value']['details'] === ['expiredAt' => $now - 180000, 'heldSends' => 1], 'Expired lease takeover writes a worker.lease_expired audit');
    $errors = array_values(array_filter($GLOBALS['agentEvents'], static fn ($e) => $e['type'] === 'error'));
    $check(count($errors) === 1 && $errors[0]['agent'] === 'whatsapp' && $errors[0]['attrs']['code'] === 'worker_lease_expired', 'Expired lease takeover records an error event');
    $GLOBALS['wpdb']->rows = [];
    $GLOBALS['agentEvents'] = [];

    // Orchestrator telemetry.
    $service = new Orchestrator($store);
    $service->linkedCustomerLookup = static fn (string $id) => $id === Orchestrator::buildWhatsAppConversationId('IN.Linked', '222222:333333') ? 42 : 0;
    $bundle = Engine::validateWhatsAppChatbotWorkflowPackage(json_decode((string) file_get_contents(__DIR__ . '/fixture.json'), true, 512, JSON_THROW_ON_ERROR));
    $revision = 'r' . str_repeat('0', 31);
    $store->saveRecord('revision:' . $revision, 'revision', '', ['id' => $revision, 'bundle' => $bundle, 'publishedAt' => $now]);
    $store->saveRecord('published', 'published', '', ['id' => $revision]);
    $store->saveRecord('connection', 'connection', '', ['credentials' => $v2, 'accountKey' => '222222:333333', 'active' => true, 'generation' => 'g1', 'retentionDays' => 30]);
    $delivered = [];
    $deliver = static function (array $c, array $payload) use (&$delivered, $credentials): string {
        if ($c !== $credentials) {
            throw new \RuntimeException('credentials');
        }
        $delivered[] = $payload;
        return 'wamid.' . count($delivered);
    };
    $n = 0;
    $send = static function (string $contact, string $kind, string $text = '', string $choice = '', ?int $at = null) use ($store, $service, $deliver, &$n): string {
        $id = 'wamid.in.' . (++$n);
        $at ??= Engine::getCurrentTimeInMilliseconds();
        $store->insertRecordIfMissing('inbound:' . Orchestrator::hashWhatsAppRecordIdentifier($id), 'inbound', 'pending', ['kind' => 'inbound', 'id' => $id, 'account' => '222222:333333', 'contact' => $contact, 'phone' => '+1555' . strlen($contact), 'userId' => '', 'timestamp' => $at, 'event' => ['kind' => $kind, 'choice' => $choice, 'text' => $text, 'metadata' => [], 'context' => '', 'contact' => $contact, 'timestamp' => $at, 'profileName' => '']]);
        $service->processPendingProviderMessages($deliver);
        return Orchestrator::hashWhatsAppRecordIdentifier($id);
    };
    $chatOf = static fn (string $contact) => $store->findRecordById(Orchestrator::buildWhatsAppConversationId($contact, '222222:333333'));
    $choice = static function (string $contact, string $option) use ($chatOf, $bundle, $send): string {
        $chat = $chatOf($contact);
        $node = array_values(array_filter($bundle['graph']['nodes'], static fn ($x) => $x['id'] === $chat['node']))[0];
        return $send($contact, 'choice', '', $chat['choiceToken'] . ':' . array_search($option, array_column($node['options'], 'id'), true));
    };
    $events = static fn (string $type) => array_values(array_filter($GLOBALS['agentEvents'], static fn ($e) => $e['type'] === $type));
    $byId = static fn (string $id) => $GLOBALS['agentEvents'][$id] ?? null;

    $h1 = $send('IN.Linked', 'text', 'Hello');
    $conversation = Orchestrator::buildWhatsAppConversationId('IN.Linked', '222222:333333');
    $started = $byId('wa:start:' . $h1);
    $check($started !== null && $started['agent'] === 'whatsapp' && $started['package_rev'] === $revision && $started['attrs']['c'] === substr($conversation, 13, 16), 'conversation_started carries agent, revision and 16-hex conversation key');
    $check($started['customer'] === 42, 'Linked WordPress user is the telemetry customer');
    $check($byId('wa:in:' . $h1) !== null && ($byId('wa:node:' . $h1 . ':0')['step_id'] ?? '') === 'main', 'message_in and node_entered(main) recorded with deterministic ids');
    $out = $events('message_out');
    $check(count($out) === 1 && count($delivered) === 1, 'message_out recorded once on provider acceptance');

    $h2 = $choice('IN.Linked', 'help');
    $selected = $byId('wa:choice:' . $h2);
    $check($selected !== null && $selected['step_id'] === 'main' && $selected['attrs']['option'] === 'help', 'choice_selected records the source node and option');
    $handoff = $byId('wa:handoff:' . $h2);
    $check($handoff !== null && $handoff['attrs']['by'] === 'bot' && $handoff['attrs']['after_hours'] === false, 'Bot handoff recorded when status becomes waiting_for_human');
    $check($byId('wa:start:' . $h2) === null, 'No conversation_started for an ongoing conversation');

    $service->applyWhatsAppSupportInboxAction($conversation, 'takeover', 'staff-1');
    $service->applyWhatsAppSupportInboxAction($conversation, 'resolve', 'staff-1', 'Done');
    $staff = array_values(array_filter($GLOBALS['agentEvents'], static fn ($e) => ($e['attrs']['by'] ?? '') === 'staff'));
    $check(count($staff) === 2 && $staff[0]['type'] === 'handoff' && $staff[1]['type'] === 'resolved', 'Inbox takeover/resolve record staff handoff and resolved');

    $h3 = $send('IN.Second', 'text', 'Hi');
    $other = $events('conversation_started');
    $check(end($other)['customer'] === ['phone' => '+15559'], 'Unlinked conversations use the phone as customer');
    $h4 = $send('IN.Second', 'text', 'gibberish words');
    $fallback = $byId('wa:fallback:' . $h4 . ':0');
    $check($fallback !== null && $fallback['attrs']['reason'] === 'unknown' && $fallback['step_id'] === 'unknown', 'Unknown reply records fallback_hit');
    $h5 = $send('IN.Second', 'text', 'stop');
    $check(($byId('wa:consent:' . $h5)['type'] ?? '') === 'opt_out', 'STOP records opt_out');
    $check(count(array_filter($GLOBALS['agentEvents'], static fn ($e) => $e['type'] === 'node_entered' && str_starts_with($e['id'], 'wa:node:' . $h5))) === 0, 'Markers are not node_entered events');
    $h6 = $send('IN.Second', 'text', 'start');
    $check(($byId('wa:consent:' . $h6)['type'] ?? '') === 'opt_in', 'START records opt_in');

    $send('IN.Third', 'text', 'Hi');
    $h7 = $choice('IN.Third', 'done');
    $check(($byId('wa:resolved:' . $h7)['attrs']['by'] ?? '') === 'bot', 'Reaching an end node records resolved by bot');

    $h8 = $send('IN.Late', 'text', 'Hi', '', Engine::getCurrentTimeInMilliseconds() - 25 * 3600000);
    $check($byId('wa:expired:' . $h8) !== null, 'Customer-service window expiry records window_expired');

    // Dispatcher cancel because the window closed.
    $late = $chatOf('IN.Third');
    $late['status'] = 'bot_active';
    $late['lastCustomerAt'] = Engine::getCurrentTimeInMilliseconds() - 25 * 3600000;
    $store->saveRecord($late['id'], 'conversation', '', $late);
    $store->saveRecord('message:late', 'message', $late['id'], ['id' => 'message:late', 'conversationId' => $late['id'], 'actor' => 'bot', 'body' => 'x', 'status' => 'queued']);
    $store->saveRecord('outbox:message:late', 'outbox', 'pending', ['messageId' => 'message:late', 'conversationId' => $late['id'], 'actor' => 'bot', 'epoch' => $late['epoch'], 'generation' => 'g1', 'state' => 'queued', 'payload' => ['type' => 'text'], 'sequence' => 999]);
    $before = count($delivered);
    $service->processPendingProviderMessages($deliver);
    $cancel = array_values(array_filter($GLOBALS['agentEvents'], static fn ($e) => str_starts_with($e['id'], 'wa:window:')));
    $check(count($delivered) === $before && count($cancel) === 1 && $cancel[0]['type'] === 'window_expired', 'Dispatcher cancel after the window closes records window_expired');

    $ids = array_column($events('message_in'), 'id');
    $check(count($ids) === count(array_unique($ids)) && count($ids) === 9, 'One message_in per inbound customer message');

    // Never changes behaviour: a throwing recorder does not break processing.
    $GLOBALS['throwTelemetry'] = true;
    $send('IN.Fourth', 'text', 'Hi');
    $GLOBALS['throwTelemetry'] = false;
    $check(($chatOf('IN.Fourth')['node'] ?? '') === 'main' && count($delivered) === $before + 1, 'A failing telemetry recorder does not change processing or delivery');

    echo "WhatsApp telemetry, lease audit and credentials: {$count} assertions passed\n";
}
