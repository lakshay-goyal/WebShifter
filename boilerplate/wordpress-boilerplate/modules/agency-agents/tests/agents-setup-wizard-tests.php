<?php

declare(strict_types=1);
// Setup wizard pure logic: form parsing, secret labels, checklists, OAuth URL, test email payload. No WordPress.
// Run: php modules/agency-agents/tests/agents-setup-wizard-tests.php

define('ABSPATH', '/tmp/not-wordpress/');
$GLOBALS['options'] = [];
function __($text, $domain = null) { return $text; }
function get_option($k, $d = false) { return $GLOBALS['options'][$k] ?? $d; }
function update_option($k, $v, $a = null) { $GLOBALS['options'][$k] = $v; return true; }
function get_bloginfo($k) { return 'Test Store'; }
function home_url($p = '') { return 'https://shop.example.test' . $p; }
function wp_timezone_string() { return 'Europe/London'; }

require __DIR__ . '/../src/agent-secret-box.php';
require __DIR__ . '/../src/agent-settings-store.php';
require __DIR__ . '/../src/agents-setup-wizard.php';

use Agency\Agents\AgentsSetupWizard as W;

$passed = 0;
function check(bool $ok, string $what): void
{
    global $passed;
    if (!$ok) {
        fwrite(STDERR, "FAIL: $what\n");
        exit(1);
    }
    $passed++;
}
function byKey(array $items): array
{
    return array_column($items, null, 'key');
}

// --- parseSettingsForm -------------------------------------------------------------------------------------------
$parsed = W::parseSettingsForm(['settings' => [
    'email-automation.enabled' => '1',
    'marketing-data.resend_api_key' => '   ',
    'marketing-data.webhook_secret' => ' whsec_ABCDEFGHIJKLMNOPQRSTUV ',
    'email-automation.from_name' => '  Test Store ',
    'email-automation.postal_address' => "1 High St\r\nLondon",
    'email-automation.timezone' => 'UTC+5.5',
    'email-automation.global_cap_count' => ' 3 ',
    'pinterest-agent.tenant_id' => 'other-channel',
    'unknown.field' => 'x',
], 'clear' => ['marketing-data.resend_api_key', 'pinterest-agent.viewer_token', 42]], 'email');
check($parsed['input']['email-automation.enabled'] === true, 'checked bool becomes true');
check(!array_key_exists('marketing-data.resend_api_key', $parsed['input']), 'cleared secret not in input');
check($parsed['clear'] === ['marketing-data.resend_api_key'], 'clear limited to this channel and strings');
check($parsed['input']['marketing-data.webhook_secret'] === 'whsec_ABCDEFGHIJKLMNOPQRSTUV', 'secret trimmed');
check($parsed['input']['email-automation.from_name'] === 'Test Store', 'string trimmed');
check($parsed['input']['email-automation.postal_address'] === "1 High St\nLondon", 'text newlines normalised');
check($parsed['input']['email-automation.timezone'] === '+05:30', 'UTC offset converted');
check($parsed['input']['email-automation.global_cap_count'] === '3', 'int trimmed');
check(!isset($parsed['input']['pinterest-agent.tenant_id']) && !isset($parsed['input']['unknown.field']), 'other channel / unknown ignored');
check(!array_key_exists('email-automation.from_address', $parsed['input']), 'absent field left unchanged');

$parsed = W::parseSettingsForm(['settings' => ['email-automation.enabled' => '0', 'marketing-data.resend_api_key' => '']], 'email');
check($parsed['input']['email-automation.enabled'] === false, 'hidden 0 makes bool false');
check(!array_key_exists('marketing-data.resend_api_key', $parsed['input']), 'blank secret keeps saved value');

$parsed = W::parseSettingsForm(['settings' => ['pinterest-agent.allow_loopback_service' => '1', 'pinterest-agent.tenant_id' => 'acme']], 'pinterest');
check(!isset($parsed['input']['pinterest-agent.allow_loopback_service']), 'readonly never submitted');
check($parsed['input']['pinterest-agent.tenant_id'] === 'acme', 'pinterest field parsed');
check(W::parseSettingsForm(['settings' => 'nope', 'clear' => 'nope'], 'general') === ['input' => [], 'clear' => []], 'malformed post ignored');
check(W::parseSettingsForm(['settings' => ['agency-agents.remove_data_on_uninstall' => ['x']]], 'general')['input'] === [], 'array value ignored');

