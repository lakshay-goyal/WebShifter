<?php

declare(strict_types=1);

namespace Agency\Modules\WhatsAppAutomation;

/** Offline deterministic contract and conversation engine. No customer-time AI. */
/** Validate chatbot graphs and deterministically resolve prompts, choices, state transitions and Meta event payloads. */
final class WhatsAppChatbotWorkflowEngine
{

    private static function requireValidWhatsAppWorkflowCondition(bool $condition, string $message): void
    {
        if (!$condition) {
            throw new \InvalidArgumentException($message);
        }
    }

    private static function isValidWhatsAppWorkflowIdentifier(mixed $value): bool
    {
        return is_string($value) && (bool) preg_match('/^[a-z][a-z0-9_-]{0,79}$/D', $value);
    }

    public static function getCurrentTimeInMilliseconds(): int
    {
        return (int) floor(microtime(true) * 1000);
    }
    /** Preserve JSON object maps across PHP's empty-array representation. */

    public static function serializeWhatsAppWorkflowForFingerprint(mixed $value, ?string $key = null): mixed
    {
        if (!is_array($value)) {
            return $value;
        } foreach ($value as $name => $child) {
            $value[$name] = self::serializeWhatsAppWorkflowForFingerprint($child, is_string($name) ? $name : null);
        } return in_array($key, ['labels', 'attempts', 'values'], true) ? (object) $value : $value;
    }

    private static function countUnicodeCharacters(string $text): int
    {
        return preg_match_all('/./us', $text);
    }

    private static function listWhatsAppWorkflowStepDestinations(array $n): array
    {
        return array_merge(isset($n['next']) ? [$n['next']] : [], array_column($n['options'] ?? [], 'to'), array_values($n['outcomes'] ?? []));
    }

