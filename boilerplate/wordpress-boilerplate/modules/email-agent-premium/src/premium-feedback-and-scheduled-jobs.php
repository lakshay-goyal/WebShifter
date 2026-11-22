<?php

declare(strict_types=1);
namespace Agency\Modules\EmailAgentPremium;

require_once __DIR__.'/../../marketing-data/src/email-message-history-ledger.php';
use Agency\Modules\MarketingData\MarketingHistoryRecordStorage;
use Agency\Modules\MarketingData\EmailMessageHistoryLedger;

final class PremiumFeedbackSynchronizer
{
    public function __construct(private readonly PremiumApiClient $client,
        private readonly MarketingHistoryRecordStorage $records, private readonly PremiumStateStorage $state) {}
    public function synchronize(): array
    {
        $result = $this->client->execute('sync');
        foreach (['suppressions','messages','events'] as $kind) {
            if (!isset($result[$kind]) || !is_array($result[$kind]) || count($result[$kind]) > 20000) {
                throw new \RuntimeException('Incomplete or oversized premium synchronization response.');
            }
        }
        $counts = ['suppressions' => 0, 'messages' => 0, 'events' => 0];
        foreach ($result['suppressions'] as $entry) {
            $id = (string)($entry['customer_id'] ?? '');
            if (!preg_match('/^[1-9]\d*$/D', $id) || !get_user_by('id', (int)$id)) { continue; }
            update_user_meta((int)$id, 'agency_email_suppressed', 'yes');
            if (($entry['reason'] ?? '') === 'unsubscribed') { update_user_meta((int)$id, 'agency_email_marketing_consent', 'no'); }
            $counts['suppressions']++;
        }
        foreach ($result['messages'] as $entry) {
            $customer = (string)($entry['customer_id'] ?? '');
            $id = (string)($entry['id'] ?? '');
            if (!preg_match('/^[1-9]\d*$/D', $customer) || !get_user_by('id', (int)$customer)
                || $id === '' || strlen($id) > 160) { continue; }
            $localId = 'premium:'.$id;
            $sent = strtotime((string)($entry['sent_at'] ?? ''));
            if ($sent === false) { throw new \RuntimeException('Invalid premium sent timestamp.'); }
            $old = $this->records->findRecordById('email:'.$localId);
            $value = ['id' => $localId, 'customerId' => $customer, 'workflowId' => (string)$entry['campaign_id'],
                'stepId' => 'premium-campaign', 'templateId' => (string)$entry['campaign_id'],
                'revision' => (string)($entry['template_version'] ?? ''), 'to' => '',
                'subject' => 'Premium campaign (content retained in premium service)', 'html' => '', 'text' => '',
                'createdAt' => $sent*1000, 'sentAt' => $sent*1000, 'providerId' => $entry['provider_id'] ?? null,
                'tracking' => 'unknown', 'status' => 'accepted', 'deliveredAt' => null, 'firstOpenedAt' => null,
                'lastOpenedAt' => null, 'lastClickedAt' => null, 'opens' => 0, 'clicks' => 0,
                'bounced' => false, 'complained' => false, 'origin' => 'email_agent_premium',
                'legalClass' => ($entry['category'] ?? '') === 'transactional' ? 'transactional' : 'commercial'];
            if (!$old) { $this->records->insertRecordIfMissing('email:'.$localId, 'email', $customer, $value); $counts['messages']++; }
        }
        foreach ($result['events'] as $entry) {
            $remoteMessage = (string)($entry['message_id'] ?? '');
            $localId = 'premium:'.$remoteMessage;
            $message = $this->records->findRecordById('email:'.$localId);
            if (!$message || ($message['origin'] ?? '') !== 'email_agent_premium'
                || (string)($entry['customer_id'] ?? '') !== (string)$message['customerId']) { continue; }
            $kind = (string)($entry['kind'] ?? '');
            if (!in_array($kind, ['sent','delivered','delayed','failed','bounced','complained','opened','clicked','unsubscribed'], true)) { continue; }
            $at = strtotime((string)($entry['occurred_at'] ?? ''));
            if ($at === false) { throw new \RuntimeException('Invalid premium feedback timestamp.'); }
            $eventId = 'premium-event:'.hash('sha256', (string)$entry['id']);
            $event = ['id' => $eventId, 'providerId' => (string)($message['providerId'] ?? ''),
                'messageId' => $localId, 'type' => $kind, 'at' => $at*1000, 'receivedAt' => (int)(microtime(true)*1000), 'link' => ''];
            $this->records->runInDatabaseTransaction(function () use ($eventId, $event, $localId, &$counts) {
                $current = $this->records->findRecordById('email:'.$localId);
                if (!$current || $this->records->findRecordById($eventId)) { return; }
                $this->records->insertRecordIfMissing($eventId, 'event', $localId, $event);
                $updated = EmailMessageHistoryLedger::applyEngagementEventToEmailHistory($current, $event);
                $this->records->saveRecord('email:'.$localId, 'email', (string)$current['customerId'], $updated);
                $counts['events']++;
            });
        }
        $state = $this->state->state();
        $state['last_sync'] = ['at' => gmdate('c'), 'counts' => $counts, 'status' => 'completed'];
        $this->state->save($state);
        return $counts;
    }
}