check(W::normalizeTimezoneChoice('UTC-3') === '-03:00' && W::normalizeTimezoneChoice('UTC') === 'UTC' && W::normalizeTimezoneChoice('America/New_York') === 'America/New_York', 'timezone choices');

// --- secret labels -----------------------------------------------------------------------------------------------
check(W::secretStatusLabel(['state' => 'set', 'hint' => 'wxyz']) === 'Set • ••••wxyz', 'set label');
check(W::secretStatusLabel(['state' => 'unset']) === 'Not set', 'unset label');
check(str_contains(W::secretStatusLabel(['state' => 'unreadable', 'hint' => 'abcd']), 'enter it again') && !str_contains(W::secretStatusLabel(['state' => 'unreadable', 'hint' => 'abcd']), 'abcd'), 'unreadable label hides hint');
check(W::secretStatusLabel(['state' => 'agency-default', 'hint' => 'abcd']) === 'Using agency default', 'agency default label');

// --- email checklist ---------------------------------------------------------------------------------------------
$empty = byKey(W::emailChecklist(['module_loaded' => true]));
check($empty['resend_key']['status'] === 'todo' && $empty['webhook_secret']['status'] === 'todo', 'secrets todo when unset');
check($empty['sender']['status'] === 'todo' && str_contains($empty['sender']['detail'], 'from address'), 'sender lists missing');
check($empty['dns_spf']['status'] === 'todo' && $empty['package_published']['status'] === 'todo' && $empty['tracking']['status'] === 'todo', 'unchecked items todo');
check(!isset($empty['module']), 'no module item when loaded');
check(isset(byKey(W::emailChecklist([]))['module']), 'module item fails when not loaded');

$identity = ['fromName' => 'Test', 'fromAddress' => 'hello@shop.example.test', 'storeName' => 'Test Store', 'storeUrl' => 'https://shop.example.test/', 'postalAddress' => '1 High St'];
$dns = ['domain' => 'shop.example.test', 'checks' => [
    'spf' => ['pass' => true, 'host' => 'send.shop.example.test', 'record' => 'v=spf1 include:amazonses.com ~all', 'help' => 'h'],
    'dkim' => ['pass' => true, 'host' => 'resend._domainkey.shop.example.test', 'record' => 'p=MIG', 'help' => 'h'],
    'dmarc' => ['pass' => false, 'host' => '_dmarc.shop.example.test', 'record' => '', 'help' => 'Add DMARC'],
]];
$full = byKey(W::emailChecklist(['module_loaded' => true, 'resend_key' => 'set', 'webhook_secret' => 'agency-default', 'identity' => $identity, 'dns' => $dns, 'package' => ['publishedRevision' => 'rev-1', 'active' => true], 'tracking_state' => 'enabled']));
check($full['resend_key']['status'] === 'pass' && $full['webhook_secret']['status'] === 'pass', 'secrets pass (set / agency default)');
check($full['sender']['status'] === 'pass' && $full['postal_address']['status'] === 'pass', 'identity pass');
check($full['dns_spf']['status'] === 'pass' && $full['dns_dkim']['status'] === 'pass', 'dns pass');
check($full['dns_dmarc']['status'] === 'fail' && $full['dns_dmarc']['help'] === 'Add DMARC' && str_contains($full['dns_dmarc']['detail'], '_dmarc.'), 'dmarc fail with host + help');
check($full['package_published']['status'] === 'pass' && $full['package_active']['status'] === 'pass' && $full['tracking']['status'] === 'pass', 'package + tracking pass');
check(W::summarize(array_values($full)) === ['pass' => 9, 'fail' => 1, 'todo' => 0, 'total' => 10, 'status' => 'fail'], 'summary counts');

$bad = byKey(W::emailChecklist(['module_loaded' => true, 'resend_key' => 'unreadable', 'identity' => ['fromAddress' => 'not-an-email'] + $identity, 'dns' => ['domain' => '', 'checks' => []], 'package' => ['error' => 'busy']]));
check($bad['resend_key']['status'] === 'fail', 'unreadable secret fails');
check($bad['sender']['status'] === 'fail', 'invalid from fails');
check($bad['dns_dkim']['status'] === 'todo', 'dns todo without domain');
check($bad['package_published']['detail'] === 'busy', 'package error surfaced');

