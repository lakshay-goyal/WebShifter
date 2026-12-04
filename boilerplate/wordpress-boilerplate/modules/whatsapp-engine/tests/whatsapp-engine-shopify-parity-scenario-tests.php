<?php

declare(strict_types=1);
// Shopify parity scenarios for the engine (ported from shopify-boilerplate tests/whatsapp-automation/runtime.test.ts):
// exact webhook challenge, erasure during an in-flight send, unmatched receipts, approved template campaigns and
// retention after disconnect. In-memory $wpdb double and WP_REST_* stand-ins; no WordPress, database or network.
// Run: php modules/whatsapp-engine/tests/whatsapp-engine-shopify-parity-scenario-tests.php

namespace {
    define('ABSPATH', __DIR__ . '/');
    define('AUTH_KEY', 'test-auth-key');
    define('SECURE_AUTH_KEY', 'test-secure-auth-key');
    define('ARRAY_A', 'ARRAY_A');

    $GLOBALS['options'] = [];
    $GLOBALS['logs'] = [];
    function wp_json_encode($value, $flags = 0) { return json_encode($value, $flags); }
    function get_current_blog_id() { return 1; }
    function agency_setting($module, $key, $default = null) { return $default; }
    function agency_log($module, $message) { $GLOBALS['logs'][] = $message; }
    function get_option($key, $default = false) { return $GLOBALS['options'][$key] ?? $default; }
    function rest_url($path = '') { return 'https://shop.example/wp-json/' . $path; }
    function add_action(...$args) {}
    function add_filter(...$args) {}
    function apply_filters($hook, $value) { return $value; }
    function esc_html($text) { return htmlspecialchars((string) $text, ENT_QUOTES); }
    function wp_next_scheduled($hook) { return false; }
    function wp_schedule_single_event($at, $hook) { return true; }

    final class WP_REST_Request
    {
        private array $params = [];
        private array $headers = [];
        private string $body = '';
        public function __construct(private string $method = 'GET', private string $route = '') {}
        public function set_param(string $key, $value): void { $this->params[$key] = $value; }
        public function get_param(string $key) { return $this->params[$key] ?? null; }
        public function set_header(string $key, string $value): void { $this->headers[strtolower($key)] = $value; }
        public function get_header(string $key) { return $this->headers[strtolower($key)] ?? null; }
        public function set_body(string $body): void { $this->body = $body; }
        public function get_body(): string { return $this->body; }
        public function get_route(): string { return $this->route; }
        public function get_method(): string { return $this->method; }
    }

    final class WP_REST_Response
    {
        public function __construct(private $data = null, private int $status = 200, public array $headers = []) {}
        public function get_data() { return $this->data; }
        public function get_status(): int { return $this->status; }
    }

    final class WP_REST_Server {}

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

        /** marketing-data's history table (customer links) is a separate table; erasure deletes from it via delete(). */
        public function delete(string $table, array $where) { return 1; }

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
    require_once __DIR__ . '/../src/whatsapp-engine-wordpress-plugin.php';
}

namespace Agency\Modules\WhatsAppEngine\Tests {
    use Agency\Agents\AgentSecretBox;
    use Agency\Modules\WhatsAppEngine\ApprovedWhatsAppTemplateCampaignManager as Campaigns;
    use Agency\Modules\WhatsAppEngine\WhatsAppCloudApiClient as Client;
    use Agency\Modules\WhatsAppEngine\WhatsAppConversationOrchestrator as Orchestrator;
    use Agency\Modules\WhatsAppEngine\WhatsAppConversationRecordRepository as Repository;
    use Agency\Modules\WhatsAppEngine\WhatsAppEngineWordPressPlugin as Plugin;
    use Agency\Modules\WhatsAppEngine\WhatsAppMessagingPrimitives as Primitives;

