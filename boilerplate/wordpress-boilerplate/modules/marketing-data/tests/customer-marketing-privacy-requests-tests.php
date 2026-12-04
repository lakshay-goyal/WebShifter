<?php

declare(strict_types=1);
// Privacy export/erase coverage, the single provider call path and receipt telemetry. No database, mail or network.
// Run: php modules/marketing-data/tests/customer-marketing-privacy-requests-tests.php

require __DIR__ . '/in-memory-marketing-history-repository.php';
require __DIR__ . '/../src/customer-marketing-privacy-requests.php';
// The one-time email-automation queue shares the provider path; premium clients do not carry it.
$hasEmailAutomation = is_file(__DIR__ . '/../../email-automation/src/email-sequence-job-queue.php');
if ($hasEmailAutomation) {
    require __DIR__ . '/../../email-automation/src/email-sequence-job-queue.php';
}

use Agency\Modules\MarketingData\{CustomerMarketingPrivacyRequests, EmailMessageHistoryLedger};
use Agency\Modules\EmailAutomation\EmailSequenceJobQueue;

$options = [];
$meta = [];
$settings = ['resend_api_key' => 're_test_key_123456'];
$http = null;
$telemetry = [];
final class WP_Error {}
final class TestUser { public function __construct(public int $ID, public string $user_email) {} }
function agency_setting($module, $key, $default = null) { return $GLOBALS['settings'][$key] ?? $default; }
$users = ['buyer@example.test' => 7, 'waiter@example.test' => 8];
$postmeta = [];
$orders = [];
function get_user_by($field, $value) { $id = $GLOBALS['users'][$value] ?? 0; return $id ? new TestUser($id, $value) : false; }
function get_post_meta($id, $key, $single = true) { return $GLOBALS['postmeta'][$id][$key] ?? ''; }
function update_post_meta($id, $key, $value) { $GLOBALS['postmeta'][$id][$key] = $value; return true; }
function delete_post_meta($id, $key) { unset($GLOBALS['postmeta'][$id][$key]); return true; }
function get_the_title($id) { return 'Product ' . $id; }
final class TestOrder { public function __construct(private string $phone) {} public function get_billing_phone() { return $this->phone; } public function get_shipping_phone() { return ''; } }
function wc_get_orders(array $args) { $GLOBALS['orderQueries'][] = $args; return array_map(fn ($p) => new TestOrder($p), $GLOBALS['orders'][$args['billing_email'] ?? ''] ?? []); }
function get_user_meta($id, $key, $single = true) { return $GLOBALS['meta'][$id][$key] ?? ''; }
function update_user_meta($id, $key, $value) { $GLOBALS['meta'][$id][$key] = $value; }
function delete_user_meta($id, $key) { unset($GLOBALS['meta'][$id][$key]); return true; }
function get_option($name, $default = false) { return array_key_exists($name, $GLOBALS['options']) ? $GLOBALS['options'][$name] : $default; }
function delete_option($name) { unset($GLOBALS['options'][$name]); return true; }
function wp_json_encode($v, $flags = 0) { return json_encode($v, $flags); }
function is_wp_error($v) { return $v instanceof WP_Error; }
function wp_remote_post($url, $args) { $GLOBALS['lastRequest'] = $args; return $GLOBALS['http']; }
function wp_remote_retrieve_response_code($r) { return $r['code']; }
function wp_remote_retrieve_header($r, $h) { return $r['headers'][$h] ?? ''; }
function wp_remote_retrieve_body($r) { return $r['body']; }
function agency_record_agent_event(array $e): bool { $GLOBALS['telemetry'][] = $e; return true; }
final class TestWpdb
{
    public string $options = 'wp_options';
    public string $postmeta = 'wp_postmeta';
    public function esc_like($s) { return addcslashes($s, '_%\\'); }
    public function prepare($q, ...$a) { return [$q, $a]; }
    public function get_col($p)
    {
        if (str_contains($p[0], 'postmeta')) {
            [$key, $limit] = $p[1];
            return array_slice(array_keys(array_filter($GLOBALS['postmeta'], fn ($m) => array_key_exists($key, $m))), 0, $limit);
        }
        [$like, $limit, $offset] = $p[1];
        $prefix = stripslashes(rtrim($like, '%'));
        $names = array_values(array_filter(array_keys($GLOBALS['options']), fn ($k) => str_starts_with($k, $prefix)));
        return array_slice($names, $offset, $limit);
    }
}
$wpdb = new TestWpdb();
final class TestChatStore
{
    public array $records = [];
    public function findRecordById(string $id): ?array { return $this->records[$id]['value'] ?? null; }
    public function listRecords(string $kind, ?string $parent = null, int $limit = 50, int $offset = 0): array
    {
        return array_slice(array_values(array_filter($this->records, fn ($r) => $r['kind'] === $kind && ($parent === null || $r['parent'] === $parent))), $offset, $limit);
    }
    public function add(string $id, string $kind, string $parent, array $value): void { $this->records[$id] = ['id' => $id, 'kind' => $kind, 'parent' => $parent, 'value' => $value]; }
}

