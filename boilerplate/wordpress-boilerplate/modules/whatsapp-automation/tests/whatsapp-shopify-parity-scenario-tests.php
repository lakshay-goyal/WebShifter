<?php

declare(strict_types=1);
// Shopify parity scenarios for the one-time chatbot (ported from shopify-boilerplate tests/whatsapp-automation/
// runtime.test.ts and runtime-v2.test.ts): real button/list callbacks, fail-closed imports, the agent-exported
// fixtures importing as drafts and running the order lookup, and the runtime-profile contract. In-memory $wpdb
// double; no WordPress, database or network.
// Run: php modules/whatsapp-automation/tests/whatsapp-shopify-parity-scenario-tests.php

namespace {
    define('AUTH_KEY', 'test-auth-key');
    define('SECURE_AUTH_KEY', 'test-secure-auth-key');
    define('ARRAY_A', 'ARRAY_A');

    function wp_json_encode($value, $flags = 0) { return json_encode($value, $flags); }
    function get_current_blog_id() { return 1; }
    function agency_setting($module, $key, $default = null) { return $default; }
    function get_option($key, $default = false) { return $default; }
    function rest_url($path = '') { return 'https://shop.example/wp-json/' . $path; }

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
}

namespace Agency\Modules\WhatsAppAutomation\Tests {
    use Agency\Agents\AgentSecretBox;
    use Agency\Modules\WhatsAppAutomation\WhatsAppChatbotConversationResponder as Responder;
    use Agency\Modules\WhatsAppAutomation\WhatsAppChatbotWorkflowEngine as Engine;
    use Agency\Modules\WhatsAppEngine\WhatsAppConversationOrchestrator as Orchestrator;
    use Agency\Modules\WhatsAppEngine\WhatsAppConversationRecordRepository as Repository;

    $count = 0;
    $check = static function (bool $condition, string $message) use (&$count): void {
        if (!$condition) {
            throw new \RuntimeException('FAIL: ' . $message);
        }
        $count++;
    };
    $rejected = static function (callable $fn): bool {
        try {
            $fn();
            return false;
        } catch (\InvalidArgumentException | \RuntimeException | \TypeError) {
            return true;
        }
    };

    AgentSecretBox::$keysOverride = ['k1' => str_repeat("\x01", 32)];
    $credentials = ['appId' => '111111', 'wabaId' => '222222', 'phoneId' => '333333', 'apiVersion' => 'v27.0', 'token' => 'TEST_TOKEN_123', 'appSecret' => str_repeat('a', 32), 'verifyToken' => 'verify'];
    $account = '222222:333333';
    $contact = '15550001111';
    $id = Orchestrator::buildWhatsAppConversationId($contact, $account);
    $contracts = __DIR__ . '/../../../contracts/agency/whatsapp';
    $fixture = json_decode((string) file_get_contents(__DIR__ . '/fixture.json'), true, 512, JSON_THROW_ON_ERROR);
    $exported = json_decode((string) file_get_contents($contracts . '/fixtures/northstar-demo.bundle.json'), true, 512, JSON_THROW_ON_ERROR);

    /** Fresh store, draft saved and published from $bundle, verified connection with sending on. */
    $published = static function (array $bundle, array $settings = []) use ($credentials): array {
        $GLOBALS['wpdb']->rows = [];
        $store = new Repository();
        $responder = new Responder();
        $service = new Orchestrator($store, $responder);
        $draft = $service->saveWhatsAppWorkflowDraft($bundle, '');
        $service->publishSavedWorkflowDraft($draft['etag']);
        $service->saveWhatsAppBusinessAccountConnection($credentials, 30);
        $connection = $store->findRecordById('connection');
        $connection['verifiedAt'] = $connection['webhookVerifiedAt'] = $connection['subscribedAt'] = Engine::getCurrentTimeInMilliseconds();
        $store->saveRecord('connection', 'connection', '', $connection);
        $service->setWorkflowSendingEnabled(true);
        if ($settings) {
            $service->saveWhatsAppRuntimeSettings($settings);
        }
        return [$store, $service, $responder];
    };
    $webhook = static function (string $messageId, array $message) use ($credentials, $contact): array {
        $value = ['messaging_product' => 'whatsapp', 'metadata' => ['phone_number_id' => $credentials['phoneId']], 'messages' => [$message + ['id' => $messageId, 'from' => $contact, 'timestamp' => (string) time()]]];
        return ['object' => 'whatsapp_business_account', 'entry' => [['id' => $credentials['wabaId'], 'changes' => [['field' => 'messages', 'value' => $value]]]]];
    };
    $text = static fn (string $body): array => ['type' => 'text', 'text' => ['body' => $body]];
    $nodeOf = static fn (array $bundle, string $nodeId): array => array_values(array_filter($bundle['graph']['nodes'], static fn ($n) => $n['id'] === $nodeId))[0];