    public static function validateWhatsAppChatbotWorkflowPackage(mixed $b): array
    {
        self::requireValidWhatsAppWorkflowCondition(is_array($b) && ($b['version'] ?? '') === '1.0.0' && strlen(json_encode($b, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)) <= 2000000, 'Use a WhatsApp runtime bundle version 1.0.0 below 2 MB');
        $p = $b['profile'] ?? [];
        $g = $b['graph'] ?? [];
        $languages = $p['languages'] ?? [];
        self::requireValidWhatsAppWorkflowCondition(is_array($languages) && count($languages) >= 1 && count($languages) <= 20 && count(array_unique($languages)) === count($languages) && in_array($p['default_language'] ?? '', $languages, true), 'Choose valid workflow languages');
        foreach ($languages as $locale) {
            self::requireValidWhatsAppWorkflowCondition(is_string($locale) && (bool) preg_match('/^[a-zA-Z_-]{2,20}$/D', $locale), 'Invalid workflow language');
        }
        self::requireValidWhatsAppWorkflowCondition(isset($p['facts']) && is_array($p['facts']), 'Company facts are required');
        $facts = [];
        foreach ($p['facts'] as $fact) {
            self::requireValidWhatsAppWorkflowCondition(self::isValidWhatsAppWorkflowIdentifier($fact['id'] ?? null) && !isset($facts[$fact['id']]) && is_string($fact['text'] ?? null) && trim($fact['text']) !== '' && strlen($fact['text']) <= 4000 && ($fact['status'] ?? '') === 'confirmed', 'Runtime facts must be unique confirmed text');
            $facts[$fact['id']] = $fact;
        }
        self::requireValidWhatsAppWorkflowCondition(is_array($g['nodes'] ?? null) && count($g['nodes']) >= 1 && count($g['nodes']) <= 200, 'Use 1–200 workflow steps');
        self::requireValidWhatsAppWorkflowCondition(is_int($g['max_auto_steps'] ?? null) && $g['max_auto_steps'] >= 1 && $g['max_auto_steps'] <= 50, 'Automatic step budget must be 1–50');
        $nodes = [];
        foreach ($g['nodes'] as $n) {
            self::requireValidWhatsAppWorkflowCondition(self::isValidWhatsAppWorkflowIdentifier($n['id'] ?? null) && !isset($nodes[$n['id']]), 'Step IDs must be unique lowercase identifiers');
            $nodes[$n['id']] = $n;
        }
        $ref = static function (mixed $id) use ($nodes): void {
            self::requireValidWhatsAppWorkflowCondition(is_string($id) && isset($nodes[$id]), 'Unknown workflow step');
        };
        $ref($g['entry'] ?? null);
        foreach (['menu', 'human', 'stop', 'unknown', 'timeout', 'expired', 'after_hours', 'unsupported'] as $key) {
            $ref($g['handlers'][$key] ?? null);
        }
        self::requireValidWhatsAppWorkflowCondition($nodes[$g['handlers']['human']]['type'] === 'handoff' && $nodes[$g['handlers']['stop']]['type'] === 'end', 'Human must transfer; stop must end');
        $words = [];
        foreach (['menu', 'human', 'stop'] as $key) {
            $aliases = $g['keywords'][$key] ?? [];
            self::requireValidWhatsAppWorkflowCondition(is_array($aliases) && count($aliases) > 0, 'Global commands are required');
            foreach ($aliases as $word) {
                self::requireValidWhatsAppWorkflowCondition(is_string($word) && trim($word) !== '' && strlen($word) <= 160, 'Invalid global command');
                $words[] = strtolower(trim($word));
            }
        }
        self::requireValidWhatsAppWorkflowCondition(count(array_unique($words)) === count($words), 'Global commands must not overlap');
        self::requireValidWhatsAppWorkflowCondition(is_array($b['messages'] ?? null) && count($b['messages']) <= 4000, 'Message catalogue is required');
        $copies = [];
        foreach ($b['messages'] as $m) {
            self::requireValidWhatsAppWorkflowCondition(self::isValidWhatsAppWorkflowIdentifier($m['id'] ?? null) && in_array($m['locale'] ?? '', $languages, true) && in_array($m['kind'] ?? '', ['text', 'buttons', 'list'], true) && is_string($m['body'] ?? null) && trim($m['body']) !== '', 'Invalid message');
            $key = $m['id'] . ':' . $m['locale'];
            self::requireValidWhatsAppWorkflowCondition(!isset($copies[$key]), 'Duplicate localized message');
            $copies[$key] = $m;
            self::requireValidWhatsAppWorkflowCondition(is_array($m['labels'] ?? null) && is_array($m['variables'] ?? null) && is_array($m['fact_ids'] ?? null), 'Message labels, variables and fact references are required');
            foreach ($m['fact_ids'] as $id) {
                self::requireValidWhatsAppWorkflowCondition(isset($facts[$id]), 'Unknown message fact');
            }
            $labels = array_values($m['labels']);
            $max = $m['kind'] === 'buttons' ? 3 : ($m['kind'] === 'list' ? 10 : 0);
            self::requireValidWhatsAppWorkflowCondition(count($labels) <= $max && ($m['kind'] === 'text' || count($labels) > 0) && count(array_unique($labels)) === count($labels), 'Use up to 3 buttons or 10 unique list options');
            foreach ($labels as $label) {
                self::requireValidWhatsAppWorkflowCondition(is_string($label) && trim($label) !== '' && self::countUnicodeCharacters($label) <= ($m['kind'] === 'buttons' ? 20 : 24) && !str_contains($label, '{{'), 'Invalid choice label');
            }
            if ($m['kind'] === 'list') {
                self::requireValidWhatsAppWorkflowCondition(is_string($m['list_button'] ?? null) && trim($m['list_button']) !== '' && self::countUnicodeCharacters($m['list_button']) <= 20, 'List opener must be 1–20 characters');
            }
            $expanded = $m['body'];
            $vars = [];
            foreach ($m['variables'] as $v) {
                self::requireValidWhatsAppWorkflowCondition(is_string($v['name'] ?? null) && (bool) preg_match('/^[a-z][a-z0-9_]{0,79}$/D', $v['name']) && !isset($vars[$v['name']]) && is_int($v['max_length'] ?? null) && $v['max_length'] >= 1 && $v['max_length'] <= 500 && ($v['sensitive'] ?? true) === false, 'Variables need safe bounds');
                $vars[$v['name']] = true;
                self::requireValidWhatsAppWorkflowCondition(in_array($v['source'] ?? '', ['fact', 'runtime'], true), 'Unknown variable source');
                if ($v['source'] === 'fact') {
                    self::requireValidWhatsAppWorkflowCondition(isset($facts[$v['fact_id'] ?? '']) && self::countUnicodeCharacters($facts[$v['fact_id']]['text']) <= $v['max_length'], 'Fact variable missing or exceeds its bound');
                } else {
                    self::requireValidWhatsAppWorkflowCondition(is_string($v['runtime_key'] ?? null) && (bool) preg_match('/^[a-z][a-z0-9_.]{0,99}$/D', $v['runtime_key']), 'Runtime variables need an explicit field');
                }
                $pattern = '/\{\{\s*' . preg_quote($v['name'], '/') . '\s*\}\}/';
                self::requireValidWhatsAppWorkflowCondition((bool) preg_match($pattern, $m['body']), 'Unused variable');
                $expanded = preg_replace($pattern, str_repeat('x', $v['max_length']), $expanded);
            }
            self::requireValidWhatsAppWorkflowCondition(!preg_match('/[{}]/', $expanded) && self::countUnicodeCharacters($expanded) <= ($m['kind'] === 'text' ? 4096 : 1024), 'Undeclared variable or expanded message exceeds WhatsApp limit');
        }
        foreach ($g['nodes'] as $n) {
            self::requireValidWhatsAppWorkflowCondition(in_array($n['type'] ?? '', ['message', 'menu', 'input', 'lookup', 'decision', 'handoff', 'end'], true), 'Unsupported step type');
            foreach (self::listWhatsAppWorkflowStepDestinations($n) as $edge) {
                $ref($edge);
            }
            if (in_array($n['type'], ['message', 'menu', 'input', 'handoff', 'end'], true)) {
                foreach ($languages as $locale) {
                    $m = $copies[($n['message_id'] ?? '') . ':' . $locale] ?? null;
                    self::requireValidWhatsAppWorkflowCondition($m !== null, 'Missing message translation');
                    if ($n['type'] === 'handoff') {
                        foreach ($m['variables'] as $v) {
                            self::requireValidWhatsAppWorkflowCondition($v['source'] === 'fact', 'Human handoff copy must be literal text or confirmed company facts');
                        }
                    } $options = array_column($n['options'] ?? [], 'id');
                    $keys = array_keys($m['labels']);
                    sort($options);
                    sort($keys);
                    self::requireValidWhatsAppWorkflowCondition($options === $keys && (($n['type'] === 'menu') === ($m['kind'] !== 'text')), 'Step choices and message do not match');
                }
            }
            if (in_array($n['type'], ['message', 'input'], true)) {
                $ref($n['next'] ?? null);
            }
            if ($n['type'] === 'menu') {
                self::requireValidWhatsAppWorkflowCondition(is_array($n['options'] ?? null) && count($n['options']) > 0, 'Menu options required');
                $ids = [];
                foreach ($n['options'] as $o) {
                    self::requireValidWhatsAppWorkflowCondition(self::isValidWhatsAppWorkflowIdentifier($o['id'] ?? null) && !in_array($o['id'], $ids, true), 'Invalid menu choice');
                    $ids[] = $o['id'];
                }
            }
            if ($n['type'] === 'input') {
                $c = $n['capture'] ?? [];
                self::requireValidWhatsAppWorkflowCondition(self::isValidWhatsAppWorkflowIdentifier($c['field'] ?? null) && in_array($c['validation'] ?? '', ['reference', 'short_text'], true) && is_int($c['max_length'] ?? null) && $c['max_length'] >= 1 && $c['max_length'] <= 500 && is_int($n['max_attempts'] ?? null) && $n['max_attempts'] >= 1 && $n['max_attempts'] <= 5, 'Inputs require bounded validation and retries');
                $ref($n['outcomes']['invalid'] ?? null);
                $ref($n['outcomes']['exhausted'] ?? null);
            }
            if (in_array($n['type'], ['lookup', 'decision'], true)) {
                $ref($n['outcomes']['unavailable'] ?? null);
                if ($n['type'] === 'lookup') {
                    $ref($n['outcomes']['error'] ?? null);
                }
            }
            if (in_array($n['type'], ['handoff', 'end'], true)) {
                self::requireValidWhatsAppWorkflowCondition(!isset($n['next'], $n['options']) && empty($n['next']) && empty($n['options']) && empty($n['outcomes']), 'Terminal steps cannot have outgoing edges');
            }
        }
        $seen = [];
        $visit = function (string $id) use (&$visit, &$seen, $nodes): void {
            if (isset($seen[$id])) {
                return;
            } $seen[$id] = true;
            foreach (self::listWhatsAppWorkflowStepDestinations($nodes[$id]) as $to) {
                $visit($to);
            }
        };
        foreach (array_merge([$g['entry']], array_values($g['handlers'])) as $id) {
            $visit($id);
        } self::requireValidWhatsAppWorkflowCondition(count($seen) === count($nodes), 'Remove unreachable steps');
        $colors = [];
        $auto = function (string $id) use (&$auto, &$colors, $nodes): void {
            $n = $nodes[$id];
            if (!in_array($n['type'], ['message', 'lookup', 'decision'], true)) {
                return;
            } self::requireValidWhatsAppWorkflowCondition(($colors[$id] ?? 0) !== 1, 'Automatic workflow cycle');
            if (($colors[$id] ?? 0) === 2) {
                return;
            } $colors[$id] = 1;
            foreach (self::listWhatsAppWorkflowStepDestinations($n) as $to) {
                $auto($to);
            } $colors[$id] = 2;
        };
        foreach ($nodes as $id => $n) {
            $auto($id);
            $queue = [$id];
            $visited = [];
            $escape = false;
            while ($queue) {
                $next = array_shift($queue);
                if (isset($visited[$next])) {
                    continue;
                } $visited[$next] = true;
                if (in_array($nodes[$next]['type'], ['handoff', 'end'], true)) {
                    $escape = true;
                } $queue = array_merge($queue, self::listWhatsAppWorkflowStepDestinations($nodes[$next]));
            } self::requireValidWhatsAppWorkflowCondition($escape, 'Step cannot reach closure or a person');
        }
        self::requireValidWhatsAppWorkflowCondition(is_array($b['templates'] ?? []), 'Invalid template catalogue');
        $b['templates'] ??= [];
        return $b;
    }

