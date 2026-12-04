<?php

declare(strict_types=1);

namespace Agency\Modules\WhatsAppEngine;

require_once __DIR__ . '/../../marketing-data/src/whatsapp-customer-account-linking.php';

require_once __DIR__ . '/whatsapp-messaging-primitives.php';
require_once __DIR__ . '/whatsapp-conversation-record-repository.php';
require_once __DIR__ . '/whatsapp-cloud-api-client.php';
require_once __DIR__ . '/whatsapp-conversation-responder.php';
require_once __DIR__ . '/approved-whatsapp-template-campaigns.php';

/** Coordinate support interactions, incoming queues, approved campaigns, message dispatch and (with a responder) authored flow revisions. */
final class WhatsAppConversationOrchestrator
{

    /** @var null|\Closure(): ?WhatsAppConversationResponder Registered by the one-time chatbot module when it is composed. */
    private static ?\Closure $defaultResponderFactory = null;

    private ?WhatsAppConversationResponder $responder;

    private bool $responderResolved;

    /** @var null|callable(string): mixed Test seam: conversation id -> linked WordPress user id (marketing-data 'link' record). */
    public $linkedCustomerLookup = null;

    /** Agency Agents telemetry collected inside a transaction; recorded only after it commits. */
    private array $pendingTelemetry = [];

    public function __construct(public readonly WhatsAppConversationRecordRepository $store, ?WhatsAppConversationResponder $responder = null)
    {
        $this->responder = $responder;
        $this->responderResolved = $responder !== null;
    }

    /** Let an authoring module (whatsapp-automation) answer conversations through published flows. */
    public static function useDefaultConversationResponder(?callable $factory): void
    {
        self::$defaultResponderFactory = $factory === null ? null : \Closure::fromCallable($factory);
    }

    /** The authored-flow layer, resolved lazily so module load order does not matter; null on Premium/engine-only sites. */
    public function conversationResponder(): ?WhatsAppConversationResponder
    {
        if (!$this->responderResolved) {
            $this->responderResolved = true;
            $made = self::$defaultResponderFactory ? (self::$defaultResponderFactory)() : null;
            $this->responder = $made instanceof WhatsAppConversationResponder ? $made : null;
        }
        return $this->responder;
    }

    private function requireConversationResponder(): WhatsAppConversationResponder
    {
        return $this->conversationResponder() ?? throw new \RuntimeException('Chatbot flows need the one-time WhatsApp automation module, which is not part of this site');
    }

    /** Queue one telemetry event; no-op unless Agency Agents telemetry is loaded. */
    private function queueTelemetry(string $type, string $id, array $chat, array $attrs = [], ?string $step = null): void
    {
        if (!function_exists('agency_record_agent_event')) {
            return;
        }
        $this->pendingTelemetry[] = ['type' => $type, 'id' => $id, 'conversation' => (string) ($chat['id'] ?? ''), 'revision' => (string) ($chat['revision'] ?? ''), 'phone' => (string) ($chat['phone'] ?? ''), 'contact' => (string) ($chat['contact'] ?? ''), 'attrs' => $attrs, 'step' => $step];
    }

    /** Run $fn, then record the telemetry it queued; on failure the queued events are discarded. Nesting-safe. */
    private function withTelemetry(callable $fn): mixed
    {
        $outer = $this->pendingTelemetry;
        $this->pendingTelemetry = [];
        try {
            $result = $fn();
        } catch (\Throwable $error) {
            $this->pendingTelemetry = $outer;
            throw $error;
        }
        $events = $this->pendingTelemetry;
        $this->pendingTelemetry = $outer;
        $linked = [];
        foreach ($events as $event) {
            try {
                $conversation = $event['conversation'];
                if (!array_key_exists($conversation, $linked)) {
                    $linked[$conversation] = $this->findLinkedWordPressUserId($conversation);
                }
                $row = ['id' => $event['id'], 'agent' => 'whatsapp', 'type' => $event['type'], 'package_rev' => $event['revision'] !== '' ? $event['revision'] : null, 'attrs' => ['c' => substr(substr($conversation, strlen('conversation:')), 0, 16)] + $event['attrs'], 'customer' => $linked[$conversation] > 0 ? $linked[$conversation] : ['phone' => $event['phone'] !== '' ? $event['phone'] : $event['contact']]];
                if ($event['step'] !== null) {
                    $row['step_id'] = $event['step'];
                }
                agency_record_agent_event($row);
            } catch (\Throwable) {
            }
        }
        return $result;
    }

    private function findLinkedWordPressUserId(string $conversationId): int
    {
        try {
            if ($this->linkedCustomerLookup !== null) {
                return (int) ($this->linkedCustomerLookup)($conversationId);
            }
            if ($conversationId === '' || !class_exists(\Agency\Modules\MarketingData\MarketingHistoryRecordRepository::class)) {
                return 0;
            }
            $link = (new \Agency\Modules\MarketingData\MarketingHistoryRecordRepository())->findRecordById($conversationId);
            return is_array($link) && is_numeric($link['customerId'] ?? null) ? (int) $link['customerId'] : 0;
        } catch (\Throwable) {
            return 0;
        }
    }