    $count = 0;
    $check = static function (bool $condition, string $message) use (&$count): void {
        if (!$condition) {
            throw new \RuntimeException('FAIL: ' . $message);
        }
        $count++;
    };
    $throws = static function (callable $fn, string $needle, string $message) use ($check): void {
        try {
            $fn();
        } catch (\Throwable $e) {
            $check(str_contains($e->getMessage(), $needle), $message . ' (got: ' . $e->getMessage() . ')');
            return;
        }
        $check(false, $message . ' (nothing thrown)');
    };

    AgentSecretBox::$keysOverride = ['k1' => str_repeat("\x01", 32)];
    $credentials = ['appId' => '111111', 'wabaId' => '222222', 'phoneId' => '333333', 'apiVersion' => 'v27.0', 'token' => 'TEST_TOKEN_123', 'appSecret' => str_repeat('a', 32), 'verifyToken' => 'test-verify-token'];
    $account = '222222:333333';
    $contact = '15550001111';

    /** Fresh store with a verified, active connection (and retention preferences), like Shopify's configured(). */
    $configured = static function () use ($credentials): array {
        $GLOBALS['wpdb']->rows = [];
        $store = new Repository();
        $service = new Orchestrator($store);
        $service->saveWhatsAppBusinessAccountConnection($credentials, 30);
        $connection = $store->findRecordById('connection');
        $now = Primitives::getCurrentTimeInMilliseconds();
        $connection['verifiedAt'] = $connection['webhookVerifiedAt'] = $connection['subscribedAt'] = $now;
        $store->saveRecord('connection', 'connection', '', $connection);
        $service->setWorkflowSendingEnabled(true);
        return [$store, $service];
    };
    $webhook = static function (string $id, string $text = 'Hello', array $statuses = []) use ($credentials, $contact): array {
        $value = ['messaging_product' => 'whatsapp', 'metadata' => ['phone_number_id' => $credentials['phoneId']], 'messages' => $id === '' ? [] : [['id' => $id, 'from' => $contact, 'timestamp' => (string) time(), 'type' => 'text', 'text' => ['body' => $text]]], 'statuses' => $statuses];
        return ['object' => 'whatsapp_business_account', 'entry' => [['id' => $credentials['wabaId'], 'changes' => [['field' => 'messages', 'value' => $value]]]]];
    };
    $id = Orchestrator::buildWhatsAppConversationId($contact, $account);

    // 1. Webhook GET returns the exact hub.challenge and rejects a bad verify token; POST checks the signature.
    [$store, $service] = $configured();
    $plugin = new Plugin($service);
    $verification = static function (string $token, string $challenge = '12345', bool $phpStyle = true): \WP_REST_Request {
        $request = new \WP_REST_Request('GET', Plugin::ROUTE);
        // PHP turns ?hub.mode= into $_GET['hub_mode']; the route must accept both spellings.
        $prefix = $phpStyle ? 'hub_' : 'hub.';
        $request->set_param($prefix . 'mode', 'subscribe');
        $request->set_param($prefix . 'verify_token', $token);
        $request->set_param($prefix . 'challenge', $challenge);
        return $request;
    };
    $store->saveRecord('connection', 'connection', '', array_merge($store->findRecordById('connection'), ['webhookVerifiedAt' => 0]));
    $ok = $verification('test-verify-token');
    $check($plugin->verifyMetaWebhookChallengePermission($ok), 'The right verify token passes the route permission');
    $response = $plugin->respondToMetaWebhookVerificationChallenge($ok);
    $check($response->get_status() === 200 && $response->get_data() === '12345', 'GET returns 200 with the exact hub.challenge string');
    $check(($response->headers['Content-Type'] ?? '') === 'text/plain', 'The challenge is served as text/plain');
    ob_start();
    $served = $plugin->serveMetaVerificationChallengeAsPlainText(false, $response, $ok, new \WP_REST_Server());
    $body = ob_get_clean();
    $check($served === true && $body === '12345', 'The REST server echoes the bare challenge, not a JSON string');
    $check(!empty($store->findRecordById('connection')['webhookVerifiedAt']), 'A valid challenge records webhook verification');
    $check($plugin->respondToMetaWebhookVerificationChallenge($verification('test-verify-token', '67890', false))->get_data() === '67890', 'Dotted hub.* parameters work too');
    $wrong = $verification('wrong');
    $check(!$plugin->verifyMetaWebhookChallengePermission($wrong) && $plugin->respondToMetaWebhookVerificationChallenge($wrong)->get_status() === 403, 'A bad verify token is rejected with 403');
    $check(!$plugin->verifyMetaWebhookChallengePermission($verification('test-verify-token', '12345<script>')), 'A non-numeric challenge is rejected');
    $raw = json_encode($webhook('wamid.handler'));
    $post = new \WP_REST_Request('POST', Plugin::ROUTE);
    $post->set_body($raw);
    $post->set_header('x-hub-signature-256', 'sha256=' . str_repeat('0', 64));
    $check($plugin->captureVerifiedMetaWebhookEvents($post)->get_status() === 403 && $store->listRecords('inbound', null, 50) === [], 'A bad signature is rejected and nothing is stored');
    $post->set_header('x-hub-signature-256', 'sha256=' . hash_hmac('sha256', $raw, $credentials['appSecret']));
    $check($plugin->captureVerifiedMetaWebhookEvents($post)->get_status() === 200 && count($store->listRecords('inbound', null, 50)) === 1, 'A signed webhook is accepted and stored once');
    $check($store->findRecordById($id) !== null, 'The signed message is processed inline into the inbox');
    $store->deleteRecordById('connection');
    $check($plugin->respondToMetaWebhookVerificationChallenge($ok)->get_status() === 403, 'Without a connection every challenge is refused');