    public static function redactSensitiveWhatsAppCustomerText(mixed $text): string
    {
        $text = (string) $text;
        preg_match_all('/./us', $text, $characters);
        $text = implode('', array_slice($characters[0], 0, 4096));
        return preg_replace('/(password|passwd|otp|verification code|token)\s*[:=]\s*\S+/i', '$1: [redacted]', preg_replace('/\b\d{12,19}\b/', '[redacted number]', $text));
    }

    public static function canSendWhatsAppCustomerServiceReply(array $c, ?int $now = null): bool
    {
        $now ??= self::getCurrentTimeInMilliseconds();
        return !empty($c['lastCustomerAt']) && $c['lastCustomerAt'] <= $now + 60000 && $now - $c['lastCustomerAt'] < 86400000 && $c['status'] !== 'suppressed';
    }

    private static function renderWhatsAppChatbotMessage(array $bundle, array $node, string $locale): array
    {
        $m = null;
        foreach ($bundle['messages'] as $copy) {
            if ($copy['id'] === $node['message_id'] && $copy['locale'] === $locale) {
                $m = $copy;
                break;
            }
        } self::requireValidWhatsAppWorkflowCondition($m !== null, 'Message translation missing');
        $vars = array_column($m['variables'], null, 'name');
        $facts = array_column($bundle['profile']['facts'], null, 'id');
        $m['body'] = preg_replace_callback('/\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/', static function ($match) use ($vars, $facts): string {
            $v = $vars[$match[1]];
            $value = $v['source'] === 'fact' ? ($facts[$v['fact_id']]['text'] ?? null) : null;
            self::requireValidWhatsAppWorkflowCondition(is_string($value) && self::countUnicodeCharacters($value) <= $v['max_length'], 'Required verified value missing');
            return $value;
        }, $m['body']);
        return $m;
    }

