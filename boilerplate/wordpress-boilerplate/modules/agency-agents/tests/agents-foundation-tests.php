<?php

declare(strict_types=1);
// Agency Agents foundation: settings encryption, telemetry, rollup, attribution, Pinterest pull, package library.
// No WordPress, database or network. Run: php modules/agency-agents/tests/agents-foundation-tests.php

$root = dirname(__DIR__, 3);
$src = dirname(__DIR__) . '/src';

// Child mode: decrypt saved settings in a fresh process with a different AUTH_KEY (salts rotated).
if (($argv[1] ?? '') === 'child-decrypt') {
    define('AUTH_KEY', 'rotated-auth-key-two');
    require __DIR__ . '/agents-test-stubs.php';
    $GLOBALS['options'] = unserialize((string) file_get_contents($argv[2]));
    require $src . '/agent-settings-store.php';
    echo (string) \Agency\Agents\AgentSettingsStore::value('marketing-data', 'resend_api_key', 'missing'), '|', \Agency\Agents\AgentSettingsStore::secretStatus('marketing-data', 'resend_api_key')['state'];
    exit(0);
}

$tmp = sys_get_temp_dir() . '/agency-agents-tests-' . getmypid();
mkdir($tmp . '/public', 0777, true);
define('ABSPATH', $tmp . '/public/');
define('AUTH_KEY', 'original-auth-key-one');
require __DIR__ . '/agents-test-stubs.php';
putenv('AGENCY_AGENTS_ENCRYPTION_KEY');

require $src . '/agent-settings-store.php';
require $src . '/agent-event-recorder.php';
require $src . '/agent-metric-rollup.php';
require $src . '/agent-order-attribution.php';
require $src . '/pinterest-agent-event-puller.php';
require $src . '/agent-package-library.php';
require $src . '/agency-agents-functions.php';

use Agency\Agents\{AgentEventRecorder, AgentEventStore, AgentMetricRollup, AgentOrderAttribution, AgentPackageLibrary, AgentPackageValidationError, AgentSecretBox, AgentSecretUnavailable, AgentSettingsStore, InMemoryAgentEventStore, PinterestAgentEventPuller};

register_shutdown_function(static fn () => rm_tree($tmp));

// ============================================================ 1. Settings and secrets
$resend = 're_LiveKey_abcdef123456WXYZ';
check(AgentSettingsStore::secretStatus('marketing-data', 'resend_api_key')['state'] === 'unset', 'secret starts unset');
check(AgentSettingsStore::save(['marketing-data.resend_api_key' => $resend, 'email-automation.from_name' => 'Example Shop']) === [], 'valid save succeeds');
$serializedOptions = serialize($GLOBALS['options']);
check(!str_contains($serializedOptions, $resend) && !str_contains($serializedOptions, 'abcdef123456'), 'plaintext secret never in options');
$stored = $GLOBALS['options'][AgentSettingsStore::OPTION]['secrets']['marketing-data']['resend_api_key'];
check(str_starts_with($stored['c'], 'v1s.') || str_starts_with($stored['c'], 'v1o.'), 'ciphertext carries a format prefix');
check(extension_loaded('sodium') ? str_starts_with($stored['c'], 'v1s.') : true, 'sodium path used when available');
check($stored['hint'] === 'WXYZ', 'hint is last 4');
AgentSettingsStore::flush();
check(AgentSettingsStore::value('marketing-data', 'resend_api_key') === $resend, 'round-trip decrypt after cache flush');
check(agency_agents_setting('marketing-data', 'resend_api_key') === $resend, 'global helper resolves secret');
$status = AgentSettingsStore::secretStatus('marketing-data', 'resend_api_key');
check($status['state'] === 'set' && $status['hint'] === 'WXYZ' && $status['updated_at'] > 0, 'secretStatus set + hint');

// Stored key: generated once, stable, independent of AUTH_KEY.
$storedKey = $GLOBALS['options'][AgentSecretBox::OPTION] ?? null;
check(is_string($storedKey) && strlen((string) base64_decode($storedKey, true)) === 32, 'random 32-byte key stored in option');
check(AgentSecretBox::source() === 'stored-option', 'key source is stored option');
AgentSecretBox::keys();
AgentSettingsStore::save(['marketing-data.webhook_secret' => 'whsec_' . str_repeat('A', 24)]);
check(($GLOBALS['options'][AgentSecretBox::OPTION] ?? null) === $storedKey, 'stored key generated once and reused');
$state = $tmp . '/options.ser';
file_put_contents($state, serialize($GLOBALS['options']));
$child = (string) shell_exec(escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg(__FILE__) . ' child-decrypt ' . escapeshellarg($state) . ' 2>&1');
check($child === $resend . '|set', 'secret decrypts in another process with a different AUTH_KEY: ' . $child);

// Unreadable after the key disappears.
AgentSecretBox::$keysOverride = ['deadbeef' => random_bytes(32)];
check(AgentSettingsStore::secretStatus('marketing-data', 'resend_api_key')['state'] === 'unreadable', 'unreadable when key changed');
check(AgentSettingsStore::secretStatus('marketing-data', 'resend_api_key')['hint'] === 'WXYZ', 'unreadable keeps hint');
check(AgentSettingsStore::value('marketing-data', 'resend_api_key', 'fallback') === 'fallback', 'unreadable secret falls through to default');
AgentSecretBox::$keysOverride = null;
check(AgentSettingsStore::secretStatus('marketing-data', 'resend_api_key')['state'] === 'set', 'readable again with original key');