$n = 0;
function verify_test(bool $ok, string $label): void
{
    if (!$ok) {
        throw new RuntimeException('FAIL: ' . $label);
    }
    $GLOBALS['n']++;
    echo "PASS: $label\n";
}
$conv = static fn (string $key) => 'conversation:' . hash('sha256', $key);

// ---- Fixture: a registered customer (7) and a guest -------------------------------------------------------------
$store = new MarketingTestStore();
$ledger = new EmailMessageHistoryLedger($store);
$userMsg = str_repeat('a', 64);
$guestMsg = str_repeat('b', 64);
$ledger->recordEmailSnapshotBeforeSending(['id' => $userMsg, 'customerId' => '7', 'workflowId' => 'welcome', 'stepId' => 's1', 'templateId' => 'hello', 'revision' => 'r1', 'to' => 'buyer@example.test', 'subject' => 'Hi', 'html' => '<p>x</p>', 'text' => 'x']);
$ledger->recordEmailSnapshotBeforeSending(['id' => $guestMsg, 'customerId' => CustomerMarketingPrivacyRequests::guestCustomerId('guest@example.test'), 'workflowId' => 'cart', 'stepId' => 's1', 'templateId' => 'cart', 'revision' => 'r1', 'to' => 'guest@example.test', 'subject' => 'Cart', 'html' => '<p>y</p>', 'text' => 'y']);
$store->saveRecord('incoming:1', 'incoming', '7', ['id' => 'in-1', 'from' => 'buyer@example.test', 'subject' => 'Question']);
$linked = $conv('acct:15550001111');
$store->saveRecord($linked, 'link', '7', ['conversationId' => $linked, 'customerId' => '7', 'method' => 'staff_verified']);
$meta[7] = ['agency_email_marketing_consent' => 'yes', 'agency_email_suppressed' => 'no', 'agency_email_activity' => ['token' => 'secret-token', 'time' => 1, 'values' => ['cart.id' => 'secret-token', 'cart.total_price' => '10']], 'agency_email_cap_log' => [1, 2], 'billing_phone' => '+1 (555) 000-2222'];
$options[CustomerMarketingPrivacyRequests::guestOptionName('guest@example.test')] = ['consent' => 'yes', 'cap' => [3]];
$options['agency_email_step_done'] = ['state' => 'done', 'at' => 1, 'job' => ['user' => 7, 'workflow' => 'welcome', 'step' => 's1']];
$options['agency_email_step_inflight'] = ['state' => 'submitting', 'at' => 2, 'job' => ['user' => 7, 'workflow' => 'welcome', 'step' => 's2']];
$options['agency_email_step_guest'] = ['state' => 'sent', 'at' => 3, 'job' => ['user' => 0, 'guest' => 'guest@example.test', 'workflow' => 'cart', 'step' => 's1']];
$options['agency_email_step_other'] = ['state' => 'done', 'at' => 4, 'job' => ['user' => 9, 'workflow' => 'welcome', 'step' => 's1']];
$options['agency_email_step_legacy'] = 'done';
$chats = new TestChatStore();
$chats->add('connection', 'connection', '', ['accountKey' => 'acct']);
$chats->add($linked, 'conversation', '', ['contact' => '15550001111', 'phone' => '15550001111']);
$chats->add($linked . ':m', 'message', $linked, ['body' => 'linked hello']);
$byId = $conv('acct:15550002222');
$chats->add($byId, 'conversation', '', ['contact' => '15550002222']);
$scanned = $conv('other:5550002222');
$chats->add($scanned, 'conversation', '', ['contact' => '5550002222']);
$chats->add($conv('acct:19998887777'), 'conversation', '', ['contact' => '19998887777']);
$erased = [];
$privacy = new CustomerMarketingPrivacyRequests($store, $chats, function (string $id) use (&$erased): void { $erased[] = $id; });