    public static function buildWhatsAppCloudApiMessagePayload(array $message, string $recipient, string $token = ''): array
    {
        $bsuid = (bool) preg_match('/^[A-Z]{2}\.[A-Za-z0-9]{1,128}$/D', $recipient);
        self::requireValidWhatsAppWorkflowCondition($bsuid || (bool) preg_match('/^\d{5,20}$/D', $recipient), 'Invalid WhatsApp recipient');
        $base = ['messaging_product' => 'whatsapp', 'recipient_type' => 'individual', $bsuid ? 'recipient' : 'to' => $recipient];
        if ($message['kind'] === 'text') {
            return $base + ['type' => 'text', 'text' => ['body' => $message['body'], 'preview_url' => false]];
        }
        $choices = [];
        $i = 0;
        foreach ($message['labels'] as $title) {
            $choices[] = ['id' => $token . ':' . $i++, 'title' => $title];
        }
        $action = $message['kind'] === 'buttons' ? ['buttons' => array_map(static fn ($reply) => ['type' => 'reply', 'reply' => $reply], $choices)] : ['button' => $message['list_button'], 'sections' => [['rows' => $choices]]];
        return $base + ['type' => 'interactive', 'interactive' => ['type' => $message['kind'] === 'buttons' ? 'button' : 'list', 'body' => ['text' => $message['body']], 'action' => $action]];
    }