// Tampering and the OpenSSL format (sodium is preferred when loaded, so the v1o branch is driven directly).
$tampered = substr($stored['c'], 0, -2) . (substr($stored['c'], -2) === 'AA' ? 'BB' : 'AA');
expect_throws(fn () => AgentSecretBox::decrypt($tampered, 'marketing-data.resend_api_key'), AgentSecretUnavailable::class, 'tampered ciphertext rejected');
expect_throws(fn () => AgentSecretBox::decrypt($stored['c'], 'marketing-data.webhook_secret'), AgentSecretUnavailable::class, 'context is bound as associated data');
if (function_exists('openssl_encrypt')) {
    $keys = AgentSecretBox::keys();
    $kid = array_key_first($keys);
    $b64 = static fn ($raw) => rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
    $iv = random_bytes(12);
    $tag = '';
    $cipher = openssl_encrypt('openssl-secret', 'aes-256-gcm', $keys[$kid], OPENSSL_RAW_DATA, $iv, $tag, 'agency-agents:x.y');
    $v1o = 'v1o.' . $kid . '.' . $b64($iv) . '.' . $b64($tag) . '.' . $b64($cipher);
    check(AgentSecretBox::decrypt($v1o, 'x.y') === 'openssl-secret', 'OpenSSL v1o format decrypts');
    expect_throws(fn () => AgentSecretBox::decrypt($v1o, 'x.z'), AgentSecretUnavailable::class, 'OpenSSL v1o rejects wrong context');
}
expect_throws(fn () => AgentSecretBox::decrypt('v9x.' . AgentSecretBox::kid((string) base64_decode($storedKey)) . '.a.b', 'x.y'), AgentSecretUnavailable::class, 'unknown format rejected');

// Validation errors: nothing written.
$before = serialize($GLOBALS['options']);
$errors = AgentSettingsStore::save(['email-automation.from_name' => 'Changed', 'email-automation.from_address' => 'not-an-email', 'marketing-data.resend_api_key' => 're_Other_key_ABCDEFGH9999', 'email-automation.global_cap_count' => '99', 'nope.field' => 'x']);
check(isset($errors['email-automation.from_address'], $errors['email-automation.global_cap_count'], $errors['nope.field']) && !isset($errors['email-automation.from_name']), 'errors keyed by field');
check(serialize($GLOBALS['options']) === $before, 'invalid save leaves options unchanged');
AgentSettingsStore::flush();
check(AgentSettingsStore::value('email-automation', 'from_name') === 'Example Shop' && AgentSettingsStore::value('marketing-data', 'resend_api_key') === $resend, 'no partial write');
check(isset(AgentSettingsStore::save(['marketing-data.resend_api_key' => 'sk_wrong_prefix_123'])['marketing-data.resend_api_key']), 'secret pattern enforced');
check(isset(AgentSettingsStore::save(['marketing-data.resend_api_key' => 're_has space_12345'])['marketing-data.resend_api_key']), 'secret with spaces rejected');
check(AgentSettingsStore::save(['marketing-data.resend_api_key' => '']) === [] && AgentSettingsStore::value('marketing-data', 'resend_api_key') === $resend, 'empty secret keeps saved value');

// Pinterest duplicate tokens.
$token = str_repeat('t', 40);
check(isset(AgentSettingsStore::save(['pinterest-agent.viewer_token' => $token, 'pinterest-agent.operator_token' => $token])['pinterest-agent.operator_token']), 'duplicate Pinterest tokens rejected');
check(AgentSettingsStore::save(['pinterest-agent.viewer_token' => $token]) === [], 'viewer token saved');
check(isset(AgentSettingsStore::save(['pinterest-agent.feed_token' => $token])['pinterest-agent.operator_token']), 'duplicate against a stored token rejected');
check(isset(AgentSettingsStore::save(['pinterest-agent.operator_token' => 'short'])['pinterest-agent.operator_token']), 'token min length enforced');

// Clear.
check(AgentSettingsStore::save([], ['marketing-data.resend_api_key']) === [], 'clear succeeds');
AgentSettingsStore::flush();
check(AgentSettingsStore::secretStatus('marketing-data', 'resend_api_key')['state'] === 'unset' && !AgentSettingsStore::hasStored('marketing-data', 'resend_api_key'), 'clear removes secret');
check(!str_contains(serialize($GLOBALS['options']), 'WXYZ'), 'cleared hint gone');

// agency-default: agency_setting stub, then constant.
$GLOBALS['agency_settings']['pinterest-agent']['feed_token'] = 'agency-feed-token-value-0000000000-LAST';
$feed = AgentSettingsStore::secretStatus('pinterest-agent', 'feed_token');
check($feed['state'] === 'agency-default' && $feed['hint'] === 'LAST', 'agency-default from agency_setting');
define('AGENCY_MARKETING_DATA_RESEND_API_KEY', 're_constant_key_CNST');
$constStatus = AgentSettingsStore::secretStatus('marketing-data', 'resend_api_key');
check($constStatus['state'] === 'agency-default' && $constStatus['hint'] === 'CNST', 'agency-default from constant');

// Precedence DB -> constant -> agency_setting.
$GLOBALS['agency_settings']['email-automation']['reply_to'] = 'agency@example.test';
check(AgentSettingsStore::value('email-automation', 'reply_to') === 'agency@example.test', 'agency_setting is the last fallback');
define('AGENCY_EMAIL_AUTOMATION_REPLY_TO', 'constant@example.test');
check(AgentSettingsStore::value('email-automation', 'reply_to') === 'constant@example.test', 'constant beats agency_setting');
AgentSettingsStore::save(['email-automation.reply_to' => 'db@example.test']);
check(AgentSettingsStore::value('email-automation', 'reply_to') === 'db@example.test', 'database beats constant');
AgentSettingsStore::save([], ['email-automation.reply_to']);
check(AgentSettingsStore::value('email-automation', 'reply_to') === 'constant@example.test', 'clearing returns to the constant');
check(AgentSettingsStore::value('email-automation', 'postal_address', 'dflt') === 'dflt', 'default when nothing set');
check(AgentSettingsStore::save(['email-automation.enabled' => '1', 'email-automation.global_cap_count' => '3', 'email-automation.quiet_hours_start' => '21:00']) === [] && AgentSettingsStore::value('email-automation', 'enabled') === true && AgentSettingsStore::value('email-automation', 'global_cap_count') === 3, 'bool/int normalized');
check(isset(AgentSettingsStore::save(['pinterest-agent.service_url' => 'http://evil.example'])['pinterest-agent.service_url']) && AgentSettingsStore::save(['pinterest-agent.service_url' => 'http://127.0.0.1:8080']) === [], 'url https unless loopback allowed');