    // 4. A real interactive list/button reply keeps option, source and destination history; invalid picks are recorded.
    [$store, $service] = $published($fixture);
    $sent = [];
    $deliver = static function (array $c, array $payload) use (&$sent): string {
        $sent[] = $payload;
        return 'prompt-' . count($sent);
    };
    $service->recordIncomingWhatsAppWebhookEvents($webhook('selection-start', $text('Hello')), $credentials);
    $service->processPendingProviderMessages($deliver);
    $chat = $store->findRecordById($id);
    $node = $nodeOf($fixture, $chat['node']);
    $copy = array_values(array_filter($fixture['messages'], static fn ($m) => $m['id'] === $node['message_id'] && $m['locale'] === $chat['locale']))[0];
    $check(count($sent) === 1 && $node['type'] === 'menu', 'The first message opens the menu');
    $wire = $chat['choiceToken'] . ':0';
    $service->recordIncomingWhatsAppWebhookEvents($webhook('actual-selection', ['type' => 'interactive', 'context' => ['id' => 'prompt-1'], 'interactive' => ['type' => 'list_reply', 'list_reply' => ['id' => $wire, 'title' => 'Untrusted title']]]), $credentials);
    $service->processPendingProviderMessages($deliver);
    $messageFor = static function (string $providerId) use ($store, $id): ?array {
        foreach ($store->listRecords('message', $id, 100) as $row) {
            if (($row['value']['providerId'] ?? '') === $providerId) {
                return $row['value'];
            }
        }
        return null;
    };
    $message = $messageFor('actual-selection');
    $option = $node['options'][0];
    $check($message !== null && $message['body'] === $copy['labels'][$option['id']] && $message['body'] !== '[interactive]' && $message['body'] !== 'Untrusted title', 'History shows the authored option label, not the provider title');
    $check($message['selection']['accepted'] === true && $message['selection']['optionId'] === $option['id'], 'The selected option id is recorded');
    $check($message['selection']['sourceNode'] === $chat['node'] && $message['selection']['destination'] === $option['to'], 'Source and destination nodes are recorded');
    $interactions = array_column($store->listRecords('interaction', $id, 100), 'value');
    $check(count(array_filter($interactions, static fn ($i) => ($i['selection']['contextId'] ?? '') === 'prompt-1' && $i['sourceNode'] === $chat['node'] && $i['destinationNode'] === $option['to'])) === 1, 'The interaction keeps the replied-to prompt and the move');
    $check($store->findRecordById($id)['node'] === $option['to'], 'The conversation moved to the chosen branch');
    $service->recordIncomingWhatsAppWebhookEvents($webhook('stale-selection', ['type' => 'interactive', 'interactive' => ['type' => 'list_reply', 'list_reply' => ['id' => $wire]]]), $credentials);
    $service->processPendingProviderMessages($deliver);
    $stale = $messageFor('stale-selection');
    $check($stale !== null && $stale['selection']['accepted'] === false && $stale['selection']['optionId'] === null && $stale['body'] === 'Invalid or stale selection', 'A reply to an old prompt is recorded as an invalid selection');
    $current = $store->findRecordById($id);
    $service->recordIncomingWhatsAppWebhookEvents($webhook('out-of-range', ['type' => 'interactive', 'interactive' => ['type' => 'button_reply', 'button_reply' => ['id' => $current['choiceToken'] . ':99', 'title' => 'Nope']]]), $credentials);
    $service->processPendingProviderMessages($deliver);
    $invalid = $messageFor('out-of-range');
    $check($invalid !== null && $invalid['selection']['accepted'] === false && $invalid['selection']['wireId'] === $current['choiceToken'] . ':99', 'A button id outside the menu is recorded as an invalid selection');
    $queries = array_column($store->listRecords('query', $id, 100), 'value');
    $check(count(array_filter($queries, static fn ($q) => ($q['selection']['accepted'] ?? null) === false)) === 2, 'Invalid selections are kept in the query history');

