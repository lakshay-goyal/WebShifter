<?php

declare(strict_types=1);
// Dashboard aggregation, CSV escaping and site-timezone buckets. No WordPress, database or network.
// Run: php modules/agency-agents/tests/agents-dashboard-metrics-tests.php

define('ABSPATH', '/tmp/not-wordpress/');
$GLOBALS['options'] = [];
$GLOBALS['tz'] = 'UTC';
function __($text, $domain = null) { return $text; }
function home_url($path = '') { return 'https://shop.example.test' . $path; }
function wp_json_encode($v, $f = 0) { return json_encode($v, $f); }
function get_option($k, $d = false) { return $GLOBALS['options'][$k] ?? $d; }
function update_option($k, $v, $a = null) { $GLOBALS['options'][$k] = $v; return true; }
function wp_timezone() { return new DateTimeZone($GLOBALS['tz']); }

require __DIR__ . '/../src/agent-event-recorder.php';
require __DIR__ . '/../src/agent-metric-rollup.php';
require __DIR__ . '/../src/agent-scheduler-health.php';
require __DIR__ . '/../src/agent-dashboard-metrics.php';

use Agency\Agents\{AgentDashboardMetrics, AgentEventRecorder, AgentMetricRollup, InMemoryAgentEventStore};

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

$tenant = AgentEventRecorder::tenant();
check($tenant === 'shop.example.test', 'tenant is the home URL host');
$store = new InMemoryAgentEventStore();
AgentEventRecorder::useStore($store);
$now = strtotime('2026-11-28T12:00:00Z');
$add = static function (string $agent, string $type, int $at, array $extra = []) use ($store, $tenant): void {
    static $n = 0;
    $n++;
    $row = AgentEventRecorder::normalize(['id' => $extra['id'] ?? "$agent:$type:$n", 'tenant' => $tenant, 'agent' => $agent, 'type' => $type, 'occurred_at' => $at] + $extra);
    $store->insert($row);
};

// ---- Email funnel -------------------------------------------------------------------------------------------
foreach (range(1, 4) as $i) {
    $add('email', 'sent', $now - 3600 * $i, ['id' => "email:sent:m$i", 'workflow_id' => 'wf_cart', 'step_id' => $i <= 3 ? 'send_1' : 'send_2', 'customer' => ['user' => 7]]);
}
$add('email', 'delivered', $now - 3000, ['id' => 'email:delivered:m1', 'workflow_id' => 'wf_cart', 'step_id' => 'send_1']);
$add('email', 'delivered', $now - 3000, ['id' => 'email:delivered:m2', 'workflow_id' => 'wf_cart', 'step_id' => 'send_1']);
$add('email', 'opened', $now - 2000, ['id' => 'email:opened:m1', 'workflow_id' => 'wf_cart', 'step_id' => 'send_1']);
$add('email', 'clicked', $now - 1900, ['id' => 'email:clicked:m1', 'workflow_id' => 'wf_cart', 'step_id' => 'send_1', 'customer' => ['user' => 7]]);
$add('email', 'unsubscribed', $now - 1800, ['id' => 'email:unsubscribed:m4', 'workflow_id' => 'wf_cart', 'step_id' => 'send_2']);
$add('email', 'sent', $now - 1700, ['id' => 'email:sent:w1', 'workflow_id' => 'wf_welcome', 'step_id' => 'hello']);
$add('email', 'held', $now - 1600, ['id' => 'email:held:w2', 'workflow_id' => 'wf_welcome', 'step_id' => 'hello']);
$add('email', 'order_attributed', $now - 1000, ['id' => 'order_attributed:55', 'workflow_id' => 'wf_cart', 'step_id' => 'send_1', 'revenue' => 80.5, 'currency' => 'EUR', 'order_id' => '55', 'customer' => ['user' => 7]]);
$add('email', 'sent', $now - 40 * 86400, ['workflow_id' => 'wf_cart', 'step_id' => 'send_1']);

$m = new AgentDashboardMetrics($store, $tenant, new DateTimeZone('UTC'));
[$from, $to] = $m->rangeBounds(7, $now);
check($from === '2026-11-22 00:00:00', '7-day range starts at local midnight six days ago');
$f = $m->emailFunnel($from, $to);
$wf = array_column($f['workflows'], null, 'workflow_id');
check($wf['wf_cart']['sent'] === 4 && $wf['wf_cart']['delivered_rate'] === 0.5 && $wf['wf_cart']['opened_rate'] === 0.25, 'per-workflow sent and rates (old send outside range excluded)');
check($wf['wf_cart']['revenue'] === 80.5 && $wf['wf_cart']['orders'] === 1, 'attributed revenue per workflow');
check($wf['wf_welcome']['held'] === 1 && $wf['wf_welcome']['sent'] === 1, 'held jobs counted');
$steps = [];
foreach ($f['steps'] as $s) {
    $steps[$s['workflow_id'] . '/' . $s['step_id']] = $s;
}
check($steps['wf_cart/send_1']['sent'] === 3 && abs($steps['wf_cart/send_1']['clicked_rate'] - 0.3333) < 0.001, 'per-step click rate');
check($steps['wf_cart/send_2']['unsubscribed_rate'] === 1.0 && $steps['wf_cart/send_1']['revenue'] === 80.5, 'per-step unsubscribe rate and revenue per step');