// Constant/env key takes precedence; stored-key ciphertexts still decrypt and need re-encryption.
AgentSettingsStore::save(['marketing-data.webhook_secret' => 'whsec_' . str_repeat('B', 24)]);
$oldCipher = $GLOBALS['options'][AgentSettingsStore::OPTION]['secrets']['marketing-data']['webhook_secret']['c'];
check(!AgentSecretBox::needsReencryption($oldCipher), 'stored-key ciphertext is current before a constant');
$constKey = random_bytes(32);
putenv('AGENCY_AGENTS_ENCRYPTION_KEY=' . base64_encode($constKey));
check(AgentSecretBox::source() === 'constant', 'configured key source reported');
check(array_key_first(AgentSecretBox::keys()) === AgentSecretBox::kid($constKey), 'configured key is primary');
check(AgentSettingsStore::value('marketing-data', 'webhook_secret') === 'whsec_' . str_repeat('B', 24), 'old stored-key ciphertext still decrypts');
check(AgentSecretBox::needsReencryption($oldCipher), 'old ciphertext needs re-encryption');
AgentSettingsStore::save(['marketing-data.webhook_secret' => 'whsec_' . str_repeat('C', 24)]);
$newCipher = $GLOBALS['options'][AgentSettingsStore::OPTION]['secrets']['marketing-data']['webhook_secret']['c'];
check(explode('.', $newCipher)[1] === AgentSecretBox::kid($constKey) && !AgentSecretBox::needsReencryption($newCipher), 'new save uses the configured key');
$GLOBALS['options'][AgentSecretBox::OPTION] = base64_encode(random_bytes(32));
AgentSettingsStore::flush();
check(AgentSettingsStore::secretStatus('marketing-data', 'webhook_secret')['state'] === 'set', 'configured-key secret survives a stored-key change');
putenv('AGENCY_AGENTS_ENCRYPTION_KEY');
check(AgentSettingsStore::secretStatus('marketing-data', 'webhook_secret')['state'] === 'unreadable', 'removing the configured key makes its secrets unreadable');

// ============================================================ 2. Telemetry
$tenant = AgentEventRecorder::tenant();
check($tenant === 'shop.example.test', 'tenant = home host');
check(AgentEventRecorder::normalize(['agent' => 'sms', 'type' => 'sent']) === null, 'unknown agent rejected');
check(AgentEventRecorder::normalize(['agent' => 'email', 'type' => 'teleported']) === null, 'unknown type rejected');
$row = AgentEventRecorder::normalize(['id' => 'e1', 'agent' => 'email', 'type' => 'sent', 'customer' => 'Buyer@Example.COM', 'currency' => 'usd', 'revenue' => '12.345678', 'occurred_at' => '2026-11-27T10:00:00+05:30', 'attrs' => ['email' => 'buyer@example.com', 'to' => 'buyer@example.com', 'phone' => '+15551234567', 'wa_id' => '15551234567', 'name' => 'Buyer', 'body' => 'hi', 'subject_id' => 's1']]);
check($row !== null && preg_match('/^[a-f0-9]{64}$/', (string) $row['customer_ref']) === 1, 'customer hashed to sha256');
check($row['customer_ref'] === AgentEventRecorder::customerRef(['email' => 'buyer@example.com']), 'email normalized before hashing');
check(!str_contains(strtolower(json_encode($row)), 'buyer@example') && !str_contains(json_encode($row), '5551234567'), 'raw email/phone never in row');
check($row['attrs'] === ['subject_id' => 's1'], 'PII attrs keys dropped');
check($row['currency'] === 'USD' && $row['revenue'] === 12.3457, 'currency uppercased, revenue rounded');
check($row['occurred_at'] === '2026-11-27T04:30:00Z', 'occurred_at normalized to UTC Z');
check(AgentEventRecorder::normalize(['agent' => 'email', 'type' => 'sent', 'currency' => 'US'])['currency'] === null, 'bad currency dropped');
$rawRef = AgentEventRecorder::normalize(['agent' => 'email', 'type' => 'sent', 'customer_ref' => 'buyer@example.com']);
check($rawRef['customer_ref'] === $row['customer_ref'], 'raw email in customer_ref is hashed');
$big = AgentEventRecorder::normalize(['agent' => 'email', 'type' => 'sent', 'attrs' => ['blob' => str_repeat('x', 5000)]]);
check($big['attrs'] === ['truncated' => true], 'attrs over 4KB truncated');
check(preg_match('/^[0-9a-f-]{36}$/', AgentEventRecorder::normalize(['agent' => 'email', 'type' => 'sent'])['id']) === 1, 'missing id gets uuid');
check(AgentEventRecorder::customerRef(42) === AgentEventRecorder::customerRef(['user' => 42]) && AgentEventRecorder::customerRef(['user' => '42']) === AgentEventRecorder::customerRef(42), 'user ref same for int and array (all channels)');
check(AgentEventRecorder::customerRef(42) !== AgentEventRecorder::customerRef('buyer@example.com'), 'user ref differs from email ref');
check(AgentEventRecorder::customerRef('+1 (555) 123-4567') === AgentEventRecorder::customerRef(['phone' => '15551234567']), 'phone normalized');
check(AgentEventRecorder::customerRef(0) === null && AgentEventRecorder::customerRef('') === null && AgentEventRecorder::customerRef('123') === null, 'unusable identifiers give null');
check(AgentEventRecorder::customerRef(42, 'a.test') !== AgentEventRecorder::customerRef(42, 'b.test'), 'ref is tenant-scoped');