    // 2. Erasing a customer while a send is in flight cannot revive the conversation or its messages.
    [$store, $service] = $configured();
    $service->recordIncomingWhatsAppWebhookEvents($webhook('wamid.in-flight-erase'), $credentials);
    $service->processPendingProviderMessages(static fn () => 'unused');
    $service->applyWhatsAppSupportInboxAction($id, 'takeover', 'staff-1');
    $service->applyWhatsAppSupportInboxAction($id, 'reply', 'staff-1', 'It ships today.');
    $calls = 0;
    $result = $service->processPendingProviderMessages(static function () use ($store, $service, $id, &$calls): string {
        $calls++;
        // The provider call outlives the worker lease, so the privacy eraser takes the lock over and erases.
        $lease = $store->findRecordById('lock');
        $store->saveRecord('lock', 'lock', '', array_merge($lease, ['expiresAt' => 0]));
        $service->eraseStoredCustomerHistory($id);
        return 'wamid.accepted-before-erasure';
    });
    $check($calls === 1, 'The queued human reply reached the provider once');
    $check($store->findRecordById($id) === null, 'The erased conversation is not recreated');
    $check($store->listRecords('message', $id, 50) === [] && $store->listRecords('query', $id, 50) === [] && $store->listRecords('provider', $id, 50) === [], 'No message, query or provider-id record is revived for the erased contact');
    $check(array_filter($store->listRecords('outbox', null, 50), static fn ($r) => $r['value']['conversationId'] === $id) === [], 'No outbox row is revived for the erased contact');
    $check($store->findRecordById('erased:' . $id) !== null && $store->findRecordById('lock') === null, 'The erasure tombstone stays and no lock is left behind');
    $check($service->recordIncomingWhatsAppWebhookEvents($webhook('wamid.in-flight-erase'), $credentials) === 0, 'The erased message cannot be replayed by a webhook retry');
    [$store, $service] = $configured();
    $service->recordIncomingWhatsAppWebhookEvents($webhook('wamid.erase-then-fail'), $credentials);
    $service->processPendingProviderMessages(static fn () => 'unused');
    $service->applyWhatsAppSupportInboxAction($id, 'takeover', 'staff-1');
    $service->applyWhatsAppSupportInboxAction($id, 'reply', 'staff-1', 'Checking now.');
    $result = $service->processPendingProviderMessages(static function () use ($store, $service, $id): string {
        $store->saveRecord('lock', 'lock', '', array_merge($store->findRecordById('lock'), ['expiresAt' => 0]));
        $service->eraseStoredCustomerHistory($id);
        throw new \RuntimeException('Provider timed out');
    });
    $check($result['held'] === 1 && $store->listRecords('message', $id, 50) === [] && $store->listRecords('outbox', 'held', 50) === [], 'An unconfirmed send after erasure is not revived as a held message');