    public static function advanceWhatsAppChatbotConversation(array $bundle, ?array $previous, array $event, string $revision, string $token, ?int $now = null): array
    {
        $now ??= self::getCurrentTimeInMilliseconds();
        $g = $bundle['graph'];
        $stopCommand = $event['kind'] === 'text' && in_array(strtolower(trim($event['text'] ?? '')), array_map(static fn ($word) => strtolower(trim($word)), $g['keywords']['stop']), true);
        if ($previous && $event['timestamp'] < $previous['lastProcessedAt'] && !$stopCommand) {
            return ['conversation' => $previous, 'outgoing' => [], 'transitions' => []];
        } $priorCustomerAt = $previous['lastCustomerAt'] ?? 0;
        $priorProcessedAt = $previous['lastProcessedAt'] ?? 0;
        $nodes = array_column($g['nodes'], null, 'id');
        $priorEpoch = $previous['epoch'] ?? 0;
        $fresh = $previous === null || ($previous['status'] ?? '') === 'closed';
        if ($fresh) {
            $previous = null;
        }
        $c = $previous ?? ['node' => $g['entry'], 'status' => 'bot_active', 'locale' => $bundle['profile']['default_language'], 'attempts' => [], 'values' => [], 'epoch' => $priorEpoch, 'lastCustomerAt' => $priorCustomerAt, 'lastProcessedAt' => $priorProcessedAt, 'assignedTo' => '', 'resolution' => ''];
        $c['revision'] ??= $revision;
        $c['lastCustomerAt'] = max($c['lastCustomerAt'], $event['timestamp']);
        $outgoing = [];
        $transitions = [];
        $result = static fn () => ['conversation' => $c, 'outgoing' => $outgoing, 'transitions' => $transitions];
        $c['lastProcessedAt'] = max($c['lastProcessedAt'], $event['timestamp']);
        $command = null;
        $word = $event['kind'] === 'text' ? strtolower(trim($event['text'] ?? '')) : '';
        foreach ($g['keywords'] as $key => $aliases) {
            foreach ($aliases as $alias) {
                if (strtolower(trim($alias)) === $word) {
                    $command = $key;
                    break 2;
                }
            }
        }
        if ($command === 'stop') {
            $c['status'] = 'suppressed';
            $c['epoch']++;
            $c['resolution'] = 'opted_out';
            return ['conversation' => $c, 'outgoing' => [], 'transitions' => ['opted_out']];
        }
        if (in_array($c['status'], ['suppressed', 'human_active', 'waiting_for_human'], true)) {
            return ['conversation' => $c, 'outgoing' => [], 'transitions' => []];
        }
        if (!self::canSendWhatsAppCustomerServiceReply($c, $now)) {
            $c['status'] = 'closed';
            return ['conversation' => $c, 'outgoing' => [], 'transitions' => ['expired']];
        }
        $c['epoch']++;
        $c['status'] = 'bot_active';
        if ($command) {
            $c['node'] = $g['handlers'][$command];
        } elseif ($fresh || ($previous['status'] ?? '') === 'closed') {
            $c['node'] = $g['entry'];
        } else {
            $n = $nodes[$c['node']];
            if ($event['kind'] === 'choice' && $n['type'] === 'menu') {
                $match = [];
                $valid = preg_match('/^([^:]+):(\d+)$/D', $event['choice'] ?? '', $match);
                $index = $valid ? (int) $match[2] : -1;
                $c['node'] = $valid && $match[1] === ($c['choiceToken'] ?? '') && isset($n['options'][$index]) ? $n['options'][$index]['to'] : $g['handlers']['unknown'];
            } elseif ($event['kind'] === 'text' && $n['type'] === 'input') {
                $value = trim($event['text'] ?? '');
                $capture = $n['capture'];
                $valid = self::countUnicodeCharacters($value) > 0 && self::countUnicodeCharacters($value) <= $capture['max_length'] && ($capture['validation'] !== 'reference' || preg_match('/^[a-zA-Z0-9_-]+$/D', $value));
                if ($valid) {
                    $c['values'][$capture['field']] = self::redactSensitiveWhatsAppCustomerText($value);
                    $c['node'] = $n['next'];
                } else {
                    $c['attempts'][$n['id']] = ($c['attempts'][$n['id']] ?? 0) + 1;
                    $c['node'] = $c['attempts'][$n['id']] >= $n['max_attempts'] ? $n['outcomes']['exhausted'] : $n['outcomes']['invalid'];
                }
            } else {
                $c['node'] = $g['handlers'][$event['kind'] === 'unsupported' ? 'unsupported' : 'unknown'];
            }
        }
        for ($i = 0; $i < $g['max_auto_steps']; $i++) {
            $n = $nodes[$c['node']];
            $transitions[] = $n['id'];
            if (in_array($n['type'], ['lookup', 'decision'], true)) {
                $c['node'] = $n['outcomes']['unavailable'];
                continue;
            }
            try {
                $message = self::renderWhatsAppChatbotMessage($bundle, $n, $c['locale']);
            } catch (\Throwable $error) {
                if ($c['node'] === $g['handlers']['human']) {
                    throw $error;
                } $c['node'] = $g['handlers']['human'];
                continue;
            }
            if (isset($n['options'])) {
                $ordered = [];
                foreach ($n['options'] as $option) {
                    $ordered[$option['id']] = $message['labels'][$option['id']];
                } $message['labels'] = $ordered;
            }
            $c['choiceToken'] = $token . '_' . $i;
            $outgoing[] = ['node' => $n['id'], 'body' => $message['body'], 'payload' => self::buildWhatsAppCloudApiMessagePayload($message, $event['contact'], $c['choiceToken']), 'epoch' => $c['epoch']];
            if ($n['type'] === 'message') {
                $c['node'] = $n['next'];
                continue;
            } if ($n['type'] === 'handoff') {
                $c['status'] = 'waiting_for_human';
            } if ($n['type'] === 'end') {
                $c['status'] = 'closed';
                $c['resolution'] = 'workflow_completed';
            }
            return ['conversation' => $c, 'outgoing' => $outgoing, 'transitions' => $transitions];
        } throw new \RuntimeException('Automatic step budget exceeded');
    }