    /** node_entered / fallback_hit / window_expired / resolved / handoff / consent events for one engine turn. */
    private function queueTurnTelemetry(string $key, ?array $previous, array $chat, array $transitions, ?array $bundle, array $lookups = []): void
    {
        if (!function_exists('agency_record_agent_event')) {
            return;
        }
        $handlers = $bundle['graph']['handlers'] ?? [];
        $nodes = array_column($bundle['graph']['nodes'] ?? [], null, 'id');
        $afterHours = false;
        $resolved = false;
        foreach ($transitions as $i => $node) {
            if ($node === 'expired') {
                $this->queueTelemetry('window_expired', 'wa:expired:' . $key, $chat);
                continue;
            }
            if (in_array($node, ['opted_out', 'opted_in', 'timeout'], true)) {
                continue;
            }
            $this->queueTelemetry('node_entered', 'wa:node:' . $key . ':' . $i, $chat, [], (string) $node);
            if ($node === ($handlers['unknown'] ?? null) || $node === ($handlers['unsupported'] ?? null)) {
                $this->queueTelemetry('fallback_hit', 'wa:fallback:' . $key . ':' . $i, $chat, ['reason' => $node === ($handlers['unknown'] ?? null) ? 'unknown' : 'unsupported'], (string) $node);
            }
            $afterHours = $afterHours || $node === ($handlers['after_hours'] ?? null);
            $resolved = $resolved || (($nodes[$node]['type'] ?? '') === 'end' && !in_array($node, [$handlers['stop'] ?? null, $handlers['expired'] ?? null], true));
        }
        foreach ($lookups as $n => $lookup) {
            if (in_array($lookup['outcome'], ['error', 'not_found'], true)) {
                $this->queueTelemetry('fallback_hit', 'wa:lookup:' . $key . ':' . $n, $chat, ['reason' => 'lookup_' . $lookup['outcome']], (string) $lookup['node']);
            }
        }
        if (($chat['status'] ?? '') === 'waiting_for_human' && ($previous['status'] ?? null) !== 'waiting_for_human') {
            $this->queueTelemetry('handoff', 'wa:handoff:' . $key, $chat, ['by' => 'bot', 'after_hours' => $afterHours], (string) ($chat['node'] ?? ''));
        }
        if ($resolved) {
            $this->queueTelemetry('resolved', 'wa:resolved:' . $key, $chat, ['by' => 'bot']);
        }
        $consent = $chat['consent']['status'] ?? null;
        if ($consent !== ($previous['consent']['status'] ?? null) && in_array($consent, ['opted_out', 'opted_in'], true)) {
            $this->queueTelemetry($consent === 'opted_out' ? 'opt_out' : 'opt_in', 'wa:consent:' . $key, $chat);
        } elseif (($chat['status'] ?? '') === 'suppressed' && ($previous['status'] ?? null) !== 'suppressed') {
            $this->queueTelemetry('opt_out', 'wa:consent:' . $key, $chat);
        }
    }

    /**
     * Messages per worker run. The setting moved from whatsapp-automation to whatsapp-engine; a value the
     * client saved (or an environment override) under the old module id still applies until one is saved here.
     */
    public static function readWorkerBatchSize(): int
    {
        $engineOverride = (class_exists('Agency\\Core\\ClientSettings') && \Agency\Core\ClientSettings::hasOverride('whatsapp-engine', 'worker_batch_size'))
            || (string) getenv('AGENCY_WHATSAPP_ENGINE_WORKER_BATCH_SIZE') !== '';
        $value = agency_setting('whatsapp-engine', 'worker_batch_size', 20);
        if (!$engineOverride) {
            $saved = function_exists('get_option') ? get_option('agency_client_settings', []) : [];
            $legacy = is_array($saved) ? ($saved['whatsapp-automation']['worker_batch_size'] ?? null) : null;
            $legacy ??= ((string) getenv('AGENCY_WHATSAPP_AUTOMATION_WORKER_BATCH_SIZE') !== '' ? getenv('AGENCY_WHATSAPP_AUTOMATION_WORKER_BATCH_SIZE') : null);
            $value = $legacy ?? $value;
        }
        return max(1, min(50, (int) $value));
    }

    /** Name of a composed service that owns marketing outreach (WhatsApp Premium hooks this filter), or ''. */
    public static function externalMarketingOutreachOwner(): string
    {
        return function_exists('apply_filters') ? (string) apply_filters('agency_whatsapp_marketing_outreach_owner', '') : '';
    }

    public static function hashWhatsAppRecordIdentifier(string $value): string
    {
        return hash('sha256', $value);
    }

    public static function buildWhatsAppConversationId(string $contact, string $account = ''): string
    {
        return 'conversation:' . self::hashWhatsAppRecordIdentifier($account ? $account . ':' . $contact : $contact);
    }

    public function recordWhatsAppAuditEvent(string $action, string $actor = 'owner', array $details = []): void
    {
        $this->store->saveRecord('audit:' . bin2hex(random_bytes(16)), 'audit', '', ['action' => $action, 'actor' => $actor, 'details' => $details, 'at' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds()]);
    }

    /** Client-entered runtime settings (business hours, timeout, STOP/START copy, order lookup, store name). */
    public function loadWhatsAppRuntimeSettings(): array
    {
        $stored = $this->store->findRecordById('runtime-settings');
        try {
            return WhatsAppMessagingPrimitives::normalizeWhatsAppRuntimeSettings($stored['settings'] ?? []);
        } catch (\InvalidArgumentException) {
            return WhatsAppMessagingPrimitives::normalizeWhatsAppRuntimeSettings([]);
        }
    }