    // 3. Unmatched provider receipts cannot starve customer messages in the same or the next batch.
    [$store, $service] = $configured();
    $store->insertRecordIfMissing('unmatched-status', 'inbound', 'pending', ['kind' => 'status', 'id' => 'unknown', 'providerId' => 'wamid.external', 'status' => 'read', 'timestamp' => Primitives::getCurrentTimeInMilliseconds(), 'errorCode' => null]);
    $service->recordIncomingWhatsAppWebhookEvents($webhook('wamid.after-unknown-status', 'Where is my order?', [['id' => 'wamid.never-sent', 'status' => 'delivered', 'timestamp' => (string) time()]]), $credentials);
    $service->processPendingProviderMessages(static fn () => 'unused');
    $check(count($store->listRecords('inbound', 'unmatched', 50)) === 2, 'Receipts for unknown message ids are parked as unmatched');
    $check(($store->findRecordById($id)['status'] ?? '') === 'waiting_for_human' && count($store->listRecords('message', $id, 50)) === 1, 'The customer message in the same batch still reaches the inbox');
    $service->applyWhatsAppSupportInboxAction($id, 'takeover', 'staff-1');
    $service->applyWhatsAppSupportInboxAction($id, 'reply', 'staff-1', 'On its way.');
    $sent = 0;
    $service->processPendingProviderMessages(static function () use (&$sent): string {
        $sent++;
        return 'wamid.normal';
    });
    $check($sent === 1 && count($store->listRecords('inbound', 'unmatched', 50)) === 2, 'Retried unmatched receipts do not block the next send');
    $service->recordIncomingWhatsAppWebhookEvents($webhook('wamid.next-batch', 'Thanks'), $credentials);
    $service->processPendingProviderMessages(static fn () => 'unused');
    $check(count($store->listRecords('message', $id, 50)) === 3, 'A later customer message is processed while receipts stay unmatched');