$throwing = new class implements AgentEventStore {
    public function insert(array $row): bool { throw new RuntimeException('db down'); }
    public function upsert(array $row): void { throw new RuntimeException('db down'); }
    public function find(string $tenant, string $id): ?array { throw new RuntimeException('db down'); }
    public function query(array $filter, int $limit = 1000, int $offset = 0, bool $newestFirst = false): array { throw new RuntimeException('db down'); }
    public function countByAgentAndType(string $tenant, string $from, string $to): array { throw new RuntimeException('db down'); }
    public function deleteByCustomerRefs(string $tenant, array $refs): int { throw new RuntimeException('db down'); }
    public function deleteOlderThan(string $tenant, string $before, array $keepTypes = []): int { throw new RuntimeException('db down'); }
    public function upsertDailyMetric(string $tenant, string $agent, string $metric, string $day, float $value): void { throw new RuntimeException('db down'); }
    public function dailyMetrics(string $tenant, string $fromDay, string $toDay, ?string $agent = null): array { throw new RuntimeException('db down'); }
};
AgentEventRecorder::useStore($throwing);
$failuresBefore = count(AgentEventRecorder::$failures);
$threw = false;
try {
    $result = AgentEventRecorder::record(['agent' => 'email', 'type' => 'sent']);
    $resultUpsert = AgentEventRecorder::record(['agent' => 'email', 'type' => 'sent'], true);
} catch (Throwable) {
    $threw = true;
}
check(!$threw && $result === false && $resultUpsert === false, 'record() returns false and never throws when the store throws');
check(count(AgentEventRecorder::$failures) > $failuresBefore && end(AgentEventRecorder::$failures)['reason'] === 'storage', 'storage failure recorded for diagnostics');
check(agency_record_agent_event(['agent' => 'email', 'type' => 'sent']) === false, 'global helper never throws');

$store = new InMemoryAgentEventStore();
AgentEventRecorder::useStore($store);
check(AgentEventRecorder::record(['id' => 'dup', 'agent' => 'email', 'type' => 'sent']) === true, 'first insert stored');
check(AgentEventRecorder::record(['id' => 'dup', 'agent' => 'email', 'type' => 'sent']) === false, 'duplicate (tenant,id) ignored');
check(AgentEventRecorder::record(['id' => 'dup', 'tenant' => 'other.test', 'agent' => 'email', 'type' => 'sent']) === true, 'same id in another tenant stored');
check(count($store->rows) === 2, 'two rows after dedupe');
check(AgentEventRecorder::record(['agent' => 'nope', 'type' => 'sent']) === false && end(AgentEventRecorder::$failures)['reason'] === 'invalid', 'invalid event returns false');

// ============================================================ 3. Rollup (Asia/Kolkata)
$store = new InMemoryAgentEventStore();
$add = static function (string $id, string $agent, string $type, string $at, array $extra = []) use ($store, $tenant): void {
    $store->insert(AgentEventRecorder::normalize(['id' => $id, 'tenant' => $tenant, 'agent' => $agent, 'type' => $type, 'occurred_at' => $at] + $extra));
};
$rollup = new AgentMetricRollup($store, $tenant, new DateTimeZone('Asia/Kolkata'));
check($rollup->utcBounds('2026-11-27') === ['2026-11-26 18:30:00', '2026-11-27 18:30:00'], 'Kolkata day bounds in UTC');
$add('s-before', 'email', 'sent', '2026-11-26T18:29:59Z');
$add('s-start', 'email', 'sent', '2026-11-26T18:30:00Z');
$add('s-end', 'email', 'sent', '2026-11-27T18:29:59Z');
$add('s-after', 'email', 'sent', '2026-11-27T18:30:00Z');
$add('email:opened:m1', 'email', 'opened', '2026-11-27T05:00:00Z');
$add('email:opened:m2', 'email', 'opened', '2026-11-27T06:00:00Z');
$add('email:opened:m1', 'email', 'opened', '2026-11-27T07:00:00Z'); // re-open of m1: deduped by id
$add('email:clicked:m1', 'email', 'clicked', '2026-11-27T07:00:00Z');
$add('c1', 'whatsapp', 'conversation_started', '2026-11-27T08:00:00Z');
$add('r1', 'whatsapp', 'resolved', '2026-11-27T08:05:00Z', ['attrs' => ['by' => 'bot']]);
$add('r2', 'whatsapp', 'resolved', '2026-11-27T08:06:00Z', ['attrs' => ['by' => 'human']]);
$add('h1', 'whatsapp', 'handoff', '2026-11-27T08:06:00Z');
$add('mi1', 'whatsapp', 'message_in', '2026-11-27T08:01:00Z');
$add('pinterest:imp:a', 'pinterest', 'pin_impression', '2026-11-27T00:00:00Z', ['attrs' => ['value' => 120]]);
$add('pinterest:imp:b', 'pinterest', 'pin_impression', '2026-11-27T00:00:00Z', ['attrs' => ['value' => 30.5]]);
$add('pinterest:save:a', 'pinterest', 'pin_save', '2026-11-27T00:00:00Z', ['attrs' => ['value' => 4]]);
$add('pinterest:pub:a', 'pinterest', 'pin_published', '2026-11-27T01:00:00Z');
$add('order_attributed:1', 'email', 'order_attributed', '2026-11-27T09:00:00Z', ['order_id' => '1', 'revenue' => 99.5, 'currency' => 'INR']);
$add('order_attributed:2', 'whatsapp', 'order_attributed', '2026-11-27T09:00:00Z', ['order_id' => '2', 'revenue' => 10, 'currency' => 'INR']);
$add('hb1', 'email', 'worker_heartbeat', '2026-11-27T09:00:00Z');
$add('err1', 'pinterest', 'error', '2026-11-27T09:00:00Z');
$day = $rollup->computeDay('2026-11-27');
check($day['email']['sent'] === 2.0, 'sent counts only within the local day (boundaries)');
check($day['email']['opened_unique'] === 2.0 && $day['email']['clicked_unique'] === 1.0, 'unique opens and clicks');
check($day['whatsapp']['contained'] === 1.0 && $day['whatsapp']['conversations'] === 1.0 && $day['whatsapp']['handoffs'] === 1.0 && $day['whatsapp']['messages_in'] === 1.0, 'contained counts bot-resolved only');
check($day['pinterest']['impressions'] === 150.5 && $day['pinterest']['saves'] === 4.0 && $day['pinterest']['pins_published'] === 1.0, 'Pinterest values summed');
check($day['email']['revenue'] === 99.5 && $day['whatsapp']['revenue'] === 10.0 && $day['pinterest']['revenue'] === 0.0, 'revenue per agent from order_attributed');
check($day['ops']['heartbeats'] === 1.0 && $day['ops']['errors'] === 1.0, 'ops metrics');
check($rollup->computeDay('2026-11-26')['email']['sent'] === 1.0 && $rollup->computeDay('2026-11-28')['email']['sent'] === 1.0, 'neighbouring days get the boundary events');
$now = strtotime('2026-11-27T12:00:00Z'); // 17:30 IST on the 27th
$expectedRows = array_sum(array_map('count', AgentMetricRollup::METRICS));
check($rollup->rollUp(1, $now) === $expectedRows, 'rollUp writes one row per metric');
check($store->metrics["$tenant|email|sent|2026-11-27"]['value'] === 2.0 && $store->metrics["$tenant|pinterest|impressions|2026-11-27"]['value'] === 150.5, 'metric rows stored');
$series = $rollup->series(3, $now);
check($series['days'] === ['2026-11-25', '2026-11-26', '2026-11-27'], 'series labels are local days');
check($series['series']['email']['sent'] === [0.0, 0.0, 2.0] && $series['series']['ops']['agent_runs'] === [0.0, 0.0, 0.0], 'series zero-filled');
check($rollup->localDay(strtotime('2026-11-27T18:45:00Z')) === '2026-11-28', 'localDay uses site timezone');

