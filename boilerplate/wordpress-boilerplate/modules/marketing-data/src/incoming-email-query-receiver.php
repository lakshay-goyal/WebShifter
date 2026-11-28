<?php

declare(strict_types=1);

namespace Agency\Modules\MarketingData;

require_once __DIR__ . '/email-message-history-ledger.php';
/** Capture receiving metadata and retrieve pending incoming email bodies with bounded retries. */
final class IncomingEmailQueryReceiver
{

    public function __construct(public readonly MarketingHistoryRecordStorage $store = new MarketingHistoryRecordRepository())
    {
    }

    public function recordProviderEmailEvent(array $input): bool
    {
        if (($input['type'] ?? '') !== 'email.received') {
            return false;
        }$d = $input['data'] ?? [];
        $at = strtotime($input['created_at'] ?? '');
        if (!preg_match('/^[A-Za-z0-9-]{1,200}$/D', (string)($d['email_id'] ?? '')) || $at === false) {
            throw new \InvalidArgumentException('Invalid email event');
        }
        if ($this->store->findRecordById('erased-incoming:'.hash('sha256', $d['email_id']))) {
            return true;
        }
        $this->store->insertRecordIfMissing('incoming:'.hash('sha256', $d['email_id']), 'incoming', '', ['id' => $d['email_id'],'from' => substr((string)($d['from'] ?? ''), 0, 320),'to' => array_slice($d['to'] ?? [], 0, 50),'subject' => substr((string)($d['subject'] ?? ''), 0, 1000),'at' => $at * 1000,'receivedAt' => EmailMessageHistoryLedger::getCurrentTimeInMilliseconds(),'status' => 'pending','attempts' => 0,'text' => '','attachments' => [],'senderVerified' => false]);
        return true;
    }

    public function processPendingProviderMessages(): void
    {
        $key = (string)EmailMessageHistoryLedger::readMarketingSetting('resend_api_key', '');
        if ($key === '') {
            return;
        }
        $rows = [];
        if ($this->store instanceof MarketingHistoryRecordRepository) {
            global $wpdb;
            $table = $this->store->getDatabaseTableName();
            $raw = $wpdb->get_results("SELECT id,parent,payload FROM $table WHERE kind='incoming' AND JSON_UNQUOTE(JSON_EXTRACT(payload,'$.status'))='pending' ORDER BY updated_at ASC LIMIT 1", ARRAY_A);
            if ($wpdb->last_error) {
                throw new \RuntimeException('Incoming queue unavailable');
            }foreach ($raw as $r) {
                $rows[] = ['id' => $r['id'],'parent' => $r['parent'],'value' => json_decode($r['payload'], true, 512, JSON_THROW_ON_ERROR)];
            }
        } else {
            $rows = $this->store->listRecords('incoming', null, 1000);
        }
        foreach ($rows as $row) {
            $m = $row['value'];
            if ($m['status'] !== 'pending' || $m['attempts'] >= 5) {
                continue;
            }
            try {
                $r = wp_remote_get('https://api.resend.com/emails/receiving/'.rawurlencode($m['id']), ['timeout' => 5,'headers' => ['Authorization' => 'Bearer '.$key]]);
                if (is_wp_error($r) || wp_remote_retrieve_response_code($r) !== 200) {
                    throw new \RuntimeException('Receiving API unavailable');
                }$body = json_decode(wp_remote_retrieve_body($r), true, 64, JSON_THROW_ON_ERROR);
                $current = $this->store->findRecordById($row['id']);
                if (!$current) {
                    continue;
                }$current['status'] = 'received';
                $current['text'] = substr((string)($body['text'] ?? ''), 0, 1000000);
                $current['html'] = substr((string)($body['html'] ?? ''), 0, 1000000);
                $current['bodyTruncated'] = strlen((string)($body['text'] ?? '')) > 1000000 || strlen((string)($body['html'] ?? '')) > 1000000;
                $current['attachments'] = array_map(static fn ($a) => ['filename' => substr((string)($a['filename'] ?? ''), 0, 300),'content_type' => substr((string)($a['content_type'] ?? ''), 0, 100)], $body['attachments'] ?? []);
                $this->store->saveRecord($row['id'], 'incoming', $current['customerId'] ?? ($row['parent'] ?? ''), $current);
            } catch (\Throwable) {
                $current = $this->store->findRecordById($row['id']);
                if ($current) {
                    $current['attempts']++;
                    $current['status'] = $current['attempts'] >= 5 ? 'held' : 'pending';
                    $this->store->saveRecord($row['id'],'incoming',$current['customerId'] ?? ($row['parent'] ?? ''),$current);
                }
            }break;
        }
    }
}