    // 5. Approved template campaigns need consent and review, may send outside 24 hours and cannot bypass STOP.
    [$store, $service] = $configured();
    $service->recordIncomingWhatsAppWebhookEvents($webhook('wamid.campaign-start'), $credentials);
    $service->processPendingProviderMessages(static fn () => 'unused');
    $chat = $store->findRecordById($id);
    $chat['lastCustomerAt'] = Primitives::getCurrentTimeInMilliseconds() - 2 * 86400000;
    $store->saveRecord($id, 'conversation', '', $chat);
    $check(!Primitives::canSendWhatsAppCustomerServiceReply($chat), 'The customer-service window has closed');
    $template = ['id' => '900001', 'name' => 'marketing_notice', 'language' => 'en_US', 'status' => 'APPROVED', 'category' => 'MARKETING', 'components' => [['type' => 'BODY', 'text' => 'Hello {{1}}, this is your requested update.']]];
    $lookup = static fn () => ['data' => [$template]];
    $input = ['name' => 'marketing_notice', 'language' => 'en_US', 'body' => ['Sam'], 'header' => '', 'recipients' => [$id]];
    $campaigns = new Campaigns($store);
    $throws(static fn () => $campaigns->createApprovedWhatsAppCampaignReview($input, 'owner', $lookup), 'consent', 'A review without recorded consent is refused');
    $throws(static fn () => $service->queueReviewedWhatsAppTemplateCampaign('never-reviewed', 'owner'), 'Review the campaign', 'A campaign cannot be queued without a review');
    $campaigns->recordWhatsAppMarketingConsent($id, true, 'Customer opted in through the account form', 'owner');
    $review = $campaigns->createApprovedWhatsAppCampaignReview($input, 'owner', $lookup);
    $check(str_contains($review['body'], 'Hello Sam'), 'The review renders the approved template');
    $service->queueReviewedWhatsAppTemplateCampaign($review['id'], 'owner');
    $service->queueReviewedWhatsAppTemplateCampaign($review['id'], 'owner');
    $check(count($store->listRecords('outbox', 'pending', 50)) === 1, 'Queuing the same review twice queues one send');
    $payloads = [];
    $service->processPendingProviderMessages(static function (array $c, array $payload) use (&$payloads): string {
        $payloads[] = $payload;
        return 'wamid.campaign';
    });
    $check(count($payloads) === 1 && $payloads[0]['type'] === 'template' && $payloads[0]['template']['name'] === 'marketing_notice', 'An approved template is sent after the 24-hour window');
    $throws(static fn () => Campaigns::compileApprovedWhatsAppTextTemplate(array_merge($template, ['status' => 'PENDING']), ['Sam']), 'approved', 'An unapproved template is refused');
    $second = $campaigns->createApprovedWhatsAppCampaignReview($input, 'owner', $lookup);
    $service->queueReviewedWhatsAppTemplateCampaign($second['id'], 'owner');
    $chat = $store->findRecordById($id);
    $chat['status'] = 'suppressed';
    $store->saveRecord($id, 'conversation', '', $chat);
    $service->processPendingProviderMessages(static function (): string {
        throw new \RuntimeException('Suppressed customer must not be sent a campaign');
    });
    $check(count(array_filter($store->listRecords('outbox', 'done', 50), static fn ($r) => $r['value']['state'] === 'cancelled')) === 1, 'STOP after queuing cancels the campaign send');
    $throws(static fn () => $campaigns->recordWhatsAppMarketingConsent($id, true, 'Owner checked a box', 'owner'), 'STOP', 'An admin consent checkbox cannot override STOP');
    $third = ['id' => 'stale-review', 'recipients' => [$id], 'generation' => $store->findRecordById('connection')['generation'], 'at' => Primitives::getCurrentTimeInMilliseconds(), 'template' => ['name' => 'marketing_notice', 'language' => ['code' => 'en_US']], 'body' => 'Hello'];
    $store->saveRecord('campaign-review:stale-review', 'campaign-review', '', $third);
    $throws(static fn () => $service->queueReviewedWhatsAppTemplateCampaign('stale-review', 'owner'), 'consent', 'A review cannot be queued for an opted-out recipient');

    // 6. Retention erases expired conversations even after the account is disconnected.
    [$store, $service] = $configured();
    $service->recordIncomingWhatsAppWebhookEvents($webhook('wamid.old'), $credentials);
    $service->processPendingProviderMessages(static fn () => 'unused');
    $chat = $store->findRecordById($id);
    $chat['lastCustomerAt'] = Primitives::getCurrentTimeInMilliseconds() - 31 * 86400000;
    $store->saveRecord($id, 'conversation', '', $chat);
    $other = Orchestrator::buildWhatsAppConversationId('15550002222', $account);
    $store->saveRecord($other, 'conversation', '', ['id' => $other, 'contact' => '15550002222', 'account' => $account, 'status' => 'waiting_for_human', 'lastCustomerAt' => Primitives::getCurrentTimeInMilliseconds()]);
    $service->disconnectWhatsAppBusinessAccount();
    $check($store->findRecordById('connection') === null, 'The account is disconnected');
    $service->eraseExpiredWhatsAppConversationHistory();
    $check($store->findRecordById($id) === null && $store->listRecords('message', $id, 50) === [], 'The expired conversation and its messages are erased after disconnect');
    $check($store->findRecordById($other) !== null, 'A conversation inside the retention period is kept');

    echo "WhatsApp engine Shopify parity scenarios: {$count} assertions passed\n";
}