// ============================================================ 4. Attribution
$store = new InMemoryAgentEventStore();
$attr = new AgentOrderAttribution($store, $tenant);
$orderAt = strtotime('2026-11-27T12:00:00Z');
$amid = hash('sha256', 'message-1');
$store->insert(AgentEventRecorder::normalize(['id' => 'email:sent:' . $amid, 'tenant' => $tenant, 'agent' => 'email', 'type' => 'sent', 'workflow_id' => 'wf_welcome', 'step_id' => 'send_1', 'package_rev' => 'rev1', 'customer' => 7, 'occurred_at' => $orderAt - 2 * 86400]));
$credited = $attr->attribute(['order_id' => '1001', 'total' => 59.9, 'currency' => 'eur', 'created_at' => $orderAt, 'user_id' => 7, 'landing' => 'https://shop.example.test/p/x?utm_source=agency&amid=' . $amid]);
check($credited !== null && $credited['agent'] === 'email' && $credited['attrs']['method'] === 'amid' && $credited['attrs']['message_id'] === $amid, 'amid credits the email');
check($credited['workflow_id'] === 'wf_welcome' && $credited['step_id'] === 'send_1' && $credited['package_rev'] === 'rev1', 'workflow/step from email:sent');
check($credited['id'] === 'order_attributed:1001' && $credited['revenue'] === 59.9 && $credited['currency'] === 'EUR' && $credited['customer_ref'] === AgentEventRecorder::customerRef(7, $tenant), 'order_attributed row');
check($attr->attribute(['order_id' => '1001', 'total' => 59.9, 'created_at' => $orderAt, 'landing' => 'https://shop.example.test/?amid=' . $amid]) === null, 'idempotent per order');
$oldAmid = hash('sha256', 'message-old');
$store->insert(AgentEventRecorder::normalize(['id' => 'email:sent:' . $oldAmid, 'tenant' => $tenant, 'agent' => 'email', 'type' => 'sent', 'workflow_id' => 'wf_old', 'occurred_at' => $orderAt - 8 * 86400]));
check($attr->attribute(['order_id' => '1002', 'total' => 10, 'created_at' => $orderAt, 'landing' => 'https://shop.example.test/?amid=' . $oldAmid]) === null, 'amid outside 7 days not credited');
check($attr->attribute(['order_id' => '1003', 'total' => 10, 'created_at' => $orderAt, 'landing' => 'https://shop.example.test/?amid=not-a-hash']) === null, 'malformed amid ignored');
$utm = $attr->attribute(['order_id' => '1004', 'total' => 20, 'created_at' => $orderAt, 'utm_source' => 'agency', 'utm_medium' => 'email', 'utm_campaign' => 'wf_cart', 'utm_content' => 'step_2']);
check($utm['agent'] === 'email' && $utm['attrs']['method'] === 'utm' && $utm['workflow_id'] === 'wf_cart' && $utm['step_id'] === 'step_2', 'utm agency/email credits email');
$pin = $attr->attribute(['order_id' => '1005', 'total' => 30, 'created_at' => $orderAt, 'landing' => 'https://shop.example.test/?utm_source=Pinterest&utm_medium=social']);
check($pin['agent'] === 'pinterest' && $pin['attrs']['method'] === 'utm', 'utm pinterest credits pinterest');
$phone = '+91 98765 43210';
$store->insert(AgentEventRecorder::normalize(['id' => 'clk1', 'tenant' => $tenant, 'agent' => 'email', 'type' => 'clicked', 'workflow_id' => 'wf_cart', 'customer' => 9, 'occurred_at' => $orderAt - 3 * 86400]));
$store->insert(AgentEventRecorder::normalize(['id' => 'wa1', 'tenant' => $tenant, 'agent' => 'whatsapp', 'type' => 'message_in', 'customer' => ['phone' => $phone], 'occurred_at' => $orderAt - 86400]));
$store->insert(AgentEventRecorder::normalize(['id' => 'wa-future', 'tenant' => $tenant, 'agent' => 'whatsapp', 'type' => 'message_in', 'customer' => ['phone' => $phone], 'occurred_at' => $orderAt + 3600]));
$last = $attr->attribute(['order_id' => '1006', 'total' => 45, 'created_at' => $orderAt, 'user_id' => 9, 'phone' => $phone]);
check($last['agent'] === 'whatsapp' && $last['attrs']['method'] === 'last_touch' && $last['attrs']['touch'] === 'message_in', 'last touch picks the most recent channel (WhatsApp)');
$store->insert(AgentEventRecorder::normalize(['id' => 'clk2', 'tenant' => $tenant, 'agent' => 'email', 'type' => 'clicked', 'workflow_id' => 'wf_cart2', 'customer' => 9, 'occurred_at' => $orderAt - 3600]));
$last2 = $attr->attribute(['order_id' => '1007', 'total' => 45, 'created_at' => $orderAt, 'user_id' => 9, 'phone' => $phone]);
check($last2['agent'] === 'email' && $last2['workflow_id'] === 'wf_cart2', 'later email click wins last touch');
check($attr->attribute(['order_id' => '1008', 'total' => 5, 'created_at' => $orderAt, 'user_id' => 12345]) === null, 'no touch, no credit');
check($attr->attribute(['order_id' => '', 'total' => 5]) === null, 'empty order id ignored');
$ref9 = AgentEventRecorder::customerRef(9, $tenant);
$store->deleteByCustomerRefs($tenant, [$ref9]);
check($store->find($tenant, 'clk1') === null && $store->find($tenant, 'clk2') === null, 'erasure deletes touch events');
$kept = $store->find($tenant, 'order_attributed:1007');
check($kept !== null && $kept['customer_ref'] === null && $kept['revenue'] === 45.0, 'erasure keeps order_attributed with customer_ref null');