// ---- Export -------------------------------------------------------------------------------------------------------
$export = $privacy->export('Buyer@Example.test', 1);
$byGroup = [];
foreach ($export['data'] as $item) {
    $byGroup[$item['group_id']][] = $item;
}
$flat = json_encode($export['data']);
verify_test($export['done'] === true, 'Export finishes on one page for a small history');
verify_test(isset($byGroup['agency-marketing']) && str_contains($flat, $userMsg), 'Export includes ledger messages and events');
verify_test(isset($byGroup['agency-marketing-incoming']), 'Export includes incoming queries');
verify_test(str_contains($flat, 'agency_email_marketing_consent') && str_contains($flat, 'agency_email_cap_log'), 'Export includes email user meta');
verify_test(!str_contains($flat, 'secret-token'), 'Export omits recovery tokens from activity snapshots');
verify_test(isset($byGroup['agency-marketing-email-steps']) && str_contains($flat, 'agency_email_step_done') && str_contains($flat, 'agency_email_step_inflight') && !str_contains($flat, 'agency_email_step_other'), 'Export includes only this customer\'s step options');
$waIds = array_column($byGroup['agency-marketing-whatsapp'] ?? [], 'item_id');
sort($waIds);
$expected = [$linked, $byId, $scanned];
sort($expected);
verify_test($waIds === $expected, 'Export includes linked and phone-matched unlinked WhatsApp conversations, each once');
$guestExport = $privacy->export('guest@example.test', 1);
$guestFlat = json_encode($guestExport['data']);
verify_test(str_contains($guestFlat, $guestMsg) && str_contains($guestFlat, 'Guest email consent') && str_contains($guestFlat, 'agency_email_step_guest') && !str_contains($guestFlat, $userMsg), 'Guest export covers guest ledger, guest record and guest steps only');
$nobody = $privacy->export('nobody@example.test', 1);
verify_test($nobody['data'] === [] && $nobody['done'], 'Unknown address exports nothing');

// ---- Erase --------------------------------------------------------------------------------------------------------
$result = $privacy->erase('buyer@example.test', 1);
verify_test(is_int($result['items_removed']) && $result['items_removed'] === 1 + 4 + 2 + 3, 'Eraser reports a real count (1 step, 4 meta, ledger message + incoming, 3 conversations)');
verify_test($result['items_retained'] === true && str_contains(implode(' ', $result['messages']), 'being sent'), 'In-flight step is retained and reported');
verify_test(isset($options['agency_email_step_inflight']) && !isset($options['agency_email_step_done']) && isset($options['agency_email_step_other']) && isset($options['agency_email_step_legacy']), 'Only this customer\'s finished step options are deleted');
verify_test(!isset($meta[7]['agency_email_marketing_consent']) && !isset($meta[7]['agency_email_activity']) && isset($meta[7]['billing_phone']), 'Email user meta deleted, unrelated meta kept');
verify_test(!$store->listRecords('email', '7') && !$store->listRecords('incoming', '7'), 'Ledger messages and incoming queries erased');
sort($erased);
verify_test($erased === $expected, 'Linked and unlinked WhatsApp conversations erased');
verify_test($result['done'] === true, 'Eraser finishes');
$guestResult = $privacy->erase('guest@example.test', 1);
verify_test($guestResult['items_removed'] === 3 && $guestResult['items_retained'] === false && $guestResult['messages'] === [], 'Guest erasure removes guest step, guest record and guest ledger message');
verify_test(!isset($options[CustomerMarketingPrivacyRequests::guestOptionName('guest@example.test')]) && !$store->listRecords('email', CustomerMarketingPrivacyRequests::guestCustomerId('guest@example.test')), 'Guest record and ledger gone');
$again = $privacy->erase('nobody@example.test', 1);
verify_test($again['items_removed'] === 0 && $again['done'], 'Erasing an unknown address reports zero');

