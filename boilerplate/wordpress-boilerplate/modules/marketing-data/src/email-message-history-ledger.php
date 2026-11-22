<?php

declare(strict_types=1);

namespace Agency\Modules\MarketingData;

require_once __DIR__ . '/marketing-history-record-repository.php';
/** Persist rendered email snapshots and idempotent engagement events, reconcile early callbacks and erase retained content. */
final class EmailMessageHistoryLedger
{

    public function __construct(public readonly MarketingHistoryRecordStorage $store = new MarketingHistoryRecordRepository())
    {
    }

    public static function getCurrentTimeInMilliseconds(): int
    {
        return (int)(microtime(true) * 1000);
    }

    public static function verifyResendWebhookSignatureAndTimestamp(string $raw, array $headers, string $secret, ?int $now = null): bool
    {
        $now ??= self::getCurrentTimeInMilliseconds();
        $id = $headers['svix-id'] ?? '';
        $stamp = $headers['svix-timestamp'] ?? '';
        if (strlen($raw) > 1000000 || !preg_match('/^[\w-]{1,200}$/D', $id) || !preg_match('/^\d{10}$/D', $stamp) || abs($now - (int)$stamp * 1000) > 300000 || !str_starts_with($secret, 'whsec_')) {
            return false;
        }
        $key = base64_decode(substr($secret, 6), true);
        if ($key === false || strlen($key) < 16) {
            return false;
        }
        $expected = base64_encode(hash_hmac('sha256', "$id.$stamp.$raw", $key, true));
        foreach (preg_split('/\s+/', $headers['svix-signature'] ?? '') as $sig) {
            if (str_starts_with($sig, 'v1,') && hash_equals($expected, substr($sig, 3))) {
                return true;
            }
        }
        return false;
    }

    public static function parseResendEmailEngagementEvent(array $input, string $id, ?int $now = null): ?array
    {
        $now ??= self::getCurrentTimeInMilliseconds();
        $type = $input['type'] ?? '';
        if (!in_array($type, ['email.sent','email.delivered','email.delivery_delayed','email.opened','email.clicked','email.bounced','email.complained','email.failed','email.suppressed'], true)) {
            return null;
        }
        $pid = $input['data']['email_id'] ?? null;
        $stamp = strtotime($type === 'email.clicked' ? ($input['data']['click']['timestamp'] ?? $input['created_at'] ?? '') : ($input['created_at'] ?? ''));
        if (!is_string($pid) || $pid === '' || strlen($pid) > 200 || $stamp === false || $stamp * 1000 > $now + 300000) {
            throw new \InvalidArgumentException('Invalid email event');
        }
        $tags = $input['data']['tags'] ?? [];
        $messageId = $tags['agency_message'] ?? '';
        foreach ($tags as $tag) {
            if (is_array($tag) && ($tag['name'] ?? '') === 'agency_message') {
                $messageId = $tag['value'] ?? '';
            }
        }
        $link = substr((string)($input['data']['click']['link'] ?? ''), 0, 2000);
        return ['id' => $id,'providerId' => $pid,'type' => substr($type, 6),'at' => $stamp * 1000,'receivedAt' => $now,'link' => preg_match('~^https?://~', $link) ? $link : '','messageId' => is_string($messageId) && preg_match('/^[a-f0-9]{64}$/D', $messageId) ? $messageId : ''];
    }

    public static function applyEngagementEventToEmailHistory(array $m, array $e): array
    {
        if ($e['type'] === 'sent') {
            $m['sentAt'] = min($m['sentAt'] ?? $e['at'], $e['at']);
        }
        if ($e['type'] === 'delivered') {
            $m['deliveredAt'] = min($m['deliveredAt'] ?? $e['at'], $e['at']);
        }
        if ($e['type'] === 'opened') {
            $m['opens']++;
            $m['firstOpenedAt'] = min($m['firstOpenedAt'] ?? $e['at'], $e['at']);
            $m['lastOpenedAt'] = max($m['lastOpenedAt'] ?? $e['at'], $e['at']);
        }
        if ($e['type'] === 'clicked') {
            $m['clicks']++;
            $m['lastClickedAt'] = max($m['lastClickedAt'] ?? $e['at'], $e['at']);
        }
        if ($e['type'] === 'bounced') {
            $m['bounced'] = true;
        }if ($e['type'] === 'complained') {
            $m['complained'] = true;
        }
        $rank = ['submitting' => 0,'accepted' => 1,'sent' => 2,'delivery_delayed' => 2,'failed' => 3,'suppressed' => 3,'delivered' => 4,'opened' => 5,'clicked' => 6,'bounced' => 7,'complained' => 8];
        if (($rank[$e['type']] ?? 0) > ($rank[$m['status']] ?? 0)) {
            $m['status'] = $e['type'];
        }return $m;
    }