// ============================================================ 5. Pinterest puller
$store = new InMemoryAgentEventStore();
AgentEventRecorder::useStore($store);
$mapped = (new PinterestAgentEventPuller(static fn () => null, $store, $tenant))->map(['event_type' => 'pin_save', 'event_key' => 'save:p1:2026-11-27', 'value' => '3', 'seq' => 4, 'pin_id' => 'pin-1', 'occurred_at' => '2026-11-27T10:00:00Z']);
check($mapped['id'] === 'pinterest:save:p1:2026-11-27' && $mapped['type'] === 'pin_save' && $mapped['attrs']['value'] === 3.0 && $mapped['step_id'] === 'pin-1', 'map aggregate');
$err = (new PinterestAgentEventPuller(static fn () => null, $store, $tenant))->map(['event_type' => 'pin_rate_limited', 'event_key' => 'rl:1', 'seq' => 5]);
check($err['type'] === 'error' && $err['attrs']['code'] === 'pin_rate_limited' && !isset($err['attrs']['value']), 'pin_rate_limited maps to error code');
check((new PinterestAgentEventPuller(static fn () => null, $store, $tenant))->map(['event_type' => 'board_synced', 'event_key' => 'b']) === null, 'unknown type skipped');
check((new PinterestAgentEventPuller(static fn () => null, $store, $tenant))->map(['event_type' => 'pin_published']) === null, 'missing event_key skipped');

$fake = new class {
    public array $calls = [];
    public ?Throwable $fail = null;
    public function events(int $after, int $limit): array
    {
        $this->calls[] = $after;
        if ($this->fail) {
            throw $this->fail;
        }
        if ($after === 0) {
            $events = [];
            for ($seq = 1; $seq <= 500; $seq++) {
                $events[] = match (true) {
                    $seq === 1 => ['seq' => 1, 'event_type' => 'pin_impression', 'event_key' => 'imp:p1:2026-11-27', 'value' => 10, 'occurred_at' => '2026-11-27T00:00:00Z'],
                    $seq === 2 => ['seq' => 2, 'event_type' => 'pin_published', 'event_key' => 'pub:p1', 'pin_id' => 'p1', 'occurred_at' => '2026-11-27T01:00:00Z'],
                    default => ['seq' => $seq, 'event_type' => 'board_synced', 'event_key' => 'b' . $seq],
                };
            }
            return ['events' => $events, 'next_after' => 500];
        }
        if ($after === 500) {
            return ['events' => [
                ['seq' => 501, 'event_type' => 'pin_impression', 'event_key' => 'imp:p1:2026-11-27', 'value' => 25, 'occurred_at' => '2026-11-27T00:00:00Z'],
                ['seq' => 502, 'event_type' => 'pin_rate_limited', 'event_key' => 'rl:502', 'occurred_at' => '2026-11-27T02:00:00Z'],
                ['seq' => 503, 'event_type' => 'something_new', 'event_key' => 'x503'],
            ]];
        }
        return ['events' => [], 'next_after' => $after];
    }
};
$puller = new PinterestAgentEventPuller(static fn () => $fake, $store, $tenant);
$result = $puller->pull();
check($fake->calls === [0, 500], 'two pages pulled with the cursor');
check($result['pulled'] === 4 && $result['cursor'] === 503 && $result['error'] === null, 'pull result: 4 mapped, cursor past skipped types');
check(get_option(PinterestAgentEventPuller::CURSOR_OPTION) === 503, 'cursor stored');
check($store->find($tenant, 'pinterest:imp:p1:2026-11-27')['attrs']['value'] === 25.0, 'changed aggregate replaces value');
check($store->find($tenant, 'pinterest:rl:502')['attrs']['code'] === 'pin_rate_limited', 'rate limit stored as error code');
check($store->find($tenant, 'pinterest:x503') === null && count($store->rows) === 3, 'unknown types not stored');
check(get_option(PinterestAgentEventPuller::STATUS_OPTION)['error'] === null && get_option(PinterestAgentEventPuller::STATUS_OPTION)['pulled'] === 4, 'status ok');
$puller->pull();
check(end($fake->calls) === 503, 'next pull resumes after the stored cursor');
$fake->fail = new RuntimeException('HTTP 503');
$pullFailure = $puller->pull();
check($pullFailure['error'] === 'pull_failed' && get_option(PinterestAgentEventPuller::STATUS_OPTION)['error'] === 'pull_failed' && get_option(PinterestAgentEventPuller::CURSOR_OPTION) === 503, 'failure records status error, keeps cursor');
check(count(array_filter($store->rows, static fn ($r) => $r['type'] === 'error' && ($r['attrs']['code'] ?? '') === 'events_pull_failed')) === 1, 'failure recorded as telemetry error');
check((new PinterestAgentEventPuller(static fn () => null, $store, $tenant))->pull()['error'] === 'not_configured', 'no client -> not_configured');