// ---- One provider call path ------------------------------------------------------------------------------------------
$cases = [
    'accepted' => [['code' => 202, 'headers' => [], 'body' => '{"id":"re_1"}'], ['status' => 'accepted', 'id' => 're_1']],
    'rate limited' => [['code' => 429, 'headers' => ['retry-after' => '30'], 'body' => '{}'], ['status' => 'retry', 'retry_after' => '30', 'http' => 429]],
    'server error' => [['code' => 500, 'headers' => [], 'body' => ''], ['status' => 'retry', 'retry_after' => null, 'http' => 500]],
    'rejected' => [['code' => 400, 'headers' => [], 'body' => '{"message":"bad"}'], 'Provider submission not accepted'],
    'transport error' => [new WP_Error(), 'Provider submission uncertain'],
];
$payload = ['from' => 'Store <s@example.test>', 'to' => ['b@example.test'], 'subject' => 'S', 'html' => '<p>x</p>', 'text' => 'x'];
foreach ($cases as $label => [$response, $expect]) {
    $http = $response;
    $outcomes = [];
    $entryPoints = [fn () => EmailMessageHistoryLedger::submitProviderEmail($payload, 'msg-1')];
    if ($hasEmailAutomation) {
        $entryPoints[] = fn () => EmailSequenceJobQueue::submitToHttpProvider($payload, 'msg-1');
    }
    foreach ($entryPoints as $call) {
        try {
            $outcomes[] = $call();
        } catch (RuntimeException $e) {
            $outcomes[] = $e->getMessage();
        }
    }
    verify_test($outcomes[0] === $expect && ($outcomes[1] ?? $expect) === $expect, "Provider $label classified identically by both entry points");
}
verify_test(($lastRequest['headers']['Idempotency-Key'] ?? '') === 'msg-1' && str_contains($lastRequest['body'], 'agency_message'), 'Provider request carries the idempotency key and message tag');
$http = $cases['accepted'][0];
verify_test((new EmailMessageHistoryLedger($store))->sendProviderMessage($payload, 'msg-2') === 're_1', 'sendProviderMessage returns the provider id');
$http = $cases['rate limited'][0];
try {
    (new EmailMessageHistoryLedger($store))->sendProviderMessage($payload, 'msg-3');
    verify_test(false, 'sendProviderMessage retry');
} catch (RuntimeException $e) {
    verify_test($e->getMessage() === 'Provider submission not accepted', 'sendProviderMessage treats a retryable response as not accepted');
}
$settings['resend_api_key'] = '';
if ($hasEmailAutomation) {
    verify_test(EmailSequenceJobQueue::submitToHttpProvider($payload, 'msg-4') === null, 'No key means no provider (SMTP path)');
}

// ---- Receipt telemetry -------------------------------------------------------------------------------------------
$tStore = new MarketingTestStore();
$tLedger = new EmailMessageHistoryLedger($tStore);
$member = str_repeat('c', 64);
$guestOne = str_repeat('d', 64);
$tLedger->recordEmailSnapshotBeforeSending(['id' => $member, 'customerId' => '7', 'workflowId' => 'welcome', 'stepId' => 'send_1', 'templateId' => 'hello', 'revision' => 'rev1', 'to' => 'buyer@example.test', 'subject' => 'S', 'html' => 'h', 'text' => 't']);
$tLedger->recordEmailSnapshotBeforeSending(['id' => $guestOne, 'customerId' => 'guest:abc', 'workflowId' => 'cart', 'stepId' => 'send_2', 'templateId' => 'cart', 'revision' => 'rev2', 'to' => 'guest@example.test', 'subject' => 'S', 'html' => 'h', 'text' => 't']);
$tLedger->recordProviderAcceptedEmail($member, 'p-member');
$tLedger->recordProviderAcceptedEmail($guestOne, 'p-guest');
$at = 1800000000000;
$ev = fn (string $id, string $pid, string $type, string $link = '') => ['id' => $id, 'providerId' => $pid, 'type' => $type, 'at' => $at, 'receivedAt' => $at, 'link' => $link, 'messageId' => ''];
$telemetry = [];
$tLedger->recordProviderEmailEvent($ev('e1', 'p-member', 'sent'));
$tLedger->recordProviderEmailEvent($ev('e2', 'p-member', 'opened'));
$tLedger->recordProviderEmailEvent($ev('e3', 'p-member', 'clicked', 'https://store.example.test/products/a?amid=1'));
$tLedger->recordProviderEmailEvent($ev('e4', 'p-guest', 'bounced'));
$tLedger->recordProviderEmailEvent($ev('e4', 'p-guest', 'bounced'));
$byType = array_column($telemetry, null, 'type');
verify_test(count($telemetry) === 3 && !isset($byType['sent']), 'Telemetry records opened, clicked and bounced once each; sent is skipped');
verify_test($byType['opened']['id'] === 'email:opened:' . $member && $byType['opened']['customer'] === ['user' => 7] && $byType['opened']['workflow_id'] === 'welcome' && $byType['opened']['step_id'] === 'send_1' && $byType['opened']['package_rev'] === 'rev1' && $byType['opened']['occurred_at'] === 1800000000, 'Opened event carries ids, workflow, step, revision and time');
verify_test($byType['clicked']['attrs'] === ['template' => 'hello', 'link_host' => 'store.example.test'], 'Click telemetry keeps only the link host');
verify_test($byType['bounced']['id'] === 'email:bounced:' . $guestOne && $byType['bounced']['customer'] === ['email' => 'guest@example.test'], 'Guest bounce is identified by email (hashed by the recorder)');