    public static function calculateObservedEmailEngagementTimes(array $m, ?int $now = null): array
    {
        $now ??= self::getCurrentTimeInMilliseconds();
        return ['firstObservedOpenSeconds' => isset($m['firstOpenedAt'],$m['sentAt']) ? max(0, ($m['firstOpenedAt'] - $m['sentAt']) / 1000) : null,'noObservedOpenSeconds' => !isset($m['firstOpenedAt']) && isset($m['sentAt']) ? max(0, ($now - $m['sentAt']) / 1000) : null,'readingDurationSeconds' => null,'readingDurationStatus' => 'Unavailable in ordinary email clients'];
    }

    public function recordEmailSnapshotBeforeSending(array $input): void
    {
        $tracking = (string)agency_setting('marketing-data', 'tracking_state', 'unknown');
        $this->store->insertRecordIfMissing('email:'.$input['id'], 'email', (string)$input['customerId'], $input + ['createdAt' => self::getCurrentTimeInMilliseconds(),'sentAt' => null,'providerId' => null,'tracking' => $tracking,'status' => 'submitting','deliveredAt' => null,'firstOpenedAt' => null,'lastOpenedAt' => null,'lastClickedAt' => null,'opens' => 0,'clicks' => 0,'bounced' => false,'complained' => false]);
    }

    public function recordProviderAcceptedEmail(string $id, string $providerId, bool $smtp = false): void
    {
        $this->store->runInDatabaseTransaction(function () use ($id, $providerId, $smtp) {
            $m = $this->store->findRecordById('email:'.$id);
            if (!$m) {
                return;
            }if ($m['providerId'] && $m['providerId'] !== $providerId) {
                throw new \RuntimeException('Provider identity changed');
            }$m['providerId'] = $providerId;
            $m['sentAt'] ??= self::getCurrentTimeInMilliseconds();
            if (in_array($m['status'], ['submitting','retry_pending','submission_failed','held'], true)) {
                $m['status'] = 'accepted';
            }if ($smtp) {
                $m['tracking'] = 'disabled';
            }$this->store->saveRecord('email:'.$id, 'email', (string)$m['customerId'], $m);
            $this->store->saveRecord('provider:'.hash('sha256', $providerId), 'provider', (string)$m['customerId'], ['messageId' => $id]);
        });
        $this->applyPendingEventsForProviderEmail($providerId);
    }

    public function recordProviderEmailEvent(array $event): void
    {
        $this->store->runInDatabaseTransaction(function () use ($event) {
            $key = 'receipt:'.hash('sha256', $event['id']);
            if ($this->store->findRecordById($key) || $this->store->findRecordById('erased-provider:'.hash('sha256', $event['providerId']))) {
                return;
            }$this->store->insertRecordIfMissing($key, 'receipt', $event['providerId'], $event);
        });
        $this->applyPendingEventsForProviderEmail($event['providerId']);
    }