// ============================================================ 6. Package library
// Starter bundles are one-time features (email-automation, whatsapp-automation); premium clients do not carry them.
if (is_dir($root . '/modules/email-automation') && is_dir($root . '/modules/whatsapp-automation') && is_file($root . '/contracts/agency/email/fixtures/northwind-b1-runtime.bundle.json')) {
    $northwind = $root . '/contracts/agency/email/fixtures/northwind-b1-runtime.bundle.json';
    $northstar = $root . '/contracts/agency/whatsapp/fixtures/northstar-demo.bundle.json';
    $packages = $tmp . '/private/agent-packages';
    $plugin = $tmp . '/plugin';
    mkdir($packages . '/email', 0777, true);
    mkdir($packages . '/whatsapp', 0777, true);
    mkdir($plugin . '/contracts/agency/email/fixtures', 0777, true);
    copy($northwind, $packages . '/email/x.bundle.json');
    copy($northstar, $packages . '/whatsapp/y.bundle.json');
    file_put_contents($packages . '/email/broken.bundle.json', '{"schema": ');
    file_put_contents($packages . '/email/notes.txt', 'ignored');
    copy($northwind, $plugin . '/contracts/agency/email/fixtures/heeman.bundle.json'); // stand-in for client data
    copy($northwind, $plugin . '/contracts/agency/email/fixtures/northwind-b1-runtime.bundle.json');
    define('AGENCY_AGENTS_PACKAGES_DIR', $packages);
    define('AGENCY_AGENTS_PLUGIN_DIR', $plugin);
    check(AgentPackageLibrary::starterDirectory() === realpath($packages), 'starter directory from constant');
    $list = AgentPackageLibrary::listPackages();
    $by = [];
    foreach ($list as $p) {
        $by[$p['source'] . ':' . $p['channel'] . ':' . $p['label']] = $p;
    }
    check(isset($by['starter:email:x'], $by['starter:whatsapp:y'], $by['starter:email:broken']), 'starters discovered per channel');
    check($by['starter:email:x']['meta']['workflows'] === 3 && $by['starter:email:x']['error'] === null, 'email starter meta counts workflows');
    check($by['starter:whatsapp:y']['meta']['workflows'] > 0, 'WhatsApp starter meta counts nodes');
    check($by['starter:email:broken']['error'] === 'Not valid JSON.', 'broken starter flagged');
    check(isset($by['sample:email:northwind-b1-runtime']) && str_starts_with($by['sample:email:northwind-b1-runtime']['path'], realpath($plugin)), 'email sample from plugin dir');
    check(isset($by['sample:whatsapp:northstar-demo']), 'WhatsApp sample from vendored contracts');
    check(!array_filter($list, static fn ($p) => str_contains($p['label'], 'heeman')), 'heeman (client data) excluded from samples');
    check(!array_filter($list, static fn ($p) => $p['public']), 'private packages are not publicly served');
    check(AgentPackageLibrary::findPackage($by['starter:email:x']['id'])['path'] === realpath($packages . '/email/x.bundle.json') && AgentPackageLibrary::findPackage('0000000000000000') === null, 'findPackage by id');

    $decodeError = static function (string $raw, string $channel = 'email'): array {
        try {
            AgentPackageLibrary::decode($raw, $channel);
        } catch (AgentPackageValidationError $e) {
            return $e->errors;
        }
        return [];
    };
    $e = $decodeError("{\n  \"a\": 1,\n}");
    check(($e[0]['path'] ?? '') === '$' && str_contains($e[0]['message'], 'JSON syntax error') && str_contains($e[0]['message'], 'line 2') && str_contains($e[0]['message'], 'trailing comma'), 'trailing comma position hint: ' . ($e[0]['message'] ?? ''));
    $e = $decodeError("{\n \"a\": {\"x\": 1}\n \"b\": 2\n}");
    check(str_contains($e[0]['message'] ?? '', 'missing comma'), 'missing comma hint: ' . ($e[0]['message'] ?? ''));
    $e = $decodeError("{\"a\": [1, 2}");
    check(str_contains($e[0]['message'] ?? '', 'line 1, column'), 'mismatched bracket position: ' . ($e[0]['message'] ?? ''));
    $e = $decodeError('{"a": "unterminated');
    check(str_contains($e[0]['message'] ?? '', 'unterminated string'), 'unterminated string hint');
    check(str_contains($decodeError('[1,2]')[0]['message'] ?? '', 'top level must be a JSON object'), 'top-level list rejected');
    check(str_contains($decodeError(str_repeat(' ', 2000001) . '{}', 'whatsapp')[0]['message'] ?? '', 'larger than 2 MB'), 'size limit per channel');
    check(AgentPackageLibrary::decode('{"ok": true}', 'email') === ['ok' => true], 'valid JSON decodes');

    check(AgentPackageLibrary::whatsappBundleErrors([])[0]['message'] === 'The WhatsApp automation module is not loaded on this site.', 'WhatsApp errors without module');
    require $root . '/modules/whatsapp-automation/src/whatsapp-chatbot-workflow-engine.php';
    $wa = json_decode((string) file_get_contents($northstar), true);
    check(AgentPackageLibrary::whatsappBundleErrors($wa) === [], 'valid WhatsApp fixture has no errors');
    $broken = $wa;
    $broken['graph']['entry'] = 'missing_step';
    $nextIndex = null;
    foreach ($broken['graph']['nodes'] as $i => $node) {
        if (isset($node['next'])) {
            $broken['graph']['nodes'][$i]['next'] = 'nowhere';
            $nextIndex = $i;
            break;
        }
    }
    $paths = array_column(AgentPackageLibrary::whatsappBundleErrors($broken), 'path');
    check(in_array('graph.entry', $paths, true) && in_array("graph.nodes[$nextIndex].next", $paths, true) && end($paths) === '$', 'WhatsApp path errors: ' . implode(', ', $paths));
    $broken2 = $wa;
    $broken2['graph']['max_auto_steps'] = 99;
    $broken2['profile']['default_language'] = 'fr';
    $paths2 = array_column(AgentPackageLibrary::whatsappBundleErrors($broken2), 'path');
    check(in_array('graph.max_auto_steps', $paths2, true) && in_array('profile.default_language', $paths2, true), 'WhatsApp scalar path errors');

    check(AgentPackageLibrary::emailBundleErrors([])[0]['path'] === '$', 'email errors without module');
    require $root . '/modules/email-automation/src/email-workflow-package-validation.php';
    $email = json_decode((string) file_get_contents($northwind), true);
    check(AgentPackageLibrary::emailBundleErrors($email) === [], 'valid email fixture has no errors');
    $brokenEmail = $email;
    $brokenEmail['workflows'][1]['start_at'] = 'no_such_step';
    $emailErrors = AgentPackageLibrary::emailBundleErrors($brokenEmail);
    check(count($emailErrors) === 1 && str_starts_with($emailErrors[0]['path'], 'workflows[1]') && str_contains($emailErrors[0]['path'], $email['workflows'][1]['workflow_id']), 'email error points at workflows[1]: ' . json_encode($emailErrors));
    check(AgentPackageLibrary::emailBundleErrors(['schema' => 'other'])[0]['path'] === 'schema', 'email wrong schema path');
    $badMeta = $email;
    $badMeta['meta']['package_revision'] = 'nope';
    check(in_array('meta', array_column(AgentPackageLibrary::emailBundleErrors($badMeta), 'path'), true), 'email bad meta path');

    // End to end through EmailMarketingWorkspaceRepository (option-backed).
    require $root . '/modules/email-automation/src/email-editor-workspace-repository.php';
    $store = new InMemoryAgentEventStore();
    AgentEventRecorder::useStore($store);
    $imported = AgentPackageLibrary::importStarter($by['starter:email:x']['id'], false);
    check($imported['version'] === 1 && !empty($imported['document']['flows'] ?? $imported['document']['base']['workflows'] ?? null), 'starter imported as email draft');
    check(count(array_filter($store->rows, static fn ($r) => $r['type'] === 'package_imported' && $r['agent'] === 'email')) === 1, 'package_imported recorded once (by the email repository)');
    $err = expect_throws(fn () => AgentPackageLibrary::importBundle('email', $email, false), AgentPackageValidationError::class, 'import without replace keeps the draft');
    check(str_contains((string) $err?->getMessage(), 'preserved'), 'preserve message');
    $errs = null;
    try {
        AgentPackageLibrary::importBundle('email', $brokenEmail, true);
    } catch (AgentPackageValidationError $e) {
        $errs = $e->errors;
    }
    check(is_array($errs) && str_starts_with($errs[0]['path'], 'workflows[1]'), 'broken bundle import gives path errors');
    $draft = AgentPackageLibrary::currentDraft('email');
    check($draft['kind'] === 'agency-email-editor/v1' && $draft['version'] === 1 && json_decode($draft['json'], true)['schema'] === 'agency-email-editor/v1', 'current email draft as JSON');
    $saved = AgentPackageLibrary::saveRawDraft('email', $draft['json'], '1');
    check($saved['version'] === 2, 'raw JSON draft saved as a new version');
    expect_throws(fn () => AgentPackageLibrary::saveRawDraft('email', $draft['json'], '1'), AgentPackageValidationError::class, 'stale version rejected');
    $e = null;
    try {
        AgentPackageLibrary::saveRawDraft('email', '{"schema": "agency-email-editor/v1",}', '2');
    } catch (AgentPackageValidationError $error) {
        $e = $error->errors;
    }
    check(($e[0]['path'] ?? '') === '$' && str_contains($e[0]['message'], 'trailing comma'), 'raw syntax error with hint');
    $doc = json_decode($draft['json'], true);
    unset($doc['templates']);
    $e = null;
    try {
        AgentPackageLibrary::saveRawDraft('email', (string) json_encode($doc), '2');
    } catch (AgentPackageValidationError $error) {
        $e = $error->errors;
    }
    check(in_array('templates', array_column((array) $e, 'path'), true), 'raw draft structural path error');
    $viaBundle = AgentPackageLibrary::saveRawDraft('email', (string) file_get_contents($northwind), '2');
    check($viaBundle['version'] === 3, 'raw email bundle JSON imported as draft');
    check(get_option('agency_email_editor_lock', null) === null, 'editor lock released');
} else {
    echo "SKIP: package library checks need the one-time email and WhatsApp modules\n";
}

$passed = $GLOBALS['__agents_passed'];
$failed = $GLOBALS['__agents_failed'];
echo $failed ? "$passed passed, $failed failed\n" : "$passed passed\n";
exit($failed ? 1 : 0);