final class PremiumScheduledJobs
{
    public function __construct(private readonly PremiumConnection $connection,
        private readonly PremiumStateStorage $state, private readonly PremiumApiClient $client,
        private readonly PremiumFeedbackSynchronizer $feedback) {}
    public function queuePrivacyErasure(string $customerId): void
    {
        if (!preg_match('/^[1-9]\d*$/D', $customerId) || !$this->connection->configured()) { return; }
        $state = $this->state->state();
        $key = hash('sha256', $customerId);
        $state['privacy'][$key] = ['customer_id' => $customerId, 'attempts' => 0, 'status' => 'pending'];
        $this->state->save($state);
    }
    private function processProtections(array $state): array
    {
        foreach ($state['privacy'] as $key => $request) {
            if (($request['status'] ?? '') !== 'pending') { continue; }
            try {
                $this->client->execute('erase', ['customer_id' => $request['customer_id'], 'confirm' => $request['customer_id']]);
                unset($state['privacy'][$key]);
            } catch (\Throwable $error) {
                $state['privacy'][$key]['attempts']++;
                $state['privacy'][$key]['last_error'] = 'Remote privacy synchronization pending.';
            }
        }
        if ($state['protection']) {
            try {
                $this->client->execute($state['protection']['operation'], $state['protection']['input']);
                $state['protection'] = null;
            } catch (\Throwable $error) { $state['protection']['attempts']++; }
        }
        return $state;
    }
    public function tick(?int $now = null): array
    {
        $now ??= time(); $owner = $this->state->acquireLock($now);
        if ($owner === null) { return ['status' => 'already_running']; }
        try {
            $state = $this->state->state();
            if (!$this->connection->configured()) { return ['status' => 'not_configured']; }
            $state = $this->processProtections($state); $this->state->save($state);
            if (!$this->connection->serverEnabled || !$state['enabled']) { return ['status' => 'disabled', 'pending_privacy' => count($state['privacy'])]; }
            try { $this->feedback->synchronize(); }
            catch (\Throwable $error) {
                $state = $this->state->state(); $state['last_sync'] = ['status' => 'failed', 'at' => gmdate('c', $now), 'message' => 'Premium feedback is unavailable.'];
                $this->state->save($state);
                // Do not run sending while local consent/suppression feedback is unavailable.
                return ['status' => 'feedback_unavailable'];
            }
            $state = $this->state->state();
            if ($state['schedule_owner'] !== 'plugin') { return ['status' => 'service_scheduler']; }
            $stamp = function_exists('wp_date') ? wp_date('Y-m-d-N-G', $now) : gmdate('Y-m-d-N-G', $now);
            $parts = explode('-', $stamp); $hour = (int)array_pop($parts); $weekday = (int)array_pop($parts) % 7;
            $date = implode('-', $parts); $month = substr($date, 0, 7); $day = (int)substr($date, 8, 2);
            if ($state['reviews_enabled'] && $hour >= $state['daily_hour']) {
                $jobs = ['daily:'.$date => 'daily'];
                if ($weekday === (int)$state['weekly_day']) { $jobs['weekly:'.$date] = 'weekly'; }
                if ($day === 1) { $jobs['monthly:'.$month] = 'monthly'; }
                foreach ($jobs as $key => $cadence) {
                    if (isset($state['jobs'][$key])) { continue; }
                    try {
                        $result = $this->client->execute('review', ['cadence' => $cadence]);
                        $state['jobs'][$key] = ['status' => 'completed', 'at' => gmdate('c', $now), 'report_id' => $result['report_id'] ?? null];
                    } catch (\Throwable $error) {
                        $state['jobs'][$key] = ['status' => 'unknown', 'at' => gmdate('c', $now), 'message' => 'Inspect remote report before manually retrying.'];
                    }
                    $state['jobs'] = array_slice($state['jobs'], -120, null, true); $this->state->save($state);
                }
            }
            if ($state['worker_enabled']) {
                try { $this->client->execute('worker'); $state['last_worker'] = ['status' => 'completed','at' => gmdate('c', $now)]; }
                catch (\Throwable $error) { $state['last_worker'] = ['status' => 'unknown','at' => gmdate('c', $now),'message' => 'Inspect the premium outbox before retrying.']; }
                $this->state->save($state);
            }
            return ['status' => 'completed'];
        } finally { $this->state->releaseLock($owner); }
    }
}