    public function saveWhatsAppRuntimeSettings(array $settings): array
    {
        $normalized = WhatsAppMessagingPrimitives::normalizeWhatsAppRuntimeSettings($settings);
        $this->store->runWithExclusiveWorkerLock(function () use ($normalized): void {
            $this->store->saveRecord('runtime-settings', 'settings', '', ['settings' => $normalized, 'updatedAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds()]);
            $this->recordWhatsAppAuditEvent('settings.saved');
        });
        return $normalized;
    }

    private function updateSupportQueryResolutionFromConversation(array $chat): void
    {
        $offset = 0;
        do {
            $rows = $this->store->listRecords('query', $chat['id'], 1000, $offset);
            foreach ($rows as $row) {
                $value = $row['value'];
                if ($value['status'] === 'open') {
                    $value['assignedTo'] = $chat['assignedTo'];
                    if (in_array($chat['status'], ['closed', 'suppressed'], true)) {
                        $value['status'] = 'resolved';
                        $value['resolution'] = $chat['resolution'];
                    } $this->store->saveRecord($row['id'], 'query', $chat['id'], $value);
                }
            } $offset += count($rows);
        } while (count($rows) === 1000);
    }

    public function saveWhatsAppWorkflowDraft(mixed $input, string $etag): array
    {
        $bundle = $this->requireConversationResponder()->validateWorkflowPackage($input);
        return $this->store->runWithExclusiveWorkerLock(fn () => $this->store->runInDatabaseTransaction(function () use ($bundle, $etag): array {
            $old = $this->store->findRecordById('draft');
            if (($old['etag'] ?? '') !== $etag) {
                throw new \RuntimeException('The draft changed in another tab. Reload before saving.');
            } $draft = ['etag' => bin2hex(random_bytes(16)), 'bundle' => $bundle];
            $this->store->saveRecord('draft', 'draft', '', $draft);
            $this->recordWhatsAppAuditEvent('draft.saved');
            return $draft;
        }));
    }

    public function publishSavedWorkflowDraft(string $etag): array
    {
        $responder = $this->requireConversationResponder();
        return $this->store->runWithExclusiveWorkerLock(fn () => $this->store->runInDatabaseTransaction(function () use ($etag, $responder): array {
            $draft = $this->store->findRecordById('draft');
            if (!$draft || $draft['etag'] !== $etag) {
                throw new \RuntimeException('Save and reload the current draft before publishing');
            } $revision = ['id' => bin2hex(random_bytes(16)), 'bundle' => $responder->validateWorkflowPackage($draft['bundle']), 'publishedAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds()];
            $this->store->saveRecord('revision:' . $revision['id'], 'revision', '', $revision);
            $this->store->saveRecord('published', 'published', '', ['id' => $revision['id']]);
            $this->recordWhatsAppAuditEvent('workflow.published', 'owner', ['revision' => $revision['id']]);
            return $revision;
        }));
    }

    public function saveWhatsAppBusinessAccountConnection(array $credentials, int $days): void
    {
        if ($days < 1 || $days > 3650) {
            throw new \InvalidArgumentException('Choose a confirmed retention period between 1 and 3650 days');
        } $this->store->runWithExclusiveWorkerLock(function () use ($credentials, $days): void {
            $this->store->saveRecord('connection', 'connection', '', ['credentials' => WhatsAppCloudApiClient::encryptWhatsAppCloudApiCredentials($credentials), 'accountKey' => $credentials['wabaId'] . ':' . $credentials['phoneId'], 'active' => false, 'verifiedAt' => 0, 'webhookVerifiedAt' => 0, 'subscribedAt' => 0, 'retentionDays' => $days, 'phoneLabel' => '', 'generation' => bin2hex(random_bytes(16))]);
            $this->store->saveRecord('preferences', 'preferences', '', ['retentionDays' => $days]);
            $this->recordWhatsAppAuditEvent('connection.saved');
        });
    }

    public function setWorkflowSendingEnabled(bool $active): void
    {
        $this->store->runWithExclusiveWorkerLock(function () use ($active): void {
            $c = $this->store->findRecordById('connection');
            if (!$c) {
                throw new \RuntimeException('Save a connection first');
            } if ($active && (empty($c['verifiedAt']) || empty($c['webhookVerifiedAt']) || empty($c['subscribedAt']))) {
                throw new \RuntimeException('Verify credentials, subscribe the app and verify the webhook first');
            } if ($active && $this->conversationResponder() && !$this->store->findRecordById('published')) {
                throw new \RuntimeException('Verify credentials, subscribe the app, verify the webhook and publish a workflow first');
            } if ($active && !str_starts_with(rest_url(), 'https://')) {
                throw new \RuntimeException('A public HTTPS site is required for WhatsApp');
            } $c['active'] = $active;
            $this->store->saveRecord('connection', 'connection', '', $c);
            $this->recordWhatsAppAuditEvent($active ? 'bot.activated' : 'bot.paused');
        });
    }

    public function recordIncomingWhatsAppWebhookEvents(array $body, array $credentials): int
    {
        $events = WhatsAppMessagingPrimitives::parseMetaWhatsAppWebhookEvents($body, $credentials['wabaId'], $credentials['phoneId']);
        return $this->store->runInDatabaseTransaction(function () use ($events, $credentials): int {
            $connection = $this->store->findRecordById('connection');
            if (!$connection || $connection['accountKey'] !== $credentials['wabaId'] . ':' . $credentials['phoneId']) {
                throw new \RuntimeException('Connection changed before webhook persistence');
            }
            $count = 0;
            foreach ($events as $event) {
                $erased = !empty($event['contact']) ? $this->store->findRecordById('erased:' . self::buildWhatsAppConversationId($event['contact'], $event['account'] ?? '')) : null;
                $stale = $event['timestamp'] < WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds() - 7 * 86400000 || ($erased && $event['timestamp'] <= $erased['at']);
                $value = $stale ? ['id' => $event['id'], 'kind' => 'deleted', 'timestamp' => $event['timestamp']] : $event;
                if ($this->store->insertRecordIfMissing('inbound:' . self::hashWhatsAppRecordIdentifier($event['id']), 'inbound', $stale ? 'done' : 'pending', $value)) {
                    $count++;
                }
            } return $count;
        });
    }


    /**
     * STOP/START without an authored flow (Premium and engine-only sites): STOP suppresses the conversation,
     * records keyword consent evidence and, while sending is active, queues the configured STOP confirmation;
     * a START keyword lifts the suppression and hands the conversation to a person.
     */
    private function applyNeutralOptOutKeyword(array &$chat, array $event, ?array $connection): void
    {
        $settings = $this->loadWhatsAppRuntimeSettings();
        $text = (string) ($event['event']['text'] ?? '');
        $command = ($event['event']['kind'] ?? '') === 'text' ? WhatsAppMessagingPrimitives::matchWhatsAppOptOutKeyword($settings, $text) : null;
        if ($command === 'stop') {
            $wasSuppressed = ($chat['status'] ?? '') === 'suppressed';
            $chat['status'] = 'suppressed';
            $chat['epoch'] = (int) ($chat['epoch'] ?? 0) + 1;
            $chat['resolution'] = 'opted_out';
            $chat['consent'] = ['status' => 'opted_out', 'at' => $event['timestamp'], 'source' => 'keyword', 'keyword' => WhatsAppMessagingPrimitives::normalizeWhatsAppCommandWord($text)];
            $this->store->saveRecord('consent-evidence:' . self::hashWhatsAppRecordIdentifier($event['id']), 'consent-evidence', $chat['id'], $chat['consent'] + ['eventId' => $event['id'], 'revision' => '', 'recordedAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds()]);
            if (!$wasSuppressed && !empty($connection['active']) && $settings['stop_confirmation'] !== '') {
                $this->queueWhatsAppOutgoingMessage($chat, ['id' => 'message:' . bin2hex(random_bytes(16)), 'conversationId' => $chat['id'], 'actor' => 'bot', 'body' => $settings['stop_confirmation'], 'status' => 'queued', 'occurredAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds(), 'receivedAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds(), 'payload' => WhatsAppMessagingPrimitives::buildWhatsAppCloudApiMessagePayload(['kind' => 'text', 'body' => $settings['stop_confirmation']], $chat['contact']), 'epoch' => $chat['epoch'], 'purpose' => 'opt_out_confirmation'], $connection);
            }
        } elseif ($command === 'start' && ($chat['status'] ?? '') === 'suppressed') {
            $chat['status'] = 'waiting_for_human';
            $chat['epoch'] = (int) ($chat['epoch'] ?? 0) + 1;
            $chat['resolution'] = '';
            $chat['consent'] = ['status' => 'opted_in', 'at' => $event['timestamp'], 'source' => 'keyword', 'keyword' => WhatsAppMessagingPrimitives::normalizeWhatsAppCommandWord($text)];
            $this->store->saveRecord('consent-evidence:' . self::hashWhatsAppRecordIdentifier($event['id']), 'consent-evidence', $chat['id'], $chat['consent'] + ['eventId' => $event['id'], 'revision' => '', 'recordedAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds()]);
        }
    }

    private function queueWhatsAppOutgoingMessage(array $chat, array $message, array $connection): void
    {
        $counter = $this->store->findRecordById('sequence') ?? ['value' => 0];
        $counter['value']++;
        $this->store->saveRecord('sequence', 'sequence', '', $counter);
        $this->store->saveRecord($message['id'], 'message', $chat['id'], $message);
        $this->store->saveRecord('outbox:' . $message['id'], 'outbox', 'pending', ['campaignId' => $message['campaignId'] ?? null, 'messageId' => $message['id'], 'conversationId' => $chat['id'], 'actor' => $message['actor'], 'epoch' => $chat['epoch'], 'generation' => $connection['generation'], 'state' => 'queued', 'purpose' => $message['purpose'] ?? null, 'payload' => $message['payload'], 'sequence' => $counter['value'], 'createdAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds()]);
    }

    private function processIncomingWhatsAppCustomerEvent(string $key, array $event): void
    {
        $this->withTelemetry(fn () => $this->store->runInDatabaseTransaction(function () use ($key, $event): void {
            if ($event['kind'] === 'status') {
                $map = $this->store->findRecordById('provider:' . self::hashWhatsAppRecordIdentifier($event['providerId']));
                if (!$map) {
                    $this->store->saveRecord($key, 'inbound', 'unmatched', $event);
                    return;
                } $message = $this->store->findRecordById($map['messageId']);
                if ($message) {
                    $message['status'] = WhatsAppMessagingPrimitives::resolveWhatsAppMessageDeliveryStatus($message['status'], $event['status']);
                    if ($event['errorCode']) {
                        $message['error'] = 'Meta error ' . $event['errorCode'];
                    } $this->store->saveRecord($message['id'], 'message', $message['conversationId'], $message);
                    $this->store->saveRecord('status:' . self::hashWhatsAppRecordIdentifier($event['id']), 'status', $message['conversationId'], ['status' => $event['status'], 'occurredAt' => $event['timestamp'], 'providerId' => $event['providerId'], 'errorCode' => $event['errorCode']]);
                } $this->store->saveRecord($key, 'inbound', 'done', ['id' => $event['id'], 'kind' => 'status', 'timestamp' => $event['timestamp']]);
                return;
            }
            $id = self::buildWhatsAppConversationId($event['contact'], $event['account'] ?? '');
            $previous = $this->store->findRecordById($id);
            $connection = $this->store->findRecordById('connection');
            $responder = $this->conversationResponder();
            $published = $responder ? $this->store->findRecordById('published') : null;
            $revisionId = $responder ? ($previous && $previous['status'] !== 'closed' ? (string) ($previous['revision'] ?? '') : ($published['id'] ?? '')) : '';
            $revision = $revisionId ? $this->store->findRecordById('revision:' . $revisionId) : null;
            $linking = preg_match('/^LINK [A-F0-9]{12}$/iD', trim($event['event']['text'] ?? '')) ? (new \Agency\Modules\MarketingData\WhatsAppCustomerAccountLinking())->verifyAndConsumeWhatsAppAccountLinkCode($id, $event['event']['text']) : null;
            $selection = $responder ? $responder->resolveOptionSelection($revision['bundle'] ?? null, $previous, $event['event']) : null;
            $received = ['id' => 'customer:' . self::hashWhatsAppRecordIdentifier($event['id']), 'conversationId' => $id, 'actor' => 'customer', 'body' => $linking ? ($linking['linked'] ? 'Customer account linked' : 'Invalid or expired account-link code') : ($selection ? $selection['label'] : WhatsAppMessagingPrimitives::redactSensitiveWhatsAppCustomerText($event['event']['text'] ?? '[unsupported]')), 'kind' => $event['event']['kind'], 'metadata' => $event['event']['metadata'] ?? null, 'selection' => $selection, 'status' => 'received', 'providerId' => $event['id'], 'occurredAt' => $event['timestamp'], 'receivedAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds()];
            $this->store->saveRecord($received['id'], 'message', $id, $received);
            if ($revision && !empty($connection['active'])) {
                $runtimeEvent = $event['event'];
                if ($linking) {
                    $runtimeEvent['text'] = $revision['bundle']['graph']['keywords']['menu'][0];
                } $bundleForTelemetry = $responder->validateWorkflowPackage($revision['bundle']);
                $result = $responder->advanceConversation($bundleForTelemetry, $previous, $runtimeEvent, $revisionId, bin2hex(random_bytes(8)), $this->loadWhatsAppRuntimeSettings(), $event, (string) ($event['phone'] ?? ($previous['phone'] ?? '')));
                $chat = $result['conversation'] + ['id' => $id, 'contact' => $event['contact'], 'phone' => $event['phone'] ?? '', 'userId' => $event['userId'] ?? ''];
                foreach ($result['outgoing'] as $outgoing) {
                    $message = ['id' => 'message:' . bin2hex(random_bytes(16)), 'conversationId' => $id, 'actor' => 'bot', 'body' => $outgoing['body'], 'status' => 'queued', 'occurredAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds(), 'receivedAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds(), 'payload' => $outgoing['payload'], 'epoch' => $outgoing['epoch'], 'purpose' => $outgoing['purpose'] ?? null];
                    $this->queueWhatsAppOutgoingMessage($chat, $message, $connection);
                }
                if (($result['conversation']['consent'] ?? null) !== ($previous['consent'] ?? null) && !empty($result['conversation']['consent'])) {
                    $this->store->saveRecord('consent-evidence:' . self::hashWhatsAppRecordIdentifier($event['id']), 'consent-evidence', $id, $result['conversation']['consent'] + ['eventId' => $event['id'], 'revision' => $revisionId, 'recordedAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds()]);
                }
                $this->store->saveRecord('transition:' . self::hashWhatsAppRecordIdentifier($event['id']), 'transition', $id, ['nodes' => $result['transitions'], 'at' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds()]);
            } else {
                $chat = $previous ?? ['node' => $revision['bundle']['graph']['entry'] ?? '', 'status' => 'waiting_for_human', 'locale' => $revision['bundle']['profile']['default_language'] ?? 'en', 'attempts' => [], 'values' => [], 'epoch' => 0, 'lastProcessedAt' => 0, 'assignedTo' => '', 'resolution' => ''];
                $chat = array_merge($chat, ['id' => $id, 'contact' => $event['contact'], 'phone' => $event['phone'] ?? '', 'userId' => $event['userId'] ?? '', 'revision' => $revisionId, 'lastCustomerAt' => max($previous['lastCustomerAt'] ?? 0, $event['timestamp'])]);
            }
            if (empty($connection['active']) && $revision) {
                foreach ($responder->stopKeywords($revision['bundle']) as $word) {
                    if (strtolower(trim($word)) === strtolower(trim($event['event']['text'] ?? ''))) {
                        $chat['status'] = 'suppressed';
                        $chat['epoch']++;
                        $chat['resolution'] = 'opted_out';
                    }
                }
            } elseif (!$revision && !$linking) {
                $this->applyNeutralOptOutKeyword($chat, $event, $connection);
            }
            $chat['account'] = $event['account'];
            $this->store->saveRecord($id, 'conversation', '', $chat);
            $this->store->saveRecord('query:' . self::hashWhatsAppRecordIdentifier($event['id']), 'query', $id, ['text' => $received['body'], 'selection' => $selection, 'status' => $chat['status'] === 'closed' ? 'resolved' : 'open', 'node' => $chat['node'], 'assignedTo' => $chat['assignedTo'], 'openedAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds(), 'resolution' => $chat['resolution']]);
            $this->store->saveRecord('interaction:' . self::hashWhatsAppRecordIdentifier($event['id']), 'interaction', $id, ['id' => $event['id'], 'kind' => $event['event']['kind'], 'metadata' => $event['event']['metadata'] ?? null, 'text' => $received['body'], 'selection' => $selection, 'sourceNode' => $previous['node'] ?? '', 'destinationNode' => $chat['node'], 'revision' => $chat['revision'], 'occurredAt' => $event['timestamp'], 'receivedAt' => $received['receivedAt'], 'contextId' => $event['event']['context'] ?? '']);
            $this->updateSupportQueryResolutionFromConversation($chat);
            $this->store->saveRecord($key, 'inbound', 'done', ['id' => $event['id'], 'kind' => 'inbound', 'conversationId' => $id, 'timestamp' => $event['timestamp']]);
            $hash = self::hashWhatsAppRecordIdentifier($event['id']);
            if ($previous === null || ($previous['status'] ?? '') === 'closed') {
                $this->queueTelemetry('conversation_started', 'wa:start:' . $hash, $chat);
            }
            $this->queueTelemetry('message_in', 'wa:in:' . $hash, $chat, ['kind' => (string) ($event['event']['kind'] ?? '')]);
            if (!empty($selection['accepted'])) {
                $this->queueTelemetry('choice_selected', 'wa:choice:' . $hash, $chat, ['option' => (string) $selection['optionId']], (string) $selection['sourceNode']);
            }
            $this->queueTurnTelemetry($hash, $previous, $chat, $result['transitions'] ?? [], $bundleForTelemetry ?? null, $result['lookups'] ?? []);
        }));
    }

    public function processPendingProviderMessages(?callable $deliver = null): array
    {
        $deliver ??= [WhatsAppCloudApiClient::class, 'sendProviderMessage'];
        return $this->store->runWithExclusiveWorkerLock(function () use ($deliver): array {
            $sendDeadline = WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds() + 10000;
            $inbound = $this->store->listRecords('inbound', 'pending', 50, 0, true);
            foreach ($inbound as $row) {
                $this->processIncomingWhatsAppCustomerEvent($row['id'], $row['value']);
            } foreach ($this->store->listRecords('inbound', 'unmatched', 20, 0, true) as $row) {
                $this->processIncomingWhatsAppCustomerEvent($row['id'], $row['value']);
            } $this->sweepIdleWhatsAppConversations();
            $pending = $this->store->listRecords('outbox', 'pending', max(1, min(50, self::readWorkerBatchSize())), 0, true);
            usort($pending, static fn ($a, $b) => ($a['value']['sequence'] ?? 0) <=> ($b['value']['sequence'] ?? 0));
            $accepted = 0;
            $held = 0;
            foreach ($pending as $row) {
                if (WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds() >= $sendDeadline) {
                    break;
                } $job = $row['value'];
                $chat = $this->store->findRecordById($job['conversationId']);
                $connection = $this->store->findRecordById('connection');
                $message = $this->store->findRecordById($job['messageId']);
                if ($job['state'] !== 'queued' || !$message) {
                    continue;
                }
                $campaign = !empty($job['campaignId']) ? $this->store->findRecordById('campaign:'.$job['campaignId']) : null;
                $consent = !empty($job['campaignId']) ? $this->store->findRecordById('consent:'.$job['conversationId']) : null;
                $permitted = $chat && !empty($connection['active']) && $connection['accountKey'] === $chat['account'] && $connection['generation'] === $job['generation'] && (!empty($job['campaignId']) ? ($job['payload']['type'] === 'template' && !empty($campaign['active']) && !empty($consent['optedIn']) && $consent['account'] === $chat['account'] && $chat['status'] !== 'suppressed') : WhatsAppMessagingPrimitives::canSendWhatsAppCustomerServiceReply(($job['purpose'] ?? null) === 'opt_out_confirmation' ? array_merge($chat, ['status' => 'bot_active']) : $chat) && ($job['actor'] === 'human' ? !empty($chat['assignedTo']) && in_array($chat['status'], ['human_active', 'closed'], true) : $chat['epoch'] === $job['epoch'] && (!in_array($chat['status'], ['human_active', 'suppressed'], true) || (($job['purpose'] ?? null) === 'opt_out_confirmation' && $chat['status'] === 'suppressed'))));
                if (!$permitted) {
                    $job['state'] = 'cancelled';
                    $message['status'] = 'cancelled';
                    $this->store->saveRecord($message['id'], 'message', $message['conversationId'], $message);
                    $this->store->saveRecord($row['id'], 'outbox', 'done', $job);
                    if ($chat && empty($job['campaignId']) && !WhatsAppMessagingPrimitives::canSendWhatsAppCustomerServiceReply(($job['purpose'] ?? null) === 'opt_out_confirmation' ? array_merge($chat, ['status' => 'bot_active']) : $chat)) {
                        $this->withTelemetry(fn () => $this->queueTelemetry('window_expired', 'wa:window:' . self::hashWhatsAppRecordIdentifier($chat['id'] . ':' . ($job['epoch'] ?? '')), $chat, ['cancelled' => true]));
                    }
                    continue;
                }
                $job['state'] = 'sending';
                $message['status'] = 'sending';
                $this->store->runInDatabaseTransaction(function () use ($row, $job, $message): void {
                    $this->store->saveRecord($row['id'], 'outbox', 'sending', $job);
                    $this->store->saveRecord($message['id'], 'message', $message['conversationId'], $message);
                });
                try {
                    $providerId = $deliver(WhatsAppCloudApiClient::decryptWhatsAppCloudApiCredentials($connection['credentials']), $job['payload']);
                    $job['state'] = 'accepted';
                    $message['status'] = 'accepted';
                    $message['providerId'] = $providerId;
                    $kept = $this->store->runInDatabaseTransaction(function () use ($providerId, $message, $chat, $row, $job): bool {
                        // An eraser that took over an expired lease deleted this row mid-send: never recreate erased data.
                        if (!$this->store->findRecordById($row['id'])) {
                            return false;
                        } $this->store->saveRecord('provider:' . self::hashWhatsAppRecordIdentifier($providerId), 'provider', $chat['id'], ['messageId' => $message['id']]);
                        $this->store->saveRecord($message['id'], 'message', $chat['id'], $message);
                        $this->store->saveRecord($row['id'], 'outbox', 'done', $job);
                        return true;
                    });
                    $accepted++;
                    if ($kept) {
                        $this->withTelemetry(fn () => $this->queueTelemetry('message_out', 'wa:out:' . self::hashWhatsAppRecordIdentifier($message['id']), $chat, array_filter(['actor' => (string) ($job['actor'] ?? ''), 'purpose' => $job['purpose'] ?? null, 'campaign' => !empty($job['campaignId'])], static fn ($v) => $v !== null && $v !== '' && $v !== false)));
                    }
                } catch (\Throwable $error) {
                    $job['state'] = 'held';
                    $message['status'] = 'held';
                    $message['error'] = 'Delivery was not confirmed. Check Meta records before retrying manually.';
                    $this->store->runInDatabaseTransaction(function () use ($message, $row, $job): void {
                        if (!$this->store->findRecordById($row['id'])) {
                            return;
                        } $this->store->saveRecord($message['id'], 'message', $message['conversationId'], $message);
                        $this->store->saveRecord($row['id'], 'outbox', 'held', $job);
                    });
                    $held++;
                }
            } return ['accepted' => $accepted, 'held' => $held, 'received' => count($inbound)];
        });
    }

    /** Close conversations past the 24-hour window (no send) and run handlers.timeout for idle sessions. */
    private function sweepIdleWhatsAppConversations(): void
    {
        $responder = $this->conversationResponder();
        $connection = $this->store->findRecordById('connection');
        if (!$responder || empty($connection['active'])) {
            return;
        }
        $settings = $this->loadWhatsAppRuntimeSettings();
        $position = $this->store->findRecordById('idle-cursor') ?? ['offset' => 0];
        $rows = $this->store->listRecords('conversation', null, 100, (int) $position['offset'], true);
        foreach ($rows as $row) {
            if (($row['value']['status'] ?? '') !== 'bot_active') {
                continue;
            }
            $this->withTelemetry(fn () => $this->store->runInDatabaseTransaction(function () use ($row, $settings, $connection, $responder): void {
                $chat = $this->store->findRecordById($row['id']);
                $revision = $chat ? $this->store->findRecordById('revision:' . ($chat['revision'] ?? '')) : null;
                if (!$chat || !$revision || ($chat['status'] ?? '') !== 'bot_active') {
                    return;
                }
                $bundle = $responder->validateWorkflowPackage($revision['bundle']);
                $result = $responder->expireIdleConversation($bundle, $chat, $settings);
                if (!$result['transitions']) {
                    return;
                }
                $next = array_merge($chat, $result['conversation']);
                foreach ($result['outgoing'] as $outgoing) {
                    $this->queueWhatsAppOutgoingMessage($next, ['id' => 'message:' . bin2hex(random_bytes(16)), 'conversationId' => $chat['id'], 'actor' => 'bot', 'body' => $outgoing['body'], 'status' => 'queued', 'occurredAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds(), 'receivedAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds(), 'payload' => $outgoing['payload'], 'epoch' => $outgoing['epoch']], $connection);
                }
                $this->store->saveRecord($chat['id'], 'conversation', '', $next);
                $this->store->saveRecord('transition:sweep:' . bin2hex(random_bytes(8)), 'transition', $chat['id'], ['nodes' => $result['transitions'], 'at' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds()]);
                $this->updateSupportQueryResolutionFromConversation($next);
                $this->queueTurnTelemetry(self::hashWhatsAppRecordIdentifier($chat['id'] . ':sweep:' . ($chat['lastCustomerAt'] ?? 0) . ':' . ($next['idleHandledAt'] ?? '') . ':' . ($next['status'] ?? '')), $chat, $next, $result['transitions'], $bundle);
            }));
        }
        $this->store->saveRecord('idle-cursor', 'maintenance', '', ['offset' => count($rows) < 100 ? 0 : (int) $position['offset'] + count($rows)]);
    }

    public function applyWhatsAppSupportInboxAction(string $id, string $action, string $actor, string $text = ''): void
    {
        if (!preg_match('/^conversation:[a-f0-9]{64}$/D', $id)) {
            throw new \InvalidArgumentException('Invalid conversation');
        }
        $this->withTelemetry(fn () => $this->store->runWithExclusiveWorkerLock(fn () => $this->store->runInDatabaseTransaction(function () use ($id, $action, $actor, $text): void {
            $c = $this->store->findRecordById($id);
            if (!$c) {
                throw new \RuntimeException('Conversation not found');
            }
            if ($action === 'takeover') {
                $c['status'] = 'human_active';
                $c['assignedTo'] = $actor;
                $c['epoch']++;
            } elseif ($action === 'resolve') {
                $c['status'] = $c['status'] === 'suppressed' ? 'suppressed' : 'closed';
                $c['resolution'] = WhatsAppMessagingPrimitives::redactSensitiveWhatsAppCustomerText($text ?: 'Resolved by support');
                $c['epoch']++;
            } elseif ($action === 'resume') {
                if ($c['status'] === 'suppressed' || !WhatsAppMessagingPrimitives::canSendWhatsAppCustomerServiceReply($c)) {
                    throw new \RuntimeException('Opted-out or expired conversations cannot be resumed here');
                } $revision = $this->store->findRecordById('revision:' . $c['revision']);
                if (!$revision) {
                    throw new \RuntimeException('Pinned workflow missing');
                } $c['status'] = 'bot_active';
                $c['assignedTo'] = '';
                $c['values'] = [];
                $c['attempts'] = [];
                $c['epoch']++;
                $c['node'] = $revision['bundle']['graph']['entry'];
            } elseif ($action === 'reply') {
                if ($c['status'] !== 'human_active' || !WhatsAppMessagingPrimitives::canSendWhatsAppCustomerServiceReply($c)) {
                    throw new \RuntimeException('Take over an open customer-service conversation before replying');
                } $body = trim(WhatsAppMessagingPrimitives::redactSensitiveWhatsAppCustomerText($text));
                if ($body === '') {
                    throw new \InvalidArgumentException('Enter a reply');
                } $connection = $this->store->findRecordById('connection');
                if (empty($connection['active']) || $connection['accountKey'] !== $c['account']) {
                    throw new \RuntimeException('This conversation does not have an active matching WhatsApp connection');
                } $message = ['id' => 'message:' . bin2hex(random_bytes(16)), 'conversationId' => $id, 'actor' => 'human', 'agentId' => $actor, 'body' => $body, 'status' => 'queued', 'occurredAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds(), 'receivedAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds(), 'payload' => WhatsAppMessagingPrimitives::buildWhatsAppCloudApiMessagePayload(['kind' => 'text', 'body' => $body], $c['contact']), 'epoch' => $c['epoch']];
                $this->queueWhatsAppOutgoingMessage($c, $message, $connection);
            } else {
                throw new \InvalidArgumentException('Unknown inbox action');
            } $this->store->saveRecord($id, 'conversation', '', $c);
            $this->updateSupportQueryResolutionFromConversation($c);
            $this->recordWhatsAppAuditEvent('conversation.' . $action, $actor, ['id' => $id]);
            if ($action === 'takeover' || $action === 'resolve') {
                $this->queueTelemetry($action === 'takeover' ? 'handoff' : 'resolved', 'wa:inbox:' . $action . ':' . self::hashWhatsAppRecordIdentifier($id . ':' . $c['epoch']), $c, ['by' => 'staff']);
            }
        })));
    }

    public function eraseStoredCustomerHistory(string $id, ?int $before = null): void
    {
        if (!preg_match('/^conversation:[a-f0-9]{64}$/D', $id)) {
            throw new \InvalidArgumentException('Invalid conversation');
        }
        $this->store->runWithExclusiveWorkerLock(fn () => $this->store->runInDatabaseTransaction(function () use ($id, $before): void {
            if ($before !== null) {
                $chat = $this->store->findRecordById($id);
                if (!$chat || $chat['lastCustomerAt'] >= $before) {
                    return;
                }
            } $this->store->saveRecord('erased:' . $id, 'erased', '', ['at' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds()]);
            (new \Agency\Modules\MarketingData\MarketingHistoryRecordRepository())->deleteRecordById($id);
            foreach (['campaign-review','campaign'] as $kind) {
                for ($offset = 0;;$offset += 1000) {
                    $campaigns = $this->store->listRecords($kind, null, 1000, $offset);
                    foreach ($campaigns as $row) {
                        if (in_array($id, $row['value']['recipients'] ?? [], true)) {
                            $c = $row['value'];
                            $c['recipients'] = array_values(array_diff($c['recipients'], [$id]));
                            $c['body'] = '[redacted after contact erasure]';
                            $c['template']['components'] = [];
                            if ($kind === 'campaign-review') {
                                $c['at'] = 0;
                            }$this->store->saveRecord($row['id'], $kind, '', $c);
                        }
                    }if (count($campaigns) < 1000) {
                        break;
                    }
                }
            }
            $this->store->deleteRecordsByParentId($id);
            $this->store->deleteRecordById($id);
            $offset = 0;
            do {
                $rows = $this->store->listRecords('inbound', null, 1000, $offset);
                foreach ($rows as $row) {
                    $event = $row['value'];
                    if (($event['conversationId'] ?? '') === $id || (!empty($event['contact']) && self::buildWhatsAppConversationId($event['contact'], $event['account'] ?? '') === $id)) {
                        $this->store->saveRecord($row['id'], 'inbound', 'done', ['id' => $event['id'], 'kind' => 'deleted', 'timestamp' => $event['timestamp']]);
                    }
                } $offset += count($rows);
            } while (count($rows) === 1000);
            $offset = 0;
            do {
                $rows = $this->store->listRecords('outbox', null, 1000, $offset);
                $removed = 0;
                foreach ($rows as $row) {
                    if ($row['value']['conversationId'] === $id) {
                        $this->store->deleteRecordById($row['id']);
                        $removed++;
                    }
                } $offset += count($rows) - $removed;
            } while (count($rows) === 1000);
            $this->recordWhatsAppAuditEvent('conversation.erased', 'owner', ['id' => $id]);
        }));
    }

    public function eraseExpiredWhatsAppConversationHistory(): void
    {
        $config = $this->store->findRecordById('preferences') ?? $this->store->findRecordById('connection');
        if (!$config) {
            return;
        } $cutoff = WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds() - $config['retentionDays'] * 86400000;
        $position = $this->store->findRecordById('retention-cursor') ?? ['offset' => 0];
        $rows = $this->store->listRecords('conversation', null, 100, $position['offset'], true);
        $removed = 0;
        foreach ($rows as $row) {
            if ($row['value']['lastCustomerAt'] < $cutoff) {
                $this->eraseStoredCustomerHistory($row['id'], $cutoff);
                $removed++;
            }
        } $this->store->saveRecord('retention-cursor', 'maintenance', '', ['offset' => count($rows) < 100 ? 0 : $position['offset'] + count($rows) - $removed]);
        $this->store->runWithExclusiveWorkerLock(function () use ($cutoff): void {
            foreach (['inbound', 'audit', 'erased','campaign','campaign-review'] as $kind) {
                $limit = in_array($kind, ['audit','campaign','campaign-review'], true) ? $cutoff : WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds() - 7 * 86400000;
                foreach ($this->store->listRecords($kind, $kind === 'inbound' ? 'done' : null, 1000, 0, true) as $row) {
                    if ($row['createdAt'] < $limit) {
                        $this->store->deleteRecordById($row['id']);
                    }
                }
            }
        });
    }

    public function disconnectWhatsAppBusinessAccount(): void
    {
        $this->store->runWithExclusiveWorkerLock(function (): void {
            $this->store->deleteRecordById('connection');
            $this->recordWhatsAppAuditEvent('connection.disconnected');
        });
    }

    public function recoverInterruptedWhatsAppWorker(): void
    {
        $lease = $this->store->findRecordById('lock');
        foreach ($this->store->listRecords('outbox', 'sending', 1000) as $row) {
            $job = $row['value'];
            $job['state'] = 'held';
            $this->store->saveRecord($row['id'], 'outbox', 'held', $job);
            $message = $this->store->findRecordById($job['messageId']);
            if ($message) {
                $message['status'] = 'held';
                $message['error'] = 'Recovered ambiguous send; check Meta before manual retry.';
                $this->store->saveRecord($message['id'], 'message', $message['conversationId'], $message);
            }
        } if ($lease) {
            $this->store->deleteRecordById('lock', $lease);
        } $this->recordWhatsAppAuditEvent('worker.recovered');
    }

    public function queueReviewedWhatsAppTemplateCampaign(string $reviewId, string $actor): void
    {
        $this->store->runWithExclusiveWorkerLock(fn () => $this->store->runInDatabaseTransaction(function () use ($reviewId, $actor) {
            $owner = self::externalMarketingOutreachOwner();
            if ($owner !== '') { throw new \RuntimeException($owner . ' owns marketing outreach; queue reviewed campaigns there'); }

            if ($this->store->findRecordById('campaign:'.$reviewId)) {
                return;
            }
            $review = $this->store->findRecordById('campaign-review:'.$reviewId);
            $connection = $this->store->findRecordById('connection');
            if (!$review || WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds() - $review['at'] > 300000 || empty($connection['active']) || $connection['generation'] !== $review['generation']) {
                throw new \RuntimeException('Review the campaign again before queuing');
            }
            foreach ($review['recipients'] as $id) {
                $chat = $this->store->findRecordById($id);
                $consent = $this->store->findRecordById('consent:'.$id);
                if (!$chat || $chat['account'] !== $connection['accountKey'] || $chat['status'] === 'suppressed' || empty($consent['optedIn']) || $consent['account'] !== $chat['account']) {
                    throw new \RuntimeException('Recipient no longer has consent');
                }$payload = ['messaging_product' => 'whatsapp','recipient_type' => 'individual','type' => 'template','template' => $review['template']];
                $payload[str_contains($chat['contact'], '.') ? 'recipient' : 'to'] = $chat['contact'];
                $message = ['id' => 'message:'.bin2hex(random_bytes(16)),'conversationId' => $id,'actor' => 'human','agentId' => $actor,'body' => $review['body'],'status' => 'queued','occurredAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds(),'receivedAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds(),'payload' => $payload,'campaignId' => $reviewId,'templateName' => $review['template']['name'],'templateLanguage' => $review['template']['language']['code']];
                $this->queueWhatsAppOutgoingMessage($chat, $message, $connection);
            }
            $this->store->saveRecord('campaign:'.$reviewId, 'campaign', '', $review + ['active' => true,'queuedAt' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds()]);
            $this->recordWhatsAppAuditEvent('campaign.queued', $actor, ['id' => $reviewId,'recipients' => count($review['recipients'])]);
        }));
    }

}