// ---- WhatsApp -------------------------------------------------------------------------------------------------
$conv = static function (string $c, int $start, array $steps) use ($add): void {
    foreach ($steps as $i => [$type, $offset, $extra]) {
        $add('whatsapp', $type, $start + $offset, ['attrs' => ['c' => $c] + ($extra['attrs'] ?? [])] + array_diff_key($extra, ['attrs' => 1]));
    }
};
$conv('aaaa', $now - 7200, [['conversation_started', 0, []], ['message_in', 0, ['customer' => ['phone' => '+44 7700 900123']]], ['message_out', 4, []], ['node_entered', 4, ['step_id' => 'menu']], ['node_entered', 30, ['step_id' => 'faq']], ['resolved', 40, ['attrs' => ['by' => 'bot']]]]);
$conv('bbbb', $now - 6000, [['conversation_started', 0, []], ['message_in', 0, []], ['message_out', 10, []], ['node_entered', 10, ['step_id' => 'menu']], ['node_entered', 20, ['step_id' => 'order_lookup']]]);
$conv('cccc', $now - 5000, [['conversation_started', 0, []], ['message_in', 0, []], ['message_out', 60, []], ['node_entered', 60, ['step_id' => 'menu']], ['handoff', 70, ['attrs' => ['by' => 'bot']]], ['opt_out', 80, []]]);
$w = $m->whatsappSummary($from, $to);
check($w['counts']['conversation_started'] === 3 && $w['contained'] === 1 && abs($w['containment_rate'] - 0.3333) < 0.001, 'containment = bot-resolved / conversations');
check(abs($w['handoff_rate'] - 0.3333) < 0.001 && $w['counts']['opt_out'] === 1, 'hand-off rate and opt-outs');
check($w['first_response_median_seconds'] === 10.0 && abs($w['first_response_avg_seconds'] - 24.7) < 0.1, 'first response time median and average');
check($w['dropoff'] === ['order_lookup' => 1], 'drop-off counts only unresolved conversations without hand-off, by last node');
check($w['conversations_per_day'] === ['2026-11-28' => 3], 'conversations per local day');

// ---- Pinterest + overview -----------------------------------------------------------------------------------
$add('pinterest', 'pin_published', $now - 86400, ['step_id' => 'pin1']);
$add('pinterest', 'pin_impression', $now - 86400, ['attrs' => ['value' => 120]]);
$add('pinterest', 'pin_click', $now - 86400, ['attrs' => ['value' => 7]]);
$add('pinterest', 'error', $now - 500, ['attrs' => ['code' => 'pin_rate_limited']]);
$add('pinterest', 'worker_heartbeat', $now - 200, []);
$add('email', 'worker_heartbeat', $now - 5000, []);
$add('email', 'package_imported', $now - 9000, ['package_rev' => 'sha256:' . str_repeat('a', 64)]);
$p = $m->pinterestSummary($from, $to);
check($p['pins_published'] === 1 && $p['impressions'] === 120.0 && $p['outbound_clicks'] === 7.0 && $p['rate_limit_hits'] === 1, 'pinterest totals and rate-limit hits');
$o = $m->overview($now, ['whatsapp' => 'rev123']);
check($o['pinterest']['status'] === 'attention' && $o['email']['status'] === 'stale' && $o['whatsapp']['status'] === 'no_heartbeat', 'overview status from heartbeat age and errors');
check($o['email']['package_rev'] === 'sha256:' . str_repeat('a', 64) && $o['whatsapp']['package_rev'] === 'rev123', 'package revision from events, else module fallback');
check($o['email']['interactions_7'] === 7.0 && $o['email']['interactions_30'] === 7.0 && $o['email']['revenue_30'] === 80.5, 'overview interactions and revenue');
check($o['pinterest']['interactions_30'] === 127.0 && $o['email']['open_errors'] === 1, 'pinterest interactions sum values; held counts as open error');

// ---- Customer timeline ----------------------------------------------------------------------------------------
$lookup = static fn (string $kind, string $v) => ($kind === 'id' && $v === '7') || ($kind === 'email' && $v === 'buyer@example.test') ? ['ID' => 7, 'email' => 'buyer@example.test', 'phone' => '+44 7700 900123'] : null;
$refs = $m->customerRefs('7', $lookup);
check(in_array(AgentEventRecorder::customerRef(7, $tenant), $refs, true) && in_array(AgentEventRecorder::customerRef(['phone' => '447700900123'], $tenant), $refs, true), 'user id search includes user and billing phone refs');
check(count($m->customerRefs('BUYER@example.test ', $lookup)) === 3, 'email search finds email, user and phone refs');
$timeline = $m->timeline($refs);
$types = array_column($timeline, 'type');
check(in_array('message_in', $types, true) && in_array('order_attributed', $types, true) && in_array('clicked', $types, true), 'timeline joins email, chat and order across channels');
check($timeline[0]['occurred_at'] >= end($timeline)['occurred_at'], 'timeline is newest first');
check($m->customerRefs('', $lookup) === [], 'empty search returns no refs');