// --- other checklists ------------------------------------------------------------------------------------------
$wa = byKey(W::whatsappChecklist(['module_loaded' => true, 'connection' => ['saved' => true, 'verified' => true, 'subscribed' => true, 'webhook_verified' => false, 'active' => false, 'phone_label' => '+44 …'], 'reconnect_required' => true, 'published' => true]));
check($wa['credentials']['status'] === 'fail' && $wa['webhook_verified']['status'] === 'todo' && $wa['published']['status'] === 'pass' && $wa['verified']['status'] === 'pass', 'whatsapp checklist');
check(count(W::whatsappChecklist([])) === 1 && W::whatsappChecklist(['module_loaded' => true, 'error' => 'db'])[0]['status'] === 'fail', 'whatsapp not loaded / error');
check(!isset(byKey(W::whatsappChecklist(['module_loaded' => true]))['credentials']), 'no credentials item without connection');

$pin = byKey(W::pinterestChecklist(['module_loaded' => true, 'connection_ok' => false, 'connection_error' => 'Missing service URL', 'token_health' => ['ok' => false, 'detail' => 'expired'], 'app_id' => '1234', 'redirect_uri' => 'http://x/wp-admin/admin-post.php', 'redirect_https' => false]));
check($pin['connection']['status'] === 'todo' && $pin['connection']['detail'] === 'Missing service URL' && $pin['token_health']['status'] === 'fail' && $pin['app_id']['status'] === 'pass' && $pin['redirect_https']['status'] === 'fail', 'pinterest checklist');

$sched = byKey(W::schedulerChecklist(['last_heartbeat' => 100, 'heartbeat_ok' => false, 'wp_cron_disabled' => true, 'overdue_email_jobs' => 2, 'failed_email_jobs_24h' => null, 'pinterest_pull' => ['error' => 'timeout']]));
check($sched['heartbeat']['status'] === 'fail' && $sched['real_cron']['status'] === 'pass' && $sched['overdue']['status'] === 'fail' && !isset($sched['failed']) && $sched['pinterest_pull']['status'] === 'fail', 'scheduler checklist');
check(byKey(W::schedulerChecklist(['overdue_email_jobs' => null]))['heartbeat']['status'] === 'todo', 'no heartbeat yet is todo');

$gen = byKey(W::generalChecklist(['schema_installed' => '1.0.0', 'schema_expected' => '1.0.0', 'key_source' => 'stored-option']));
check($gen['schema']['status'] === 'pass' && $gen['key']['status'] === 'todo', 'general checklist');
check(byKey(W::generalChecklist(['schema_installed' => '', 'schema_expected' => '1.0.0']))['schema']['status'] === 'fail', 'schema missing fails');

// --- OAuth URL and test email ----------------------------------------------------------------------------------
$url = W::pinterestAuthorizeUrl('1234567', 'https://shop.example.test/wp-admin/admin-post.php?action=agency_agents_pinterest_oauth', 'abc');
parse_str((string) parse_url($url, PHP_URL_QUERY), $q);
check(str_starts_with($url, 'https://www.pinterest.com/oauth/?') && $q['client_id'] === '1234567' && $q['response_type'] === 'code' && $q['state'] === 'abc' && $q['scope'] === W::PINTEREST_SCOPES && str_ends_with($q['redirect_uri'], 'action=agency_agents_pinterest_oauth'), 'authorize url');

$payload = W::testEmailPayload(['fromName' => "Evil\r\nBcc: x", 'fromAddress' => 'hello@shop.example.test', 'storeName' => '<b>Shop</b>', 'replyTo' => 'help@shop.example.test'], 'admin@shop.example.test');
check(!preg_match('/[\r\n]/', $payload['from']) && str_ends_with($payload['from'], '<hello@shop.example.test>'), 'from header injection stripped');
check($payload['to'] === ['admin@shop.example.test'] && $payload['reply_to'] === 'help@shop.example.test', 'recipient + reply-to');
check(!str_contains($payload['html'], '<b>Shop</b>') && str_contains($payload['text'], 'hello@shop.example.test'), 'html escaped, text present');
check(!isset(W::testEmailPayload(['fromAddress' => 'a@b.test'], 'c@d.test')['reply_to']), 'no reply_to when unset');

// --- intents all have nonces and pages ---------------------------------------------------------------------------
foreach (W::INTENTS as $intent => [$page]) {
    check(in_array($page, [W::PAGE, W::PACKAGES_PAGE], true) && W::nonceAction($intent) === 'agency_agents_setup:' . $intent, "intent $intent routed");
}

echo "agents-setup-wizard-tests: $passed passed\n";