    public static function parseMetaWhatsAppWebhookEvents(array $input, string $waba, string $phone, ?int $now = null): array
    {
        $now ??= self::getCurrentTimeInMilliseconds();
        self::requireValidWhatsAppWorkflowCondition(($input['object'] ?? '') === 'whatsapp_business_account' && is_array($input['entry'] ?? null), 'Invalid WhatsApp webhook');
        $result = [];
        foreach ($input['entry'] as $entry) {
            self::requireValidWhatsAppWorkflowCondition((string) $entry['id'] === $waba, 'Webhook account mismatch');
            foreach ($entry['changes'] ?? [] as $change) {
                if (($change['field'] ?? '') !== 'messages') {
                    continue;
                } $v = $change['value'];
                self::requireValidWhatsAppWorkflowCondition(($v['messaging_product'] ?? '') === 'whatsapp' && (string) ($v['metadata']['phone_number_id'] ?? '') === $phone, 'Webhook phone mismatch');
                foreach ($v['messages'] ?? [] as $m) {
                    $contact = $m['from_user_id'] ?? '';
                    if (!$contact) {
                        foreach ($v['contacts'] ?? [] as $person) {
                            if (($person['wa_id'] ?? '') === ($m['from'] ?? '') && !empty($person['user_id'])) {
                                $contact = $person['user_id'];
                                break;
                            }
                        }
                    } $contact = $contact ?: ($m['from'] ?? '');
                    self::requireValidWhatsAppWorkflowCondition(is_string($contact) && (preg_match('/^[A-Z]{2}\.[A-Za-z0-9]{1,128}$/D', $contact) || preg_match('/^\d{5,20}$/D', $contact)) && is_string($m['id'] ?? null) && strlen($m['id']) <= 300, 'Invalid message identity');
                    $timestamp = (int) ($m['timestamp'] ?? 0) * 1000;
                    self::requireValidWhatsAppWorkflowCondition($timestamp > 0 && $timestamp <= $now + 300000, 'Invalid message timestamp');
                    $choice = $m['interactive']['button_reply']['id'] ?? $m['interactive']['list_reply']['id'] ?? '';
                    $result[] = ['kind' => 'inbound', 'id' => $m['id'], 'account' => $waba . ':' . $phone, 'contact' => $contact, 'phone' => $m['from'] ?? '', 'userId' => $m['from_user_id'] ?? '', 'timestamp' => $timestamp, 'event' => ['kind' => $choice ? 'choice' : ($m['type'] === 'button' ? 'template_reply' : ($m['type'] === 'text' ? 'text' : 'unsupported')), 'choice' => substr($choice, 0, 200), 'text' => self::redactSensitiveWhatsAppCustomerText($m['text']['body'] ?? $m['button']['text'] ?? $m[$m['type']]['caption'] ?? '[' . $m['type'] . ']'), 'metadata' => ['providerType' => $m['type'],'mediaId' => substr((string)($m[$m['type']]['id'] ?? ''), 0, 200),'fileName' => self::redactSensitiveWhatsAppCustomerText($m[$m['type']]['filename'] ?? ''),'templateButtonPayload' => substr((string)($m['button']['payload'] ?? ''), 0, 200)], 'context' => $m['context']['id'] ?? '', 'contact' => $contact, 'timestamp' => $timestamp]];
                }
                foreach ($v['statuses'] ?? [] as $s) {
                    if (!in_array($s['status'] ?? '', ['sent', 'delivered', 'read', 'failed'], true) || !is_string($s['id'] ?? null)) {
                        continue;
                    } $result[] = ['kind' => 'status', 'id' => $s['id'] . ':' . $s['status'] . ':' . $s['timestamp'], 'providerId' => $s['id'], 'status' => $s['status'], 'timestamp' => (int) $s['timestamp'] * 1000, 'errorCode' => $s['errors'][0]['code'] ?? null];
                }
            }
        } self::requireValidWhatsAppWorkflowCondition(count($result) <= 1000, 'Webhook batch is too large');
        return $result;
    }