    public function applyPendingEventsForProviderEmail(string $providerId): void
    {
        do {
            $rows = $this->store->listRecords('receipt', $providerId, 100);
            $progress = 0;
            foreach ($rows as $row) {
                $this->store->runInDatabaseTransaction(function () use ($row, $providerId, &$progress) {
                    $pending = $this->store->listRecords('receipt', $providerId, 100);
                    if (!in_array($row['id'], array_column($pending, 'id'), true)) {
                        return;
                    }$e = $row['value'];
                    $map = $this->store->findRecordById('provider:'.hash('sha256', $providerId));
                    $id = $map['messageId'] ?? $e['messageId'];
                    $m = $id ? $this->store->findRecordById('email:'.$id) : null;
                    if (!$m || ($m['providerId'] && $m['providerId'] !== $providerId)) {
                        return;
                    }$m['providerId'] = $providerId;
                    $m = self::applyEngagementEventToEmailHistory($m, $e);
                    $this->store->saveRecord('email:'.$id, 'email', (string)$m['customerId'], $m);
                    $this->store->saveRecord('provider:'.hash('sha256', $providerId), 'provider', (string)$m['customerId'], ['messageId' => $id]);
                    $this->store->saveRecord($row['id'], 'event', $id, $e);
                    if (in_array($e['type'], ['bounced','complained','suppressed'], true)) {
                        update_user_meta((int)$m['customerId'], 'agency_email_suppressed', 'yes');
                    }$progress++;
                });
            }
        } while ($rows && $progress);
    }

    public function recordEmailSubmissionState(string $id, string $status): void
    {
        $this->store->runInDatabaseTransaction(function () use ($id, $status) {
            $m = $this->store->findRecordById('email:'.$id);
            if ($m && !$m['providerId']) {
                $m['status'] = $status;
                $this->store->saveRecord('email:'.$id, 'email', (string)$m['customerId'], $m);
            }
        });
    }

    public function eraseEmailMessageAndEngagementHistory(array $m): void
    {
        $this->store->runInDatabaseTransaction(function () use ($m) {
            if ($m['providerId']) {
                $this->store->saveRecord('erased-provider:'.hash('sha256', $m['providerId']), 'tombstone', '', ['at' => self::getCurrentTimeInMilliseconds()]);
            }$this->store->deleteRecordsByParentId($m['id']);
            $this->store->deleteRecordById('email:'.$m['id']);
        });
    }

    public function eraseCustomerEmailHistory(string $customerId): void
    {
        do {
            $rows = $this->store->listRecords('email', $customerId, 100);
            foreach ($rows as $r) {
                $this->store->runInDatabaseTransaction(function () use ($r) {
                    $m = $r['value'];
                    if ($m['providerId']) {
                        $this->store->saveRecord('erased-provider:'.hash('sha256', $m['providerId']), 'tombstone', '', ['at' => self::getCurrentTimeInMilliseconds()]);
                    }$this->store->deleteRecordsByParentId($m['id']);
                    $this->store->deleteRecordById($r['id']);
                });
            }
        } while ($rows);
        for ($offset = 0;;$offset += 1000) {
            $rows = $this->store->listRecords('incoming', $customerId, 1000, $offset);
            foreach ($rows as $row) {
                $this->store->saveRecord('erased-incoming:'.hash('sha256', $row['value']['id']), 'tombstone', '', ['at' => self::getCurrentTimeInMilliseconds()]);
            }if (count($rows) < 1000) {
                break;
            }
        }$links = [];
        for ($offset = 0;;$offset += 1000) {
            $rows = $this->store->listRecords('link', $customerId, 1000, $offset);
            array_push($links, ...$rows);
            if (count($rows) < 1000) {
                break;
            }
        }$this->store->deleteRecordsByParentId($customerId);
        foreach ($links as $r) {
            $this->store->saveRecord($r['id'], 'link', $customerId, $r['value']);
        }
    }

    public function sendProviderMessage(array $payload, string $id): ?string
    {
        $key = (string)agency_setting('marketing-data', 'resend_api_key', '');
        if ($key === '') {
            return null;
        }
        $payload['tags'] = [['name' => 'agency_message','value' => $id]];
        $r = wp_remote_post('https://api.resend.com/emails', ['timeout' => 15,'headers' => ['Authorization' => 'Bearer '.$key,'Content-Type' => 'application/json','Idempotency-Key' => $id],'body' => wp_json_encode($payload)]);
        if (is_wp_error($r)) {
            throw new \RuntimeException('Provider submission uncertain');
        }$data = json_decode(wp_remote_retrieve_body($r),true);
        $status = wp_remote_retrieve_response_code($r);
        if ($status < 200 || $status >= 300 || empty($data['id'])) {
            throw new \RuntimeException('Provider submission not accepted');
        }return (string)$data['id'];
    }
}