// ---- Guest who ordered, then chatted on WhatsApp (no WordPress user) ----------------------------------------------
$orders['walkin@example.test'] = ['(555) 010-3333', '555-010-3333', '12'];
$gChats = new TestChatStore();
$gChats->add('connection', 'connection', '', ['accountKey' => 'acct']);
$guestChat = $conv('acct:15550103333');
$gChats->add($guestChat, 'conversation', '', ['contact' => '15550103333', 'phone' => '15550103333']);
$gChats->add($guestChat . ':m', 'message', $guestChat, ['body' => 'where is my order?']);
$gChats->add($conv('acct:15559990000'), 'conversation', '', ['contact' => '15559990000']);
$gErased = [];
$gPrivacy = new CustomerMarketingPrivacyRequests(new MarketingTestStore(), $gChats, function (string $id) use (&$gErased): void { $gErased[] = $id; });
verify_test(CustomerMarketingPrivacyRequests::customerPhoneDigitsForEmail('Walkin@Example.test') === ['5550103333'] && end($orderQueries) === ['billing_email' => 'walkin@example.test', 'limit' => 50, 'return' => 'objects'], 'Guest phone comes from their recent orders, deduplicated, short numbers dropped');
verify_test(CustomerMarketingPrivacyRequests::comparablePhoneDigits('+1 (555) 010-2000') === '5550102000' && CustomerMarketingPrivacyRequests::comparablePhoneDigits('12345') === null, 'Phones compare on their last 10 digits, like Shopify');
$queriesBefore = count($orderQueries);
CustomerMarketingPrivacyRequests::customerPhoneDigitsForEmail('buyer@example.test');
verify_test(count($orderQueries) === $queriesBefore, 'A registered customer uses the account phone, not an order query');
$walkin = $gPrivacy->export('walkin@example.test', 1);
verify_test(array_column($walkin['data'], 'item_id') === [$guestChat] && str_contains(json_encode($walkin['data']), 'where is my order?'), 'Guest export includes the phone-matched WhatsApp conversation and its messages');
verify_test($gPrivacy->phoneMatchedWhatsAppNumbers('walkin@example.test') === ['15550103333'], 'Phone-matched WhatsApp numbers are reported for agent-event refs');
$walkinErase = $gPrivacy->erase('walkin@example.test', 1);
verify_test($gErased === [$guestChat] && $walkinErase['items_removed'] === 1, 'Guest erasure erases the phone-matched WhatsApp conversation');
verify_test($gPrivacy->export('noorders@example.test', 1)['data'] === [], 'A guest without orders matches no conversation');

// ---- Back-in-stock waiting lists ----------------------------------------------------------------------------------
$meta[8] = ['agency_email_notify_me' => [101 => ['id' => 'n-101', 'at' => 1700000000]]];
$postmeta[101] = ['_agency_email_notify_me' => [8, 9]];
$postmeta[102] = ['_agency_email_notify_me' => [8]];
$postmeta[103] = ['_agency_email_notify_me' => [9]];
$postmeta[104] = ['other' => 'x'];
$bPrivacy = new CustomerMarketingPrivacyRequests(new MarketingTestStore(), new TestChatStore(), fn () => null);
$bExport = $bPrivacy->export('waiter@example.test', 1);
$alerts = array_values(array_filter($bExport['data'], fn ($i) => $i['group_id'] === 'agency-marketing-back-in-stock'));
verify_test(array_column($alerts, 'item_id') === ['back-in-stock-101', 'back-in-stock-102'] && $alerts[0]['data'][0]['value'] === 'Product 101' && $alerts[0]['data'][2]['value'] === '1700000000', 'Export lists every back-in-stock alert, including ones trimmed from the account list');
$bErase = $bPrivacy->erase('waiter@example.test', 1);
verify_test(($postmeta[101]['_agency_email_notify_me'] ?? null) === [9] && !isset($postmeta[102]['_agency_email_notify_me']) && $postmeta[103]['_agency_email_notify_me'] === [9], 'Erasure takes the customer off each product waiting list and keeps other customers');
verify_test(!isset($meta[8]['agency_email_notify_me']) && $bErase['items_removed'] === 2 + 1, 'Erasure deletes the account list too and counts the product lists');
verify_test(array_filter($bPrivacy->export('waiter@example.test', 1)['data'], fn ($i) => $i['group_id'] === 'agency-marketing-back-in-stock') === [], 'Nothing left to export after erasure');

echo "Customer marketing privacy and provider: $n assertions passed\n";