    public static function resolveWhatsAppMessageDeliveryStatus(string $current, string $incoming): string
    {
        if ($incoming === 'failed' && in_array($current, ['queued', 'sending', 'accepted', 'sent'], true)) {
            return 'failed';
        } $ranks = ['queued' => 0, 'sending' => 1, 'accepted' => 2, 'sent' => 3, 'failed' => 3, 'delivered' => 4, 'read' => 5, 'held' => 1, 'cancelled' => 6];
        return $current === 'cancelled' || ($ranks[$incoming] ?? -1) <= ($ranks[$current] ?? -1) ? $current : $incoming;
    }

    public static function resolveAuthoritativeWhatsAppOptionSelection(?array $bundle, ?array $previous, array $event): ?array
    {
        if (($event['kind'] ?? '') !== 'choice') {
            return null;
        }
        $node = null;
        foreach ($bundle['graph']['nodes'] ?? [] as $n) {
            if ($n['id'] === ($previous['node'] ?? '')) {
                $node = $n;
            }
        }
        $matched = preg_match('/^([^:]+):(\d+)$/D', $event['choice'] ?? '', $match);
        $option = $node && $node['type'] === 'menu' && $matched ? ($node['options'][(int)$match[2]] ?? null) : null;
        $accepted = $previous && $previous['status'] === 'bot_active' && $event['timestamp'] >= $previous['lastProcessedAt'] && $matched && $match[1] === ($previous['choiceToken'] ?? '') && $option;
        $copy = null;
        foreach ($bundle['messages'] ?? [] as $m) {
            if ($m['id'] === ($node['message_id'] ?? '') && $m['locale'] === ($previous['locale'] ?? '')) {
                $copy = $m;
            }
        }
        return ['wireId' => $event['choice'] ?? '', 'contextId' => $event['context'] ?? '', 'sourceNode' => $previous['node'] ?? '', 'revision' => $previous['revision'] ?? '', 'accepted' => (bool)$accepted, 'optionId' => $accepted ? $option['id'] : null, 'label' => $accepted ? self::redactSensitiveWhatsAppCustomerText($copy['labels'][$option['id']] ?? $option['id']) : 'Invalid or stale selection', 'destination' => $accepted ? $option['to'] : null];
    }

}
