<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/engine.php';
require_once dirname(__DIR__) . '/provider.php';
use Agency\Modules\WhatsAppAutomation\Engine;
use Agency\Modules\WhatsAppAutomation\Provider;
function check(bool $condition, string $message): void { if (!$condition) { throw new RuntimeException($message); } }
$fixture = json_decode(file_get_contents(__DIR__ . '/fixture.json'), true, 512, JSON_THROW_ON_ERROR);
$bundle = Engine::parse($fixture);
$now = 1800000000000;
$event = static fn (string $kind, string $text = '', string $choice = '') => ['kind' => $kind, 'text' => $text, 'choice' => $choice, 'contact' => 'IN.User123', 'timestamp' => $now];
$start = Engine::advance($bundle, null, $event('text', 'Hello'), 'v1', 'first', $now);
check($start['conversation']['node'] === 'main', 'Starts at entry');
check($start['outgoing'][0]['payload']['recipient'] === 'IN.User123', 'BSUID uses recipient');
$choose = static function (array $state, string $id, string $token = 'next') use ($bundle, $event, $now): array {
    $node = array_values(array_filter($bundle['graph']['nodes'], static fn ($n) => $n['id'] === $state['conversation']['node']))[0];
    $index = array_search($id, array_column($node['options'], 'id'), true);
    return Engine::advance($bundle, $state['conversation'], $event('choice', '', $state['conversation']['choiceToken'] . ':' . $index), 'v1', $token, $now);
};
$faq = $choose($start, 'faq');
check($faq['conversation']['node'] === 'resolution', 'FAQ reaches resolution choices');
$closed = $choose($faq, 'yes');
check($closed['conversation']['status'] === 'closed', 'Resolution closes the conversation');
$lateEvent = $event('text', 'Hello'); $lateEvent['timestamp'] = $now - 1000;
$late = Engine::advance($bundle, $closed['conversation'], $lateEvent, 'v2', 'late', $now);
check($late['conversation'] === $closed['conversation'] && !$late['outgoing'], 'Late message cannot reopen a closed session');
$lateEvent['text'] = 'STOP';
$lateStop = Engine::advance($bundle, $closed['conversation'], $lateEvent, 'v2', 'late-stop', $now);
check($lateStop['conversation']['status'] === 'suppressed' && $lateStop['conversation']['lastProcessedAt'] === $now, 'Late STOP is honored without rewinding time');
$unsafe = $bundle; foreach ($unsafe['messages'] as &$copy) { if ($copy['id'] === $bundle['graph']['nodes'][array_search($bundle['graph']['handlers']['human'], array_column($bundle['graph']['nodes'], 'id'))]['message_id']) { $copy['body'] = 'Unavailable {{private_value}}'; $copy['variables'] = [['name' => 'private_value', 'source' => 'runtime', 'max_length' => 30, 'example' => 'example']]; } } unset($copy);
try { Engine::parse($unsafe); throw new RuntimeException('Unsafe fallback accepted'); } catch (InvalidArgumentException) {}
$order = $choose($start, 'order');
$unavailable = Engine::advance($bundle, $order['conversation'], $event('text', 'DEMO-100'), 'v1', 'lookup', $now);
check($unavailable['conversation']['status'] === 'waiting_for_human', 'Unavailable APIs escalate');
check(!in_array('order_result', $unavailable['transitions'], true), 'Private order data is never invented');
$takeover = $unavailable['conversation']; $takeover['status'] = 'human_active';
$paused = Engine::advance($bundle, $takeover, $event('text', 'More help'), 'v1', 'paused', $now);
check(count($paused['outgoing']) === 0, 'Human ownership pauses automation');
$stop = Engine::advance($bundle, $takeover, $event('text', 'STOP'), 'v1', 'stop', $now);
check($stop['conversation']['status'] === 'suppressed' && !$stop['outgoing'], 'STOP works during human ownership');
$stale = Engine::advance($bundle, $faq['conversation'], $event('choice', '', 'first_0:0'), 'v1', 'stale', $now);
check($stale['conversation']['node'] === 'unknown', 'Old prompt choice rejected');
$invalid = Engine::advance($bundle, $order['conversation'], $event('text', 'invalid reference'), 'v1', 'invalid', $now);
$exhausted = Engine::advance($bundle, $invalid['conversation'], $event('text', 'still invalid'), 'v1', 'exhausted', $now);
check($exhausted['conversation']['status'] === 'waiting_for_human', 'Input retry budget is finite');
$expired = $start['conversation']; $expired['lastCustomerAt'] = $now - 86400000;
check(!Engine::canReply($expired, $now), 'Window expires at exactly 24 hours');
check(Engine::delivery('read', 'delivered') === 'read', 'Out-of-order receipts cannot downgrade read');
$edited = $bundle; foreach ($edited['messages'] as &$m) { if ($m['id'] === 'main' && $m['locale'] === 'en') { $m['body'] = 'Changed by the client'; } } unset($m);
$changed = Engine::advance(Engine::parse($edited), null, $event('text', 'Hello'), 'v2', 'changed', $now);
check($changed['outgoing'][0]['body'] === 'Changed by the client', 'Edits reach runtime rendering');
$restart = Engine::advance($edited, $closed['conversation'], $event('text', 'Hello'), 'v2', 'restart', $now);
check($restart['conversation']['revision'] === 'v2', 'New session uses newly published revision');
$bad = $bundle; $bad['graph']['nodes'][0]['options'][0]['to'] = 'missing';
try { Engine::parse($bad); throw new RuntimeException('Invalid graph accepted'); } catch (InvalidArgumentException) {}
$bad = $bundle; $bad['messages'][0]['kind'] = 'buttons';
try { Engine::parse($bad); throw new RuntimeException('Invalid button count accepted'); } catch (InvalidArgumentException) {}
$raw = '{"test":"payload"}'; $signature = 'sha256=' . hash_hmac('sha256', $raw, 'secret');
check(Provider::signature($raw, $signature, 'secret'), 'Valid webhook signature accepted');
check(!Provider::signature($raw . ' ', $signature, 'secret'), 'Altered webhook signature rejected');
$canonical = json_encode(Engine::canonical($bundle), JSON_THROW_ON_ERROR);
check(str_contains($canonical, '"labels":{}'), 'PHP preserves empty JSON object maps for the browser editor');
echo "WordPress engine: 22 behavioral assertions passed\n";
require_once dirname(__DIR__).'/campaigns.php';
$approved=['id'=>'900001','name'=>'marketing_notice','language'=>'en_US','status'=>'APPROVED','category'=>'MARKETING','components'=>[['type'=>'BODY','text'=>'Hello {{1}}']]];
$compiled=\Agency\Modules\WhatsAppAutomation\Campaigns::compile($approved,['Sam']);check($compiled['body']==='Hello Sam','Approved campaign template renders declared parameters');
try{\Agency\Modules\WhatsAppAutomation\Campaigns::compile(array_merge($approved,['status'=>'PENDING']),['Sam']);throw new RuntimeException('Unapproved template accepted');}catch(InvalidArgumentException){}
echo "Campaign template approval/rendering assertions passed\n";