    // 7. Malformed or unsupported workflows fail closed on import.
    $check(count($fixture['graph']['nodes']) === 26, 'The canonical agent fixture has 26 steps');
    $mutations = [
        'a step pointing at a missing step' => static function (array &$b): void { foreach ($b['graph']['nodes'] as &$n) { if ($n['id'] === 'faq') { $n['next'] = 'missing'; } } },
        'a lookup error that loops to itself' => static function (array &$b): void { foreach ($b['graph']['nodes'] as &$n) { if ($n['id'] === 'lookup_order') { $n['outcomes']['error'] = 'lookup_order'; } } },
        'a text message turned into buttons' => static function (array &$b): void { $b['messages'][0]['kind'] = 'buttons'; },
        'an undeclared variable' => static function (array &$b): void { $b['messages'][0]['body'] = '{{unbound}}'; },
        'an unconfirmed company fact' => static function (array &$b): void { $b['profile']['facts'][0]['status'] = 'needs_confirmation'; },
        'an unsupported bundle version' => static function (array &$b): void { $b['version'] = '2.0.0'; },
        'an unsupported step type' => static function (array &$b): void { $b['graph']['nodes'][0]['type'] = 'webhook'; },
    ];
    $GLOBALS['wpdb']->rows = [];
    $store = new Repository();
    $service = new Orchestrator($store, new Responder());
    $draft = $service->saveWhatsAppWorkflowDraft($fixture, '');
    foreach ($mutations as $label => $mutate) {
        $bad = $fixture;
        $mutate($bad);
        $check($rejected(static fn () => Engine::validateWhatsAppChatbotWorkflowPackage($bad)), 'Validator rejects ' . $label);
        $check($rejected(static fn () => $service->saveWhatsAppWorkflowDraft($bad, $draft['etag'])) && $store->findRecordById('draft') === $draft, 'Import of ' . $label . ' leaves the saved draft unchanged');
    }
    $unsupportedLookup = $exported;
    foreach ($unsupportedLookup['graph']['nodes'] as &$n) {
        if (($n['lookup'] ?? '') === 'order_status') {
            $n['lookup'] = 'refund_status';
        }
    }
    unset($n);
    $badProfile = $exported;
    $badProfile['meta']['runtime_profile'] = 'whatsapp/9';
    foreach (['a malformed (non-object) bundle' => 'not a bundle', 'an empty bundle' => [], 'an unsupported lookup' => $unsupportedLookup, 'an unknown runtime profile' => $badProfile] as $label => $bad) {
        $check($rejected(static fn () => $service->saveWhatsAppWorkflowDraft($bad, $draft['etag'])) && $store->findRecordById('draft') === $draft, 'Import of ' . $label . ' fails closed');
    }
    $check($store->findRecordById('published') === null, 'Failed imports never publish');

    // 8. The agent-exported fixtures import as drafts and run the order lookup.
    $GLOBALS['wpdb']->rows = [];
    $store = new Repository();
    $service = new Orchestrator($store, new Responder());
    $draft = $service->saveWhatsAppWorkflowDraft($fixture, '');
    $check(count($draft['bundle']['graph']['nodes']) === 26 && $store->findRecordById('published') === null, 'tests/fixture.json imports as a draft without publishing');
    $draft = $service->saveWhatsAppWorkflowDraft($exported, $draft['etag']);
    $check(($draft['bundle']['meta']['package_revision'] ?? '') === $exported['meta']['package_revision'] && ($draft['bundle']['meta']['runtime_profile'] ?? '') === 'whatsapp/2', 'The contract fixture keeps its meta as a draft');
    $check($store->findRecordById('published') === null, 'Importing never publishes');
    $lookupNode = array_values(array_filter($draft['bundle']['graph']['nodes'], static fn ($n) => $n['type'] === 'lookup'))[0];
    $check(($lookupNode['lookup'] ?? '') === 'order_status', 'The contract fixture uses the order_status lookup');
    [$store, $service, $responder] = $published($exported, ['order_lookup_enabled' => true]);
    $asked = [];
    $responder->orderStatusLookup = static function (array $inputs, string $phone) use (&$asked): array {
        $asked[] = [$inputs, $phone];
        return ['outcome' => 'found', 'values' => ['order.number' => '#DEMO-100', 'order.status' => 'paid', 'order.fulfillment_status' => 'fulfilled', 'order.tracking_url' => 'https://track.example/100']];
    };
    $sent = [];
    $service->recordIncomingWhatsAppWebhookEvents($webhook('order-hello', $text('Hello')), $credentials);
    $service->processPendingProviderMessages($deliver);
    $chat = $store->findRecordById($id);
    $menu = $nodeOf($exported, $chat['node']);
    $orderIndex = array_search('order', array_column($menu['options'], 'id'), true);
    $service->recordIncomingWhatsAppWebhookEvents($webhook('order-pick', ['type' => 'interactive', 'interactive' => ['type' => 'list_reply', 'list_reply' => ['id' => $chat['choiceToken'] . ':' . $orderIndex]]]), $credentials);
    $service->processPendingProviderMessages($deliver);
    $service->recordIncomingWhatsAppWebhookEvents($webhook('order-number', $text('DEMO-100')), $credentials);
    $service->processPendingProviderMessages($deliver);
    $check(count($asked) === 1 && ($asked[0][0]['order_number'] ?? '') === 'DEMO-100' && $asked[0][1] === $contact, 'The order lookup runs with the captured number and the WhatsApp phone');
    $bodies = implode("\n", array_map(static fn ($p) => json_encode($p, JSON_UNESCAPED_SLASHES), $sent));
    $check(str_contains($bodies, '#DEMO-100') && str_contains($bodies, 'https://track.example/100'), 'The verified order status is sent to the customer');
    $check(in_array('order_result', array_merge(...array_column(array_column($store->listRecords('transition', $id, 100), 'value'), 'nodes')), true), 'The conversation passed through order_result');

