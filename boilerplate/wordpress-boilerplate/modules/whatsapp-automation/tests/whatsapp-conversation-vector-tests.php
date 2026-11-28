<?php

/** Run the shared WhatsApp runtime vectors (contracts/agency/whatsapp/conversation-vectors.json) against the PHP engine. */
declare(strict_types=1);
require_once __DIR__ . '/../src/whatsapp-chatbot-workflow-engine.php';
use Agency\Modules\WhatsAppAutomation\WhatsAppChatbotWorkflowEngine as Engine;

$candidates = [
    __DIR__ . '/../../../contracts/agency/whatsapp/conversation-vectors.json',
    __DIR__ . '/../../../../../agents/contracts/whatsapp/conversation-vectors.json',
];
$file = null;
foreach ($candidates as $candidate) {
    if (is_file($candidate)) {
        $file = $candidate;
        break;
    }
}
if ($file === null) {
    fwrite(STDERR, "conversation-vectors.json not found; run node agents/contracts/sync.mjs\n");
    exit(1);
}
$vectors = json_decode(file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);

/** Resolve a path element: an {id} selector finds the list element with that id. */
function vector_key(array $cursor, mixed $key): int|string
{
    if (is_array($key)) {
        foreach ($cursor as $index => $item) {
            if (($item['id'] ?? null) === $key['id']) {
                return $index;
            }
        }
        throw new RuntimeException('Patch selector not found: ' . $key['id']);
    }
    return $key;
}

function vector_patch(array $bundle, array $patch): array
{
    foreach ($patch as $edit) {
        $path = $edit['path'];
        $cursor = &$bundle;
        foreach (array_slice($path, 0, -1) as $key) {
            $cursor = &$cursor[vector_key($cursor, $key)];
        }
        $last = vector_key($cursor, end($path));
        if ($edit['op'] === 'delete') {
            if (array_is_list($cursor)) {
                array_splice($cursor, $last, 1);
            } else {
                unset($cursor[$last]);
            }
        } else {
            $cursor[$last] = $edit['value'];
        }
        unset($cursor);
    }
    return $bundle;
}

/** {} and [] compare equal; object keys are sorted. */
function vector_canonical(mixed $value): mixed
{
    if (!is_array($value)) {
        return $value;
    }
    if ($value === []) {
        return [];
    }
    if (array_is_list($value)) {
        return array_map('vector_canonical', $value);
    }
    ksort($value, SORT_STRING);
    return array_map('vector_canonical', $value);
}

function vector_json(mixed $value): string
{
    return json_encode(vector_canonical($value), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
}

function run_vector_case(array $vectors, array $case): array
{
    $bundle = Engine::validateWhatsAppChatbotWorkflowPackage(vector_patch($vectors['bundles'][$case['bundle']], $case['patch'] ?? []));
    $results = $case['adapters']['order_status']['results'] ?? [];
    $available = ($case['adapters']['order_status']['available'] ?? false) === true;
    $state = $case['initial_state'] ?? null;
    $observed = [];
    foreach ($case['steps'] as $step) {
        $options = ['settings' => $case['settings'] ?? [], 'context' => $case['context'] ?? [], 'lookups' => ['order_status' => $available], 'contact' => $case['contact'], 'token' => $step['token'], 'now' => $step['now'] ?? $step['at']];
        $revision = $case['revision'] ?? 'vector';
        if (!empty($step['sweep'])) {
            $r = Engine::expireIdleWhatsAppChatbotConversation($bundle, $state, $options);
        } else {
            $inbound = $step['inbound'];
            if ($inbound['kind'] === 'choice' && isset($inbound['option'])) {
                $node = array_values(array_filter($bundle['graph']['nodes'], static fn ($n) => $n['id'] === $state['node']))[0];
                $index = array_search($inbound['option'], array_column($node['options'], 'id'), true);
                $inbound['choice'] = $state['choiceToken'] . ':' . $index;
                unset($inbound['option']);
            }
            $inbound['contact'] = $case['contact'];
            $inbound['timestamp'] = $step['at'];
            $r = Engine::advanceWhatsAppChatbotConversation($bundle, $state, $inbound, $revision, $step['token'], $options['now'], $options);
        }
        $outgoing = $r['outgoing'];
        $transitions = $r['transitions'];
        $lookups = [];
        while (isset($r['lookup'])) {
            $lookups[] = $r['lookup'];
            $answer = array_shift($results) ?? ['outcome' => 'error'];
            $r = Engine::advanceWhatsAppChatbotConversation($bundle, $r['conversation'], ['kind' => 'lookup_result', 'outcome' => $answer['outcome'], 'values' => $answer['values'] ?? [], 'contact' => $case['contact'], 'timestamp' => $step['at']], $revision, $step['token'] . '_l' . count($lookups), $options['now'], $options);
            $outgoing = array_merge($outgoing, $r['outgoing']);
            $transitions = array_merge($transitions, $r['transitions']);
        }
        $state = $r['conversation'];
        $observed[] = ['outgoing' => $outgoing, 'transitions' => $transitions, 'lookups' => $lookups, 'state' => $state];
    }
    return $observed;
}

$failures = [];
$passed = 0;
foreach ($vectors['cases'] as $case) {
    try {
        $observed = run_vector_case($vectors, $case);
        $ok = true;
        foreach ($case['steps'] as $i => $step) {
            foreach (['outgoing', 'transitions', 'lookups', 'state'] as $key) {
                $want = vector_json($step['expect'][$key]);
                $got = vector_json($observed[$i][$key]);
                if ($want !== $got) {
                    $ok = false;
                    $failures[] = $case['id'] . ' step ' . ($i + 1) . " $key:\n  expected $want\n  got      $got";
                }
            }
        }
        $passed += $ok ? 1 : 0;
    } catch (Throwable $error) {
        $failures[] = $case['id'] . ': threw ' . $error->getMessage();
    }
}
$validated = 0;
foreach ($vectors['validation_cases'] as $case) {
    $accepted = true;
    try {
        Engine::validateWhatsAppChatbotWorkflowPackage(vector_patch($vectors['bundles'][$case['bundle']], $case['patch']));
    } catch (Throwable) {
        $accepted = false;
    }
    if ($accepted === $case['valid']) {
        $validated++;
    } else {
        $failures[] = $case['id'] . ': expected ' . ($case['valid'] ? 'valid' : 'rejected');
    }
}
// The agent-exported fixture (with meta) must import unchanged.
$fixtureFile = dirname($file) . '/fixtures/northstar-demo.bundle.json';
if (is_file($fixtureFile)) {
    $exported = json_decode(file_get_contents($fixtureFile), true, 512, JSON_THROW_ON_ERROR);
    try {
        $checked = Engine::validateWhatsAppChatbotWorkflowPackage($exported);
        if (($checked['meta']['runtime_profile'] ?? '') !== 'whatsapp/2') {
            $failures[] = 'fixture: meta lost';
        }
    } catch (Throwable $error) {
        $failures[] = 'fixture rejected: ' . $error->getMessage();
    }
} else {
    $failures[] = 'fixture missing: ' . $fixtureFile;
}
if ($failures) {
    fwrite(STDERR, implode("\n", $failures) . "\n");
    exit(1);
}
echo "WordPress engine vectors: $passed/" . count($vectors['cases']) . " conversations and $validated/" . count($vectors['validation_cases']) . " validation cases passed\n";