// ---- CSV ------------------------------------------------------------------------------------------------------
check(AgentDashboardMetrics::csvCell('=HYPERLINK("x")') === "'=HYPERLINK(\"x\")" && AgentDashboardMetrics::csvCell('+1') === "'+1" && AgentDashboardMetrics::csvCell('@SUM') === "'@SUM" && AgentDashboardMetrics::csvCell('-2') === "'-2", 'formula injection neutralized');
check(AgentDashboardMetrics::csvCell('wf_cart') === 'wf_cart' && AgentDashboardMetrics::csvCell(['a' => 1]) === '{"a":1}', 'plain cells unchanged, arrays as JSON');
$csv = $m->timelineCsvRows([['occurred_at' => '2026-11-28T10:00:00Z', 'agent' => 'email', 'type' => 'clicked', 'workflow_id' => '=cmd', 'step_id' => null, 'order_id' => null, 'revenue' => null, 'currency' => null, 'package_rev' => null, 'attrs' => []]]);
check($csv[1][3] === "'=cmd" && $csv[1][0] === '2026-11-28 10:00:00', 'timeline CSV escapes and uses local time');

// ---- Rollup, zero-filled series and site-timezone buckets ---------------------------------------------------
$rollup = new AgentMetricRollup($store, $tenant, new DateTimeZone('UTC'));
$day = $rollup->computeDay('2026-11-28');
check($day['email']['sent'] === 5.0 && $day['email']['opened_unique'] === 1.0 && $day['email']['revenue'] === 80.5, 'computeDay email metrics');
check($day['whatsapp']['conversations'] === 3.0 && $day['whatsapp']['contained'] === 1.0 && $day['whatsapp']['opt_outs'] === 1.0, 'computeDay whatsapp metrics');
check($day['ops']['heartbeats'] === 2.0 && $day['ops']['errors'] === 1.0, 'computeDay ops metrics');
$rollup->rollUp(3, $now);
$series = $rollup->series(7, $now);
check(count($series['days']) === 7 && $series['days'][6] === '2026-11-28' && $series['series']['email']['sent'][0] === 0.0 && $series['series']['email']['sent'][6] === 5.0, 'series is zero-filled with today last');
check($series['series']['pinterest']['impressions'][5] === 120.0, 'pulled impressions land on their day');
$rows = $m->metricCsvRows($series);
check($rows[0] === ['day', 'agent', 'metric', 'value'] && count($rows) === 1 + 7 * array_sum(array_map('count', AgentMetricRollup::METRICS)), 'metric CSV has one row per day, agent and metric');

// 23:30 UTC on Nov 27 is Nov 28 in Kolkata (+05:30) and still Nov 27 in Los Angeles.
$tzStore = new InMemoryAgentEventStore();
$tzStore->insert(AgentEventRecorder::normalize(['id' => 'e1', 'tenant' => $tenant, 'agent' => 'email', 'type' => 'sent', 'occurred_at' => '2026-11-27T23:30:00Z']));
$tzStore->insert(AgentEventRecorder::normalize(['id' => 'e2', 'tenant' => $tenant, 'agent' => 'email', 'type' => 'sent', 'occurred_at' => '2026-11-28T09:00:00Z']));
$kolkata = new AgentMetricRollup($tzStore, $tenant, new DateTimeZone('Asia/Kolkata'));
check($kolkata->utcBounds('2026-11-28') === ['2026-11-27 18:30:00', '2026-11-28 18:30:00'], 'Kolkata day bounds in UTC');
check($kolkata->computeDay('2026-11-28')['email']['sent'] === 2.0 && $kolkata->computeDay('2026-11-27')['email']['sent'] === 0.0, 'Kolkata buckets both sends on Nov 28');
$la = new AgentMetricRollup($tzStore, $tenant, new DateTimeZone('America/Los_Angeles'));
check($la->computeDay('2026-11-27')['email']['sent'] === 1.0 && $la->computeDay('2026-11-28')['email']['sent'] === 1.0, 'Los Angeles splits the sends across Nov 27 and 28');
$la->rollUp(2, strtotime('2026-11-28T12:00:00Z'));
$laSeries = $la->series(2, strtotime('2026-11-28T12:00:00Z'));
check($laSeries['days'] === ['2026-11-27', '2026-11-28'] && $laSeries['series']['email']['sent'] === [1.0, 1.0], 'Los Angeles series labels local days');
$laMetrics = new AgentDashboardMetrics($tzStore, $tenant, new DateTimeZone('America/Los_Angeles'));
check($laMetrics->rangeBounds(1, strtotime('2026-11-28T12:00:00Z'))[0] === '2026-11-28 08:00:00', 'dashboard range uses the site timezone midnight');

echo "$passed passed\n";