    // 9. Engine limits match runtime-profile.v2.json, and the vendored contract equals agents/contracts.
    $profile = json_decode((string) file_get_contents($contracts . '/runtime-profile.v2.json'), true, 512, JSON_THROW_ON_ERROR);
    $limits = $profile['limits'];
    $check($profile['profile'] === Engine::RUNTIME_PROFILE, 'Runtime profile name matches');
    $check($profile['runtime_variables']['keys'] === Engine::RUNTIME_VARIABLE_KEYS, 'Runtime variable keys match');
    $check(array_keys($profile['lookups']) === array_keys(Engine::LOOKUPS), 'Supported lookups match');
    $check(array_keys($profile['lookups']['order_status']['outcomes']) === Engine::LOOKUPS['order_status']['outcomes'] && $profile['lookups']['order_status']['outputs'] === Engine::LOOKUP_OUTPUT_KEYS, 'order_status outcomes and outputs match');
    $accepts = static function (callable $mutate) use ($fixture): bool {
        $b = $fixture;
        $mutate($b);
        try {
            Engine::validateWhatsAppChatbotWorkflowPackage($b);
            return true;
        } catch (\InvalidArgumentException) {
            return false;
        }
    };
    $steps = static fn (int $n) => static function (array &$b) use ($n): void { $b['graph']['max_auto_steps'] = $n; };
    $check($accepts($steps($limits['max_auto_steps']['max'])) && !$accepts($steps($limits['max_auto_steps']['max'] + 1)) && $accepts($steps($limits['max_auto_steps']['min'])) && !$accepts($steps($limits['max_auto_steps']['min'] - 1)), 'max_auto_steps bounds match the contract');
    $fact = static fn (int $length) => static function (array &$b) use ($length): void { $b['profile']['facts'][] = ['id' => 'f' . str_repeat('x', $length - 1), 'text' => 'Extra fact', 'status' => 'confirmed']; };
    $check($accepts($fact($limits['id_length'])) && !$accepts($fact($limits['id_length'] + 1)), 'id_length matches the contract');
    $alias = static fn (int $length) => static function (array &$b) use ($length): void { $b['graph']['keywords']['menu'][] = str_repeat('m', $length); };
    $check($accepts($alias($limits['keyword_length'])) && !$accepts($alias($limits['keyword_length'] + 1)), 'keyword_length matches the contract');
    $factText = static fn (int $length) => static function (array &$b) use ($length): void { $b['profile']['facts'][] = ['id' => 'unused_fact', 'text' => str_repeat('t', $length), 'status' => 'confirmed']; };
    $check($accepts($factText($limits['fact_text'])) && !$accepts($factText($limits['fact_text'] + 1)), 'fact_text matches the contract');
    $canonical = __DIR__ . '/../../../../../agents/contracts/whatsapp';
    if (is_dir($canonical)) {
        $files = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($canonical, \FilesystemIterator::SKIP_DOTS));
        $compared = 0;
        foreach ($files as $file) {
            $relative = substr($file->getPathname(), strlen($canonical));
            $check(is_file($contracts . $relative) && file_get_contents($contracts . $relative) === file_get_contents($file->getPathname()), 'Vendored contracts/agency/whatsapp' . $relative . ' equals agents/contracts');
            $compared++;
        }
        $check($compared >= 3, 'The canonical contract files were found');
        echo "Compared {$compared} vendored contract files with agents/contracts/whatsapp\n";
    } else {
        echo "agents/contracts not present (client repository): vendored contract comparison skipped\n";
    }

    echo "WhatsApp automation Shopify parity scenarios: {$count} assertions passed\n";
}
