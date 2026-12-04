<?php

declare(strict_types=1);
// Agent activity privacy export/erase: registered customer, guest who ordered then chatted on WhatsApp, and the
// fallback without marketing-data. No WordPress, database or network.
// Run: php modules/agency-agents/tests/agents-privacy-tests.php

$src = dirname(__DIR__) . '/src';
require __DIR__ . '/agents-test-stubs.php';
require $src . '/agent-event-recorder.php';
require $src . '/agents-privacy.php';

use Agency\Agents\{AgentEventRecorder, AgentsPrivacy, InMemoryAgentEventStore};

final class PrivacyTestUser { public function __construct(public int $ID, public string $user_email) {} }
final class PrivacyTestOrder { public function __construct(private string $phone) {} public function get_billing_phone() { return $this->phone; } }
$GLOBALS['users'] = ['member@example.test' => 7];
$GLOBALS['usermeta'] = [7 => ['billing_phone' => '+44 20 7946 0001']];
$GLOBALS['orders'] = ['walkin@example.test' => ['(555) 010-3333']];
function get_user_by($field, $value) { $id = $GLOBALS['users'][strtolower($value)] ?? 0; return $id ? new PrivacyTestUser($id, $value) : false; }
function get_user_meta($id, $key, $single = true) { return $GLOBALS['usermeta'][$id][$key] ?? ''; }

$store = new InMemoryAgentEventStore();
AgentEventRecorder::useStore($store);
$event = static fn (string $id, array $customer) => AgentEventRecorder::record(['id' => $id, 'agent' => 'whatsapp', 'type' => 'message_in', 'customer' => $customer]);
$event('member-user', ['user' => 7]);
$event('member-email', ['email' => 'Member@Example.test']);
$event('member-phone', ['phone' => '+44 20 7946 0001']);
$event('walkin-email', ['email' => 'walkin@example.test']);
// WhatsApp events carry the provider number (international), not the local format on the order.
$event('walkin-whatsapp', ['phone' => '15550103333']);
$event('walkin-whatsapp-2', ['phone' => '15550103333']);
$event('stranger', ['phone' => '15559990000']);
check(count($store->rows) === 7, 'fixture events stored');

// ---- Without marketing-data: account phone only (the old behaviour) --------------------------------------------
$refs = AgentsPrivacy::refsFor('member@example.test');
check(count($refs) === 3 && in_array(AgentEventRecorder::customerRef(['phone' => '+442079460001']), $refs, true), 'Without marketing-data a member is found by email, user id and account phone');
check(AgentsPrivacy::refsFor('walkin@example.test') === [AgentEventRecorder::customerRef(['email' => 'walkin@example.test'])], 'Without marketing-data a guest is found by email only');

// ---- With marketing-data: guest order phone + phone-matched WhatsApp numbers ------------------------------------
eval(<<<'PHP'
namespace Agency\Modules\MarketingData;
final class CustomerMarketingPrivacyRequests
{
    public static array $calls = [];
    public static function customerPhoneDigitsForEmail(string $email): array
    {
        self::$calls[] = $email;
        $orders = $GLOBALS['orders'][strtolower($email)] ?? [];
        $id = $GLOBALS['users'][strtolower($email)] ?? 0;
        $phones = $id ? [(string) ($GLOBALS['usermeta'][$id]['billing_phone'] ?? '')] : $orders;
        return array_values(array_filter(array_map(fn ($p) => preg_replace('/\D+/', '', $p), $phones)));
    }
    public function phoneMatchedWhatsAppNumbers(string $email): array
    {
        return strtolower($email) === 'walkin@example.test' ? ['15550103333'] : [];
    }
}
PHP);
AgentsPrivacy::useMarketingPrivacy(new \Agency\Modules\MarketingData\CustomerMarketingPrivacyRequests());

$export = AgentsPrivacy::export('walkin@example.test');
$ids = array_column($export['data'], 'item_id');
sort($ids);
$expected = array_map(static fn ($id) => 'agent-event-' . md5($id), ['walkin-email', 'walkin-whatsapp', 'walkin-whatsapp-2']);
sort($expected);
check($ids === $expected && $export['done'] === true, 'Guest export includes email events and WhatsApp events matched through the order phone');
check($export['data'][0]['group_id'] === 'agency-agents-events' && $export['data'][0]['data'][0]['value'] === 'whatsapp', 'Exported rows carry the channel');
$erase = AgentsPrivacy::erase('walkin@example.test');
check($erase['items_removed'] === 3 && $erase['done'] === true, 'Guest erasure removes the email and phone-matched WhatsApp events');
check(AgentsPrivacy::export('walkin@example.test')['data'] === [], 'Nothing left to export for the guest');
check(isset($store->rows[AgentEventRecorder::tenant() . '|stranger']), 'Another customer\'s WhatsApp events are kept');

$memberErase = AgentsPrivacy::erase('member@example.test');
check($memberErase['items_removed'] === 3, 'Member erasure removes user, email and account-phone events');
check(count($store->rows) === 1, 'Only the stranger event remains');

AgentsPrivacy::useMarketingPrivacy(new class {
    public function phoneMatchedWhatsAppNumbers(string $email): array { throw new RuntimeException('store down'); }
});
$event('walkin-email-2', ['email' => 'walkin@example.test']);
check(AgentsPrivacy::erase('walkin@example.test')['items_removed'] === 1, 'A WhatsApp store failure still erases what the email and order phone match');

$passed = $GLOBALS['__agents_passed'];
$failed = $GLOBALS['__agents_failed'];
echo $failed ? "$passed passed, $failed failed\n" : "$passed passed\n";
exit($failed ? 1 : 0);
