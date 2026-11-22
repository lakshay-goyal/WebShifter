<?php

declare(strict_types=1);

namespace Agency\Modules\WhatsAppAutomation;

require_once __DIR__ . '/../../marketing-data/src/whatsapp-customer-account-linking.php';

require_once __DIR__ . '/approved-whatsapp-template-campaigns.php';

/** Coordinate chatbot revisions, support interactions, incoming queues, approved campaigns and message dispatch. */
final class WhatsAppConversationOrchestrator
{

    public function __construct(public readonly WhatsAppConversationRecordRepository $store)
    {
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
        $this->store->saveRecord('audit:' . bin2hex(random_bytes(16)), 'audit', '', ['action' => $action, 'actor' => $actor, 'details' => $details, 'at' => WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds()]);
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
        $bundle = WhatsAppChatbotWorkflowEngine::validateWhatsAppChatbotWorkflowPackage($input);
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
        return $this->store->runWithExclusiveWorkerLock(fn () => $this->store->runInDatabaseTransaction(function () use ($etag): array {
            $draft = $this->store->findRecordById('draft');
            if (!$draft || $draft['etag'] !== $etag) {
                throw new \RuntimeException('Save and reload the current draft before publishing');
            } $revision = ['id' => bin2hex(random_bytes(16)), 'bundle' => WhatsAppChatbotWorkflowEngine::validateWhatsAppChatbotWorkflowPackage($draft['bundle']), 'publishedAt' => WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds()];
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
            } if ($active && (empty($c['verifiedAt']) || empty($c['webhookVerifiedAt']) || empty($c['subscribedAt']) || !$this->store->findRecordById('published'))) {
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
        $events = WhatsAppChatbotWorkflowEngine::parseMetaWhatsAppWebhookEvents($body, $credentials['wabaId'], $credentials['phoneId']);
        return $this->store->runInDatabaseTransaction(function () use ($events, $credentials): int {
            $connection = $this->store->findRecordById('connection');
            if (!$connection || $connection['accountKey'] !== $credentials['wabaId'] . ':' . $credentials['phoneId']) {
                throw new \RuntimeException('Connection changed before webhook persistence');
            }
            $count = 0;
            foreach ($events as $event) {
                $erased = !empty($event['contact']) ? $this->store->findRecordById('erased:' . self::buildWhatsAppConversationId($event['contact'], $event['account'] ?? '')) : null;
                $stale = $event['timestamp'] < WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds() - 7 * 86400000 || ($erased && $event['timestamp'] <= $erased['at']);
                $value = $stale ? ['id' => $event['id'], 'kind' => 'deleted', 'timestamp' => $event['timestamp']] : $event;
                if ($this->store->insertRecordIfMissing('inbound:' . self::hashWhatsAppRecordIdentifier($event['id']), 'inbound', $stale ? 'done' : 'pending', $value)) {
                    $count++;
                }
            } return $count;
        });
    }


    private function queueWhatsAppOutgoingMessage(array $chat, array $message, array $connection): void
    {
        $counter = $this->store->findRecordById('sequence') ?? ['value' => 0];
        $counter['value']++;
        $this->store->saveRecord('sequence', 'sequence', '', $counter);
        $this->store->saveRecord($message['id'], 'message', $chat['id'], $message);
        $this->store->saveRecord('outbox:' . $message['id'], 'outbox', 'pending', ['campaignId' => $message['campaignId'] ?? null, 'messageId' => $message['id'], 'conversationId' => $chat['id'], 'actor' => $message['actor'], 'epoch' => $chat['epoch'], 'generation' => $connection['generation'], 'state' => 'queued', 'payload' => $message['payload'], 'sequence' => $counter['value'], 'createdAt' => WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds()]);
    }

    private function processIncomingWhatsAppCustomerEvent(string $key, array $event): void
    {
        $this->store->runInDatabaseTransaction(function () use ($key, $event): void {
            if ($event['kind'] === 'status') {
                $map = $this->store->findRecordById('provider:' . self::hashWhatsAppRecordIdentifier($event['providerId']));
                if (!$map) {
                    $this->store->saveRecord($key, 'inbound', 'unmatched', $event);
                    return;
                } $message = $this->store->findRecordById($map['messageId']);
                if ($message) {
                    $message['status'] = WhatsAppChatbotWorkflowEngine::resolveWhatsAppMessageDeliveryStatus($message['status'], $event['status']);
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
            $published = $this->store->findRecordById('published');
            $revisionId = $previous && $previous['status'] !== 'closed' ? $previous['revision'] : ($published['id'] ?? '');
            $revision = $revisionId ? $this->store->findRecordById('revision:' . $revisionId) : null;
            $linking = preg_match('/^LINK [A-F0-9]{12}$/iD', trim($event['event']['text'] ?? '')) ? (new \Agency\Modules\MarketingData\WhatsAppCustomerAccountLinking())->verifyAndConsumeWhatsAppAccountLinkCode($id, $event['event']['text']) : null;
            $selection = WhatsAppChatbotWorkflowEngine::resolveAuthoritativeWhatsAppOptionSelection($revision['bundle'] ?? null, $previous, $event['event']);
            $received = ['id' => 'customer:' . self::hashWhatsAppRecordIdentifier($event['id']), 'conversationId' => $id, 'actor' => 'customer', 'body' => $linking ? ($linking['linked'] ? 'Customer account linked' : 'Invalid or expired account-link code') : ($selection ? $selection['label'] : WhatsAppChatbotWorkflowEngine::redactSensitiveWhatsAppCustomerText($event['event']['text'] ?? '[unsupported]')), 'kind' => $event['event']['kind'], 'metadata' => $event['event']['metadata'] ?? null, 'selection' => $selection, 'status' => 'received', 'providerId' => $event['id'], 'occurredAt' => $event['timestamp'], 'receivedAt' => WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds()];
            $this->store->saveRecord($received['id'], 'message', $id, $received);
            if ($revision && !empty($connection['active'])) {
                $runtimeEvent = $event['event'];
                if ($linking) {
                    $runtimeEvent['text'] = $revision['bundle']['graph']['keywords']['menu'][0];
                } $result = WhatsAppChatbotWorkflowEngine::advanceWhatsAppChatbotConversation(WhatsAppChatbotWorkflowEngine::validateWhatsAppChatbotWorkflowPackage($revision['bundle']), $previous, $runtimeEvent, $revisionId, bin2hex(random_bytes(8)));
                $chat = $result['conversation'] + ['id' => $id, 'contact' => $event['contact'], 'phone' => $event['phone'] ?? '', 'userId' => $event['userId'] ?? ''];
                foreach ($result['outgoing'] as $outgoing) {
                    $message = ['id' => 'message:' . bin2hex(random_bytes(16)), 'conversationId' => $id, 'actor' => 'bot', 'body' => $outgoing['body'], 'status' => 'queued', 'occurredAt' => WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds(), 'receivedAt' => WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds(), 'payload' => $outgoing['payload'], 'epoch' => $outgoing['epoch']];
                    $this->queueWhatsAppOutgoingMessage($chat, $message, $connection);
                } $this->store->saveRecord('transition:' . self::hashWhatsAppRecordIdentifier($event['id']), 'transition', $id, ['nodes' => $result['transitions'], 'at' => WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds()]);
            } else {
                $chat = $previous ?? ['node' => $revision['bundle']['graph']['entry'] ?? '', 'status' => 'waiting_for_human', 'locale' => $revision['bundle']['profile']['default_language'] ?? 'en', 'attempts' => [], 'values' => [], 'epoch' => 0, 'lastProcessedAt' => 0, 'assignedTo' => '', 'resolution' => ''];
                $chat = array_merge($chat, ['id' => $id, 'contact' => $event['contact'], 'phone' => $event['phone'] ?? '', 'userId' => $event['userId'] ?? '', 'revision' => $revisionId, 'lastCustomerAt' => max($previous['lastCustomerAt'] ?? 0, $event['timestamp'])]);
            }
            if (empty($connection['active']) && $revision) {
                foreach ($revision['bundle']['graph']['keywords']['stop'] as $word) {
                    if (strtolower(trim($word)) === strtolower(trim($event['event']['text'] ?? ''))) {
                        $chat['status'] = 'suppressed';
                        $chat['epoch']++;
                        $chat['resolution'] = 'opted_out';
                    }
                }
            }
            $chat['account'] = $event['account'];
            $this->store->saveRecord($id, 'conversation', '', $chat);
            $this->store->saveRecord('query:' . self::hashWhatsAppRecordIdentifier($event['id']), 'query', $id, ['text' => $received['body'], 'selection' => $selection, 'status' => $chat['status'] === 'closed' ? 'resolved' : 'open', 'node' => $chat['node'], 'assignedTo' => $chat['assignedTo'], 'openedAt' => WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds(), 'resolution' => $chat['resolution']]);
            $this->store->saveRecord('interaction:' . self::hashWhatsAppRecordIdentifier($event['id']), 'interaction', $id, ['id' => $event['id'], 'kind' => $event['event']['kind'], 'metadata' => $event['event']['metadata'] ?? null, 'text' => $received['body'], 'selection' => $selection, 'sourceNode' => $previous['node'] ?? '', 'destinationNode' => $chat['node'], 'revision' => $chat['revision'], 'occurredAt' => $event['timestamp'], 'receivedAt' => $received['receivedAt'], 'contextId' => $event['event']['context'] ?? '']);
            $this->updateSupportQueryResolutionFromConversation($chat);
            $this->store->saveRecord($key, 'inbound', 'done', ['id' => $event['id'], 'kind' => 'inbound', 'conversationId' => $id, 'timestamp' => $event['timestamp']]);
        });
    }

    public function processPendingProviderMessages(?callable $deliver = null): array
    {
        $deliver ??= [WhatsAppCloudApiClient::class, 'sendProviderMessage'];
        return $this->store->runWithExclusiveWorkerLock(function () use ($deliver): array {
            $sendDeadline = WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds() + 10000;
            $inbound = $this->store->listRecords('inbound', 'pending', 50, 0, true);
            foreach ($inbound as $row) {
                $this->processIncomingWhatsAppCustomerEvent($row['id'], $row['value']);
            } foreach ($this->store->listRecords('inbound', 'unmatched', 20, 0, true) as $row) {
                $this->processIncomingWhatsAppCustomerEvent($row['id'], $row['value']);
            } $pending = $this->store->listRecords('outbox', 'pending', max(1, min(50, (int) agency_setting('whatsapp-automation', 'worker_batch_size', 20))), 0, true);
            usort($pending, static fn ($a, $b) => ($a['value']['sequence'] ?? 0) <=> ($b['value']['sequence'] ?? 0));
            $accepted = 0;
            $held = 0;
            foreach ($pending as $row) {
                if (WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds() >= $sendDeadline) {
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
                $permitted = $chat && !empty($connection['active']) && $connection['accountKey'] === $chat['account'] && $connection['generation'] === $job['generation'] && (!empty($job['campaignId']) ? ($job['payload']['type'] === 'template' && !empty($campaign['active']) && !empty($consent['optedIn']) && $consent['account'] === $chat['account'] && $chat['status'] !== 'suppressed') : WhatsAppChatbotWorkflowEngine::canSendWhatsAppCustomerServiceReply($chat) && ($job['actor'] === 'human' ? !empty($chat['assignedTo']) && in_array($chat['status'], ['human_active', 'closed'], true) : $chat['epoch'] === $job['epoch'] && !in_array($chat['status'], ['human_active', 'suppressed'], true)));
                if (!$permitted) {
                    $job['state'] = 'cancelled';
                    $message['status'] = 'cancelled';
                    $this->store->saveRecord($message['id'], 'message', $message['conversationId'], $message);
                    $this->store->saveRecord($row['id'], 'outbox', 'done', $job);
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
                    $this->store->runInDatabaseTransaction(function () use ($providerId, $message, $chat, $row, $job): void {
                        $this->store->saveRecord('provider:' . self::hashWhatsAppRecordIdentifier($providerId), 'provider', $chat['id'], ['messageId' => $message['id']]);
                        $this->store->saveRecord($message['id'], 'message', $chat['id'], $message);
                        $this->store->saveRecord($row['id'], 'outbox', 'done', $job);
                    });
                    $accepted++;
                } catch (\Throwable $error) {
                    $job['state'] = 'held';
                    $message['status'] = 'held';
                    $message['error'] = 'Delivery was not confirmed. Check Meta records before retrying manually.';
                    $this->store->runInDatabaseTransaction(function () use ($message, $row, $job): void {
                        $this->store->saveRecord($message['id'], 'message', $message['conversationId'], $message);
                        $this->store->saveRecord($row['id'], 'outbox', 'held', $job);
                    });
                    $held++;
                }
            } return ['accepted' => $accepted, 'held' => $held, 'received' => count($inbound)];
        });
    }

    public function applyWhatsAppSupportInboxAction(string $id, string $action, string $actor, string $text = ''): void
    {
        if (!preg_match('/^conversation:[a-f0-9]{64}$/D', $id)) {
            throw new \InvalidArgumentException('Invalid conversation');
        }
        $this->store->runWithExclusiveWorkerLock(fn () => $this->store->runInDatabaseTransaction(function () use ($id, $action, $actor, $text): void {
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
                $c['resolution'] = WhatsAppChatbotWorkflowEngine::redactSensitiveWhatsAppCustomerText($text ?: 'Resolved by support');
                $c['epoch']++;
            } elseif ($action === 'resume') {
                if ($c['status'] === 'suppressed' || !WhatsAppChatbotWorkflowEngine::canSendWhatsAppCustomerServiceReply($c)) {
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
                if ($c['status'] !== 'human_active' || !WhatsAppChatbotWorkflowEngine::canSendWhatsAppCustomerServiceReply($c)) {
                    throw new \RuntimeException('Take over an open customer-service conversation before replying');
                } $body = trim(WhatsAppChatbotWorkflowEngine::redactSensitiveWhatsAppCustomerText($text));
                if ($body === '') {
                    throw new \InvalidArgumentException('Enter a reply');
                } $connection = $this->store->findRecordById('connection');
                if (empty($connection['active']) || $connection['accountKey'] !== $c['account']) {
                    throw new \RuntimeException('This conversation does not have an active matching WhatsApp connection');
                } $message = ['id' => 'message:' . bin2hex(random_bytes(16)), 'conversationId' => $id, 'actor' => 'human', 'agentId' => $actor, 'body' => $body, 'status' => 'queued', 'occurredAt' => WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds(), 'receivedAt' => WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds(), 'payload' => WhatsAppChatbotWorkflowEngine::buildWhatsAppCloudApiMessagePayload(['kind' => 'text', 'body' => $body], $c['contact']), 'epoch' => $c['epoch']];
                $this->queueWhatsAppOutgoingMessage($c, $message, $connection);
            } else {
                throw new \InvalidArgumentException('Unknown inbox action');
            } $this->store->saveRecord($id, 'conversation', '', $c);
            $this->updateSupportQueryResolutionFromConversation($c);
            $this->recordWhatsAppAuditEvent('conversation.' . $action, $actor, ['id' => $id]);
        }));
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
            } $this->store->saveRecord('erased:' . $id, 'erased', '', ['at' => WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds()]);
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
        } $cutoff = WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds() - $config['retentionDays'] * 86400000;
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
                $limit = in_array($kind, ['audit','campaign','campaign-review'], true) ? $cutoff : WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds() - 7 * 86400000;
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
            if (get_option('agency_whatsapp_premium_enabled', false)) { throw new \RuntimeException('Premium owns marketing outreach; queue reviewed campaigns in WhatsApp Premium'); }

            if ($this->store->findRecordById('campaign:'.$reviewId)) {
                return;
            }
            $review = $this->store->findRecordById('campaign-review:'.$reviewId);
            $connection = $this->store->findRecordById('connection');
            if (!$review || WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds() - $review['at'] > 300000 || empty($connection['active']) || $connection['generation'] !== $review['generation']) {
                throw new \RuntimeException('Review the campaign again before queuing');
            }
            foreach ($review['recipients'] as $id) {
                $chat = $this->store->findRecordById($id);
                $consent = $this->store->findRecordById('consent:'.$id);
                if (!$chat || $chat['account'] !== $connection['accountKey'] || $chat['status'] === 'suppressed' || empty($consent['optedIn']) || $consent['account'] !== $chat['account']) {
                    throw new \RuntimeException('Recipient no longer has consent');
                }$payload = ['messaging_product' => 'whatsapp','recipient_type' => 'individual','type' => 'template','template' => $review['template']];
                $payload[str_contains($chat['contact'], '.') ? 'recipient' : 'to'] = $chat['contact'];
                $message = ['id' => 'message:'.bin2hex(random_bytes(16)),'conversationId' => $id,'actor' => 'human','agentId' => $actor,'body' => $review['body'],'status' => 'queued','occurredAt' => WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds(),'receivedAt' => WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds(),'payload' => $payload,'campaignId' => $reviewId,'templateName' => $review['template']['name'],'templateLanguage' => $review['template']['language']['code']];
                $this->queueWhatsAppOutgoingMessage($chat, $message, $connection);
            }
            $this->store->saveRecord('campaign:'.$reviewId, 'campaign', '', $review + ['active' => true,'queuedAt' => WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds()]);
            $this->recordWhatsAppAuditEvent('campaign.queued', $actor, ['id' => $reviewId,'recipients' => count($review['recipients'])]);
        }));
    }

}
