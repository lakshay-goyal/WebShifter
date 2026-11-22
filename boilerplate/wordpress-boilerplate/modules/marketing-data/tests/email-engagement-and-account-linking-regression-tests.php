<?php

declare(strict_types=1);
require __DIR__ . '/in-memory-marketing-history-repository.php';
require __DIR__ . '/../src/whatsapp-customer-account-linking.php';
require __DIR__ . '/../src/incoming-email-query-receiver.php';
use Agency\Modules\MarketingData\{EmailMessageHistoryLedger,WhatsAppCustomerAccountLinking,IncomingEmailQueryReceiver};

$meta = [];
function agency_setting($module, $key, $fallback = null)
{
    return $fallback;
}function update_user_meta($id, $key, $value)
{
    $GLOBALS['meta'][$id][$key] = $value;
}
$n = 0;
function verify_test(bool $ok, string $label): void
{
    if (!$ok) {
        throw new RuntimeException($label);
    }$GLOBALS['n']++;
    echo "PASS: $label\n";
}
$store = new MarketingTestStore();
$ledger = new EmailMessageHistoryLedger($store);
$id = str_repeat('a', 64);
$now = 1800000000000;
$ledger->recordEmailSnapshotBeforeSending(['id' => $id,'customerId' => '1','workflowId' => 'welcome','stepId' => 'send','templateId' => 'hello','revision' => 'v1','to' => 'buyer@example.test','subject' => 'Snapshot subject','html' => '<p>Original body</p>','text' => 'Original body']);
$early = ['id' => 'early','providerId' => 'provider-1','type' => 'opened','at' => $now,'receivedAt' => $now,'link' => '','messageId' => ''];
$ledger->recordProviderEmailEvent($early);
verify_test(count($store->listRecords('receipt')) === 1, 'Early event retained until provider mapping exists');
$ledger->recordProviderAcceptedEmail($id, 'provider-1');
verify_test($store->findRecordById('email:'.$id)['opens'] === 1, 'Early event reconciles after send acceptance');
$ledger->recordProviderEmailEvent($early);
verify_test($store->findRecordById('email:'.$id)['opens'] === 1, 'Duplicate event cannot inflate open counts');
$ledger->recordProviderEmailEvent(array_merge($early, ['id' => 'earlier-open','at' => $now - 1000]));
$ledger->recordProviderEmailEvent(array_merge($early, ['id' => 'delivered','type' => 'delivered','at' => $now - 2000]));
$m = $store->findRecordById('email:'.$id);
verify_test($m['firstOpenedAt'] === $now - 1000 && $m['status'] === 'opened', 'Out-of-order delivery does not downgrade open state');
verify_test($m['html'] === '<p>Original body</p>', 'Exact published message body retained');
verify_test(EmailMessageHistoryLedger::calculateObservedEmailEngagementTimes($m)['readingDurationSeconds'] === null, 'Reading duration remains unknown');
$ledger->recordProviderEmailEvent(array_merge($early, ['id' => 'bounce','type' => 'bounced']));
verify_test($meta[1]['agency_email_suppressed'] === 'yes', 'Bounce feedback suppresses future marketing');
$secret = 'whsec_'.base64_encode(str_repeat('k', 32));
$raw = json_encode(['type' => 'email.opened','created_at' => gmdate('c', (int)($now / 1000)),'data' => ['email_id' => 'provider-1']]);
$headers = ['svix-id' => 'event_1','svix-timestamp' => (string)($now / 1000),'svix-signature' => 'v1,'.base64_encode(hash_hmac('sha256', 'event_1.'.($now / 1000).'.'.$raw, str_repeat('k', 32), true))];
verify_test(EmailMessageHistoryLedger::verifyResendWebhookSignatureAndTimestamp($raw, $headers, $secret, $now), 'Valid signed raw payload accepted');
verify_test(!EmailMessageHistoryLedger::verifyResendWebhookSignatureAndTimestamp($raw.' ', $headers, $secret, $now), 'Modified signed payload rejected');
verify_test(!EmailMessageHistoryLedger::verifyResendWebhookSignatureAndTimestamp($raw, $headers, $secret, $now + 400000), 'Expired signature rejected');
$ledger->eraseCustomerEmailHistory('1');
$ledger->recordProviderEmailEvent(array_merge($early, ['id' => 'late-after-erase']));
verify_test(!$store->listRecords('email') && !$store->listRecords('event'), 'Erasure removes content and late receipts cannot recreate it');
$links = new WhatsAppCustomerAccountLinking($store);
$issued = $links->createExpiringWhatsAppAccountLinkCode('1', $now);
$conversation = 'conversation:'.str_repeat('b', 64);
verify_test($links->verifyAndConsumeWhatsAppAccountLinkCode($conversation, 'LINK '.$issued['code'], $now)['linked'], 'Account code links customer and contact');
verify_test(!$links->verifyAndConsumeWhatsAppAccountLinkCode($conversation, 'LINK '.$issued['code'], $now)['linked'], 'Account code is single-use');
$expired = $links->createExpiringWhatsAppAccountLinkCode('1', $now + 61000);
verify_test(!$links->verifyAndConsumeWhatsAppAccountLinkCode($conversation, 'LINK '.$expired['code'], $now + 700000)['linked'], 'Expired account code rejected');
$incoming = new IncomingEmailQueryReceiver($store);
$body = ['type' => 'email.received','created_at' => gmdate('c', (int)($now / 1000)),'data' => ['email_id' => 'inbound-1','from' => 'sender@example.test','to' => ['support@example.test'],'subject' => 'Customer question']];
$incoming->recordProviderEmailEvent($body);
$incoming->recordProviderEmailEvent($body);
verify_test(count($store->listRecords('incoming')) === 1,'Incoming queries are durable and deduplicated');
verify_test($store->listRecords('incoming')[0]['value']['senderVerified'] === false,'Incoming sender does not authenticate a customer');
echo "Marketing ledger: $n assertions passed\n";
