<?php

declare(strict_types=1);

namespace Agency\Modules\WhatsAppAutomation;

/** Offline deterministic contract and conversation engine. No customer-time AI. */
/** Validate chatbot graphs and deterministically resolve prompts, choices, state transitions and Meta event payloads. */
final class WhatsAppChatbotWorkflowEngine
{

    /** Runtime profile whatsapp/2 (contracts/agency/whatsapp/runtime-profile.v2.json); parity with the JS engine is proven by conversation-vectors.json. */
    public const RUNTIME_PROFILE = 'whatsapp/2';

    public const KEYWORD_COMMANDS = ['menu', 'human', 'stop', 'opt_in'];

    public const RUNTIME_VARIABLE_KEYS = ['customer.first_name', 'store.name', 'order.number', 'order.status', 'order.fulfillment_status', 'order.tracking_url'];

    public const LOOKUP_OUTPUT_KEYS = ['order.number', 'order.status', 'order.fulfillment_status', 'order.tracking_url'];

    public const LOOKUPS = ['order_status' => ['outcomes' => ['found', 'not_found', 'error', 'unavailable'], 'inputs' => ['order_number', 'email'], 'required_inputs' => ['order_number'], 'outputs' => self::LOOKUP_OUTPUT_KEYS]];

    public const WEEK_DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

    public const DEFAULT_RUNTIME_SETTINGS = ['business_hours' => null, 'session_timeout_minutes' => 60, 'stop_confirmation' => '', 'start_keywords' => ['start'], 'order_lookup_enabled' => false, 'store_name' => ''];

    public static function normalizeWhatsAppCommandWord(mixed $word): string
    {
        $word = self::trimText((string) ($word ?? ''));
        return function_exists('mb_strtolower') ? mb_strtolower($word, 'UTF-8') : strtolower($word);
    }

    private static function trimText(string $text): string
    {
        return (string) preg_replace('/^[\s\x{A0}\x{FEFF}\x{2028}\x{2029}]+|[\s\x{A0}\x{FEFF}\x{2028}\x{2029}]+$/u', '', $text);
    }

    private static function isPlainObject(mixed $value): bool
    {
        return is_array($value) && ($value === [] || !array_is_list($value));
    }

    private static function validateWhatsAppBundleMetadata(mixed $meta): void
    {
        $ok = self::isPlainObject($meta) && !array_diff(array_keys($meta), ['tenant', 'package_revision', 'agent', 'generated_at', 'runtime_profile'])
            && (!array_key_exists('tenant', $meta) || (is_string($meta['tenant']) && strlen($meta['tenant']) <= 200))
            && (!array_key_exists('package_revision', $meta) || (is_string($meta['package_revision']) && preg_match('/^sha256:[a-f0-9]{64}$/D', $meta['package_revision'])))
            && (!array_key_exists('agent', $meta) || (self::isPlainObject($meta['agent']) && is_string($meta['agent']['name'] ?? null) && strlen($meta['agent']['name']) <= 80 && is_string($meta['agent']['version'] ?? null) && strlen($meta['agent']['version']) <= 40))
            && (!array_key_exists('generated_at', $meta) || (is_string($meta['generated_at']) && strlen($meta['generated_at']) <= 40))
            && (!array_key_exists('runtime_profile', $meta) || in_array($meta['runtime_profile'], ['whatsapp/1', 'whatsapp/2'], true));
        self::requireValidWhatsAppWorkflowCondition($ok, 'Invalid bundle metadata');
    }

    private static function isValidClockTime(mixed $time): bool
    {
        return is_string($time) && (bool) preg_match('/^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/D', $time);
    }

    private static function isValidTimeZone(mixed $zone): bool
    {
        if (!is_string($zone) || $zone === '' || strlen($zone) > 64) {
            return false;
        }
        foreach (\DateTimeZone::listIdentifiers(\DateTimeZone::ALL_WITH_BC) as $known) {
            if (strcasecmp($known, $zone) === 0) {
                return true;
            }
        }
        return false;
    }

    /** Validate client-entered runtime settings; missing fields take profile defaults. */
    public static function normalizeWhatsAppRuntimeSettings(?array $input = []): array
    {
        $s = array_merge(self::DEFAULT_RUNTIME_SETTINGS, $input ?? []);
        $hours = $s['business_hours'];
        $ok = $hours === null;
        if (!$ok && is_array($hours) && self::isValidTimeZone($hours['timezone'] ?? null) && is_array($hours['weekly'] ?? null)) {
            $ok = true;
            foreach ($hours['weekly'] as $day => $ranges) {
                $ok = $ok && in_array($day, self::WEEK_DAYS, true) && is_array($ranges) && array_is_list($ranges) && count($ranges) <= 3;
                foreach ($ok ? $ranges : [] as $r) {
                    $ok = $ok && is_array($r) && array_is_list($r) && count($r) === 2 && self::isValidClockTime($r[0]) && self::isValidClockTime($r[1]) && strcmp($r[0], $r[1]) < 0;
                }
            }
        }
        self::requireValidWhatsAppWorkflowCondition($ok, 'Business hours need an IANA timezone and same-day HH:MM ranges');
        $timeout = $s['session_timeout_minutes'];
        self::requireValidWhatsAppWorkflowCondition(is_int($timeout) && ($timeout === 0 || ($timeout >= 5 && $timeout <= 1380)), 'Session timeout must be 0 (off) or 5–1380 minutes');
        self::requireValidWhatsAppWorkflowCondition(is_string($s['stop_confirmation']) && self::countUnicodeCharacters($s['stop_confirmation']) <= 1024 && !preg_match('/[{}]/', $s['stop_confirmation']), 'STOP confirmation must be plain text up to 1024 characters');
        $start = $s['start_keywords'];
        $ok = is_array($start) && array_is_list($start) && count($start) >= 1 && count($start) <= 10;
        foreach ($ok ? $start : [] as $word) {
            $ok = $ok && is_string($word) && self::trimText($word) !== '' && self::countUnicodeCharacters($word) <= 40;
        }
        self::requireValidWhatsAppWorkflowCondition($ok, 'Add 1–10 START keywords of up to 40 characters');
        self::requireValidWhatsAppWorkflowCondition(is_bool($s['order_lookup_enabled']), 'Order lookup must be on or off');
        self::requireValidWhatsAppWorkflowCondition(is_string($s['store_name']) && self::countUnicodeCharacters($s['store_name']) <= 100, 'Store name must be up to 100 characters');
        $weekly = [];
        if ($hours !== null) {
            foreach (self::WEEK_DAYS as $day) {
                if (array_key_exists($day, $hours['weekly'])) {
                    $weekly[$day] = array_map(static fn ($r) => [$r[0], $r[1]], $hours['weekly'][$day]);
                }
            }
        }
        return [
            'business_hours' => $hours === null ? null : ['timezone' => $hours['timezone'], 'weekly' => $weekly],
            'session_timeout_minutes' => $timeout,
            'stop_confirmation' => self::trimText($s['stop_confirmation']),
            'start_keywords' => array_map(static fn ($w) => self::trimText($w), $start),
            'order_lookup_enabled' => $s['order_lookup_enabled'],
            'store_name' => self::trimText($s['store_name']),
        ];
    }

    /** True when $now (ms) falls inside a configured weekly range in the business timezone. No hours means always open. */
    public static function isWithinWhatsAppBusinessHours(?array $hours, ?int $now = null): bool
    {
        if (!$hours) {
            return true;
        }
        $now ??= self::getCurrentTimeInMilliseconds();
        $local = (new \DateTimeImmutable('@' . intdiv($now, 1000)))->setTimezone(new \DateTimeZone($hours['timezone']));
        $day = strtolower($local->format('D'));
        $time = $local->format('H:i');
        foreach ($hours['weekly'][$day] ?? [] as $range) {
            if (strcmp($range[0], $time) <= 0 && strcmp($time, $range[1]) < 0) {
                return true;
            }
        }
        return false;
    }

    /** Map a WhatsApp/profile locale such as hi_IN or en-GB onto a bundle language. */
    public static function resolveSupportedWhatsAppLocale(array $languages, mixed $candidate): ?string
    {
        if (!is_string($candidate) || self::trimText($candidate) === '') {
            return null;
        }
        $norm = static fn (string $l): string => str_replace('-', '_', strtolower($l));
        $wanted = $norm(self::trimText($candidate));
        foreach ($languages as $language) {
            if ($norm($language) === $wanted) {
                return $language;
            }
        }
        $primary = explode('_', $wanted)[0];
        foreach ($languages as $language) {
            if (explode('_', $norm($language))[0] === $primary) {
                return $language;
            }
        }
        return null;
    }

    /** Keep only a safe first name from a provider profile name. */
    public static function sanitizeWhatsAppCustomerFirstName(mixed $name): string
    {
        $first = preg_split('/\s+/u', self::trimText((string) ($name ?? '')))[0] ?? '';
        $first = (string) preg_replace("/[^\\p{L}\\p{M}'-]/u", '', $first);
        preg_match_all('/./us', $first, $characters);
        return implode('', array_slice($characters[0], 0, 40));
    }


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
        } return in_array($key, ['labels', 'attempts', 'values', 'vars', 'inputs'], true) ? (object) $value : $value;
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
            self::requireValidWhatsAppWorkflowCondition(self::isValidWhatsAppWorkflowIdentifier($fact['id'] ?? null) && !isset($facts[$fact['id']]) && is_string($fact['text'] ?? null) && trim($fact['text']) !== '' && self::countUnicodeCharacters($fact['text']) <= 4000 && ($fact['status'] ?? '') === 'confirmed', 'Runtime facts must be unique confirmed text');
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
        self::requireValidWhatsAppWorkflowCondition(is_array($g['keywords'] ?? null) && !array_diff(array_keys($g['keywords']), self::KEYWORD_COMMANDS), 'Global commands are menu, human, stop and optional opt_in');
        foreach (self::KEYWORD_COMMANDS as $key) {
            if ($key === 'opt_in' && !array_key_exists('opt_in', $g['keywords'])) {
                continue;
            }
            $aliases = $g['keywords'][$key] ?? null;
            self::requireValidWhatsAppWorkflowCondition(is_array($aliases) && array_is_list($aliases) && count($aliases) > 0 && count($aliases) <= 20, 'Add ' . $key . ' command aliases');
            foreach ($aliases as $word) {
                self::requireValidWhatsAppWorkflowCondition(is_string($word) && trim($word) !== '' && self::countUnicodeCharacters($word) <= 40, 'Add ' . $key . ' command aliases');
                $words[] = self::normalizeWhatsAppCommandWord($word);
            }
        }
        self::requireValidWhatsAppWorkflowCondition(count(array_unique($words)) === count($words), 'Global commands must not overlap');
        if (array_key_exists('meta', $b)) {
            self::validateWhatsAppBundleMetadata($b['meta']);
        }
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
                    self::requireValidWhatsAppWorkflowCondition(self::isValidWhatsAppWorkflowIdentifier($o['id'] ?? null) && !in_array($o['id'], $ids, true) && (!array_key_exists('locale', $o) || in_array($o['locale'], $languages, true)), 'Invalid menu choice');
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
            if ($n['type'] === 'lookup' && array_key_exists('lookup', $n)) {
                $spec = is_string($n['lookup']) ? (self::LOOKUPS[$n['lookup']] ?? null) : null;
                self::requireValidWhatsAppWorkflowCondition($spec !== null, 'Step uses an unsupported lookup');
                foreach ($spec['outcomes'] as $outcome) {
                    $ref($n['outcomes'][$outcome] ?? null);
                }
                $inputs = $n['inputs'] ?? null;
                $ok = is_array($inputs) && ($inputs === [] || !array_is_list($inputs)) && !array_diff(array_keys($inputs), $spec['inputs']);
                foreach ($spec['required_inputs'] as $required) {
                    $ok = $ok && array_key_exists($required, $inputs);
                }
                foreach ($ok ? $inputs : [] as $field) {
                    $captured = false;
                    foreach ($g['nodes'] as $x) {
                        if (($x['type'] ?? '') === 'input' && ($x['capture']['field'] ?? null) === $field) {
                            $captured = true;
                        }
                    }
                    $ok = $ok && self::isValidWhatsAppWorkflowIdentifier($field) && $captured;
                }
                self::requireValidWhatsAppWorkflowCondition($ok, 'Lookup inputs must name captured input fields');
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

    public static function renderWhatsAppChatbotMessage(array $bundle, array $node, string $locale, array $values = []): array
    {
        $m = null;
        foreach ($bundle['messages'] as $copy) {
            if ($copy['id'] === ($node['message_id'] ?? null) && $copy['locale'] === $locale) {
                $m = $copy;
                break;
            }
        } self::requireValidWhatsAppWorkflowCondition($m !== null, 'Message translation missing');
        $vars = array_column($m['variables'], null, 'name');
        $facts = array_column($bundle['profile']['facts'], null, 'id');
        $m['body'] = preg_replace_callback('/\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/', static function ($match) use ($vars, $facts, $values): string {
            $v = $vars[$match[1]];
            $value = $v['source'] === 'fact' ? ($facts[$v['fact_id']]['text'] ?? null) : ($values[$v['runtime_key']] ?? null);
            self::requireValidWhatsAppWorkflowCondition(is_string($value) && self::countUnicodeCharacters($value) <= $v['max_length'], 'Required verified value missing: ' . $match[1]);
            return $value;
        }, $m['body']);
        return $m;
    }

    /** Values available to runtime message variables. Captured customer input is never rendered. */
    public static function buildWhatsAppRuntimeVariableValues(array $bundle, ?array $conversation, array $settings, array $context = []): array
    {
        $values = [];
        $store = ($settings['store_name'] ?? '') ?: ($bundle['profile']['name'] ?? '');
        if (is_string($store) && self::trimText($store) !== '') {
            $values['store.name'] = self::trimText($store);
        }
        $first = self::sanitizeWhatsAppCustomerFirstName($context['customer_first_name'] ?? '');
        if ($first !== '') {
            $values['customer.first_name'] = $first;
        }
        foreach (self::LOOKUP_OUTPUT_KEYS as $key) {
            $v = $conversation['vars'][$key] ?? null;
            if (is_string($v) && $v !== '') {
                $values[$key] = $v;
            }
        }
        return $values;
    }

    public static function sanitizeWhatsAppLookupOutputs(mixed $values): array
    {
        $result = [];
        foreach (self::LOOKUP_OUTPUT_KEYS as $key) {
            $v = is_array($values) ? ($values[$key] ?? null) : null;
            if (is_string($v) && self::trimText($v) !== '') {
                preg_match_all('/./us', self::redactSensitiveWhatsAppCustomerText(self::trimText($v)), $characters);
                $result[$key] = implode('', array_slice($characters[0], 0, 500));
            }
        }
        return $result;
    }

    public static function findWhatsAppCommand(array $bundle, array $settings, string $word): ?string
    {
        if ($word === '') {
            return null;
        }
        $k = $bundle['graph']['keywords'];
        $matches = static fn (array $aliases): bool => in_array($word, array_map([self::class, 'normalizeWhatsAppCommandWord'], $aliases), true);
        if ($matches($k['stop'])) {
            return 'stop';
        }
        foreach (['menu', 'human'] as $command) {
            if ($matches($k[$command])) {
                return $command;
            }
        }
        return $matches(array_merge($settings['start_keywords'], $k['opt_in'] ?? [])) ? 'start' : null;
    }

    public static function matchWhatsAppMenuTextReply(array $bundle, array $node, string $locale, string $word): ?array
    {
        if ($word === '') {
            return null;
        }
        if (preg_match('/^\d{1,2}$/D', $word)) {
            return $node['options'][((int) $word) - 1] ?? null;
        }
        $copy = null;
        foreach ($bundle['messages'] as $m) {
            if ($m['id'] === ($node['message_id'] ?? null) && $m['locale'] === $locale) {
                $copy = $m;
                break;
            }
        }
        foreach ($node['options'] as $option) {
            if (self::normalizeWhatsAppCommandWord($copy['labels'][$option['id']] ?? '') === $word) {
                return $option;
            }
        }
        return null;
    }

    public static function startWhatsAppChatbotSession(array $bundle, ?array $previous, array $context): array
    {
        $languages = $bundle['profile']['languages'];
        $keep = ($previous['localeSource'] ?? null) === 'customer' && in_array($previous['locale'] ?? null, $languages, true);
        $profileLocale = self::resolveSupportedWhatsAppLocale($languages, $context['locale'] ?? null);
        return [
            'node' => $bundle['graph']['entry'],
            'status' => 'bot_active',
            'locale' => $keep ? $previous['locale'] : ($profileLocale ?? $bundle['profile']['default_language']),
            'localeSource' => $keep ? 'customer' : ($profileLocale !== null ? 'profile' : 'default'),
            'attempts' => [],
            'values' => [],
            'vars' => [],
            'epoch' => $previous['epoch'] ?? 0,
            'lastCustomerAt' => $previous['lastCustomerAt'] ?? 0,
            'lastProcessedAt' => $previous['lastProcessedAt'] ?? 0,
            'assignedTo' => '',
            'resolution' => '',
            'consent' => $previous['consent'] ?? null,
        ];
    }

    private static function consentEvidence(string $status, array $event, string $word): array
    {
        return ['status' => $status, 'at' => $event['timestamp'], 'source' => 'keyword', 'keyword' => $word];
    }

    /**
     * Advance one conversation by one customer event (or one lookup_result continuation).
     * When an available lookup is reached the result carries 'lookup'; the caller runs the
     * platform adapter and calls again with ['kind' => 'lookup_result', 'outcome' => ..., 'values' => ...].
     * $options: settings, context (customer_first_name, locale), lookups (['order_status' => bool]).
     */
    public static function advanceWhatsAppChatbotConversation(array $bundle, ?array $previous, array $event, string $revision, string $token, ?int $now = null, array $options = []): array
    {
        $t = new WhatsAppConversationTurn($bundle, $options, $token, $now ?? self::getCurrentTimeInMilliseconds(), (string) (($event['contact'] ?? '') ?: ($previous['contact'] ?? '')));
        $g = $bundle['graph'];
        if (($event['kind'] ?? '') === 'lookup_result') {
            $t->c = $previous;
            $pending = $t->c['pendingLookup'] ?? null;
            if ($t->c !== null) {
                unset($t->c['pendingLookup']);
            }
            if (!$pending || $t->c['status'] !== 'bot_active' || $pending['node'] !== $t->c['node']) {
                return $t->result();
            }
            $n = $t->nodes[$pending['node']];
            $outcome = in_array($event['outcome'] ?? null, ['found', 'not_found', 'error'], true) ? $event['outcome'] : 'error';
            if ($outcome === 'found') {
                $t->c['vars'] = array_merge($t->c['vars'] ?? [], self::sanitizeWhatsAppLookupOutputs($event['values'] ?? []));
            }
            $t->c['node'] = $n['outcomes'][$outcome] ?? $n['outcomes']['error'];
            return $t->result($t->run());
        }
        $word = ($event['kind'] ?? '') === 'text' ? self::normalizeWhatsAppCommandWord($event['text'] ?? '') : '';
        $command = self::findWhatsAppCommand($bundle, $t->settings, $word);
        if ($previous && $event['timestamp'] < $previous['lastProcessedAt'] && $command !== 'stop') {
            return ['conversation' => $previous, 'outgoing' => [], 'transitions' => []];
        }
        $fresh = $previous === null || ($previous['status'] ?? '') === 'closed';
        $priorCustomerAt = $previous['lastCustomerAt'] ?? 0;
        $t->c = $fresh ? self::startWhatsAppChatbotSession($bundle, $previous, $t->context) : $previous;
        unset($t->c['pendingLookup']);
        $t->c['revision'] ??= $revision;
        $t->c['lastCustomerAt'] = max($t->c['lastCustomerAt'], $priorCustomerAt, $event['timestamp']);
        $t->c['lastProcessedAt'] = max($t->c['lastProcessedAt'], $previous['lastProcessedAt'] ?? 0, $event['timestamp']);
        if ($command === 'stop') {
            $wasSuppressed = ($previous['status'] ?? null) === 'suppressed';
            $windowOpen = self::canSendWhatsAppCustomerServiceReply(array_merge($t->c, ['status' => 'bot_active']), $t->now);
            $t->c['status'] = 'suppressed';
            $t->c['epoch']++;
            $t->c['resolution'] = 'opted_out';
            $t->c['node'] = $g['handlers']['stop'];
            $t->c['consent'] = self::consentEvidence('opted_out', $event, $word);
            $t->transitions[] = 'opted_out';
            if (!$wasSuppressed && $windowOpen) {
                $stop = $t->nodes[$g['handlers']['stop']];
                $message = null;
                if ($t->settings['stop_confirmation'] !== '') {
                    $message = ['kind' => 'text', 'body' => $t->settings['stop_confirmation'], 'labels' => []];
                } else {
                    try {
                        $message = self::renderWhatsAppChatbotMessage($bundle, $stop, $t->c['locale'], $t->values());
                    } catch (\Throwable) {
                        $message = null;
                    }
                }
                if ($message !== null) {
                    $t->send($stop, $message, 'opt_out_confirmation');
                }
            }
            return $t->result();
        }
        $resubscribed = false;
        if ($t->c['status'] === 'suppressed') {
            if ($command !== 'start') {
                return $t->result();
            }
            $prior = $t->c;
            $t->c = array_merge(self::startWhatsAppChatbotSession($bundle, $prior, $t->context), ['lastCustomerAt' => $prior['lastCustomerAt'], 'lastProcessedAt' => $prior['lastProcessedAt'], 'revision' => $prior['revision'] ?? null]);
            $resubscribed = true;
        } elseif (in_array($t->c['status'], ['human_active', 'waiting_for_human'], true)) {
            return $t->result();
        }
        if (!self::canSendWhatsAppCustomerServiceReply($t->c, $t->now)) {
            $t->expire();
            return $t->result();
        }
        $t->c['epoch']++;
        $t->c['status'] = 'bot_active';
        if ($resubscribed || $command === 'start') {
            $t->c['consent'] = self::consentEvidence('opted_in', $event, $word);
            $t->transitions[] = 'opted_in';
            $t->c['node'] = $g['entry'];
            return $t->result($t->run());
        }
        $minutes = $t->settings['session_timeout_minutes'];
        if (!$fresh && !$command && $minutes > 0 && $priorCustomerAt > ($t->c['idleHandledAt'] ?? 0) && $event['timestamp'] - $priorCustomerAt > $minutes * 60000) {
            return $t->result($t->timeout($event['timestamp'], true));
        }
        if ($command) {
            $t->c['node'] = $g['handlers'][$command];
        } elseif ($fresh) {
            $t->c['node'] = $g['entry'];
        } else {
            $n = $t->nodes[$t->c['node']];
            $option = null;
            if ($event['kind'] === 'choice' && $n['type'] === 'menu') {
                $match = [];
                $valid = preg_match('/^([^:]+):(\d+)$/D', (string) ($event['choice'] ?? ''), $match);
                $option = $valid && $match[1] === ($t->c['choiceToken'] ?? null) ? ($n['options'][(int) $match[2]] ?? null) : null;
                if (!$option) {
                    $t->c['node'] = $g['handlers']['unknown'];
                }
            } elseif ($event['kind'] === 'text' && $n['type'] === 'menu') {
                $option = self::matchWhatsAppMenuTextReply($bundle, $n, $t->c['locale'], $word);
                if (!$option) {
                    $t->c['node'] = $g['handlers']['unknown'];
                }
            } elseif ($event['kind'] === 'text' && $n['type'] === 'input') {
                $value = self::trimText((string) ($event['text'] ?? ''));
                $capture = $n['capture'];
                $length = self::countUnicodeCharacters($value);
                $valid = $length > 0 && $length <= $capture['max_length'] && ($capture['validation'] !== 'reference' || preg_match('/^[a-zA-Z0-9_-]+$/D', $value));
                if ($valid) {
                    $t->c['values'][$capture['field']] = self::redactSensitiveWhatsAppCustomerText($value);
                    $t->c['node'] = $n['next'];
                } else {
                    $t->c['attempts'][$n['id']] = ($t->c['attempts'][$n['id']] ?? 0) + 1;
                    $t->c['node'] = $t->c['attempts'][$n['id']] >= $n['max_attempts'] ? $n['outcomes']['exhausted'] : $n['outcomes']['invalid'];
                }
            } else {
                $t->c['node'] = $g['handlers'][$event['kind'] === 'unsupported' ? 'unsupported' : 'unknown'];
            }
            if ($option) {
                if (isset($option['locale'])) {
                    $t->c['locale'] = $option['locale'];
                    $t->c['localeSource'] = 'customer';
                }
                $t->c['node'] = $option['to'];
            }
        }
        return $t->result($t->run());
    }

    /**
     * Scheduled sweep for one bot-owned conversation. Past the 24-hour window it closes at
     * handlers.expired without sending anything; past the inactivity timeout it runs handlers.timeout.
     * $options: token, now, settings, context, contact.
     */
    public static function expireIdleWhatsAppChatbotConversation(array $bundle, ?array $conversation, array $options = []): array
    {
        if (!$conversation || ($conversation['status'] ?? '') !== 'bot_active') {
            return ['conversation' => $conversation, 'outgoing' => [], 'transitions' => []];
        }
        $t = new WhatsAppConversationTurn($bundle, $options, (string) ($options['token'] ?? ''), $options['now'] ?? self::getCurrentTimeInMilliseconds(), (string) (($conversation['contact'] ?? '') ?: ($options['contact'] ?? '')));
        $t->c = $conversation;
        unset($t->c['pendingLookup']);
        if (!self::canSendWhatsAppCustomerServiceReply($t->c, $t->now)) {
            $t->expire();
            return $t->result();
        }
        $minutes = $t->settings['session_timeout_minutes'];
        if ($minutes === 0 || $t->c['lastCustomerAt'] <= ($t->c['idleHandledAt'] ?? 0) || $t->now - $t->c['lastCustomerAt'] <= $minutes * 60000) {
            return ['conversation' => $conversation, 'outgoing' => [], 'transitions' => []];
        }
        $t->c['epoch']++;
        return $t->result($t->timeout($t->now, false));
    }

    private static function findWhatsAppContactProfileName(array $contacts, string $from, string $contact): string
    {
        foreach ($contacts as $person) {
            if (($person['wa_id'] ?? null) === $from && isset($person['profile']['name'])) {
                return (string) $person['profile']['name'];
            }
        }
        foreach ($contacts as $person) {
            if (($person['user_id'] ?? null) === $contact && isset($person['profile']['name'])) {
                return (string) $person['profile']['name'];
            }
        }
        return '';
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
                    $result[] = ['kind' => 'inbound', 'id' => $m['id'], 'account' => $waba . ':' . $phone, 'contact' => $contact, 'phone' => $m['from'] ?? '', 'userId' => $m['from_user_id'] ?? '', 'timestamp' => $timestamp, 'event' => ['kind' => $choice ? 'choice' : ($m['type'] === 'button' ? 'template_reply' : ($m['type'] === 'text' ? 'text' : 'unsupported')), 'choice' => substr($choice, 0, 200), 'text' => self::redactSensitiveWhatsAppCustomerText($m['text']['body'] ?? $m['button']['text'] ?? $m[$m['type']]['caption'] ?? '[' . $m['type'] . ']'), 'metadata' => ['providerType' => $m['type'],'mediaId' => substr((string)($m[$m['type']]['id'] ?? ''), 0, 200),'fileName' => self::redactSensitiveWhatsAppCustomerText($m[$m['type']]['filename'] ?? ''),'templateButtonPayload' => substr((string)($m['button']['payload'] ?? ''), 0, 200)], 'context' => $m['context']['id'] ?? '', 'contact' => $contact, 'timestamp' => $timestamp, 'profileName' => self::sanitizeWhatsAppCustomerFirstName(self::findWhatsAppContactProfileName($v['contacts'] ?? [], (string) ($m['from'] ?? ''), $contact))]];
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

/** One engine turn: automatic steps, outgoing prompts and transitions. Internal to the engine. */
final class WhatsAppConversationTurn
{
    public array $settings;

    public array $context;

    public array $lookups;

    public array $nodes;

    public ?array $c = null;

    public array $outgoing = [];

    public array $transitions = [];

    private int $prompt = 0;

    public function __construct(public readonly array $bundle, array $options, public readonly string $token, public readonly int $now, public readonly string $contact)
    {
        $this->settings = WhatsAppChatbotWorkflowEngine::normalizeWhatsAppRuntimeSettings($options['settings'] ?? []);
        $this->context = $options['context'] ?? [];
        $this->lookups = $options['lookups'] ?? [];
        $this->nodes = array_column($bundle['graph']['nodes'], null, 'id');
    }

    public function result(array $extra = []): array
    {
        return array_merge(['conversation' => $this->c, 'outgoing' => $this->outgoing, 'transitions' => $this->transitions], $extra);
    }

    public function values(): array
    {
        return WhatsAppChatbotWorkflowEngine::buildWhatsAppRuntimeVariableValues($this->bundle, $this->c, $this->settings, $this->context);
    }

    public function send(array $n, array $message, ?string $purpose = null): void
    {
        if (isset($n['options'])) {
            $ordered = [];
            foreach ($n['options'] as $option) {
                $ordered[$option['id']] = $message['labels'][$option['id']];
            }
            $message['labels'] = $ordered;
        }
        $this->c['choiceToken'] = $this->token . '_' . $this->prompt++;
        $item = ['node' => $n['id'], 'body' => $message['body'], 'payload' => WhatsAppChatbotWorkflowEngine::buildWhatsAppCloudApiMessagePayload($message, $this->contact, $this->c['choiceToken']), 'epoch' => $this->c['epoch']];
        if ($purpose !== null) {
            $item['purpose'] = $purpose;
        }
        $this->outgoing[] = $item;
    }

    /** Follow automatic steps until the bot waits, ends, hands off or needs a lookup. */
    public function run(): array
    {
        $g = $this->bundle['graph'];
        for ($i = 0; $i < $g['max_auto_steps']; $i++) {
            $n = $this->nodes[$this->c['node']] ?? null;
            if ($n === null) {
                throw new \InvalidArgumentException('Conversation step missing');
            }
            $this->transitions[] = $n['id'];
            if ($n['type'] === 'decision') {
                $this->c['node'] = $n['outcomes']['unavailable'];
                continue;
            }
            if ($n['type'] === 'lookup') {
                if (isset($n['lookup']) && ($this->lookups[$n['lookup']] ?? false) === true) {
                    $inputs = [];
                    foreach ($n['inputs'] ?? [] as $name => $field) {
                        if (isset($this->c['values'][$field]) && $this->c['values'][$field] !== '') {
                            $inputs[$name] = $this->c['values'][$field];
                        }
                    }
                    $missing = false;
                    foreach (WhatsAppChatbotWorkflowEngine::LOOKUPS[$n['lookup']]['required_inputs'] as $required) {
                        $missing = $missing || !isset($inputs[$required]) || $inputs[$required] === '';
                    }
                    if ($missing) {
                        $this->c['node'] = $n['outcomes']['error'];
                        continue;
                    }
                    $this->c['pendingLookup'] = ['node' => $n['id'], 'lookup' => $n['lookup'], 'inputs' => $inputs];
                    return ['lookup' => $this->c['pendingLookup']];
                }
                $this->c['node'] = $n['outcomes']['unavailable'];
                continue;
            }
            if ($n['type'] === 'handoff' && $n['id'] !== $g['handlers']['after_hours'] && !WhatsAppChatbotWorkflowEngine::isWithinWhatsAppBusinessHours($this->settings['business_hours'], $this->now)) {
                $this->c['node'] = $g['handlers']['after_hours'];
                continue;
            }
            try {
                $message = WhatsAppChatbotWorkflowEngine::renderWhatsAppChatbotMessage($this->bundle, $n, $this->c['locale'], $this->values());
            } catch (\Throwable $error) {
                if ($this->c['node'] === $g['handlers']['human']) {
                    throw new \RuntimeException('Human support copy cannot be rendered');
                }
                $this->c['node'] = $g['handlers']['human'];
                continue;
            }
            $this->send($n, $message);
            if ($n['type'] === 'message') {
                $this->c['node'] = $n['next'];
                continue;
            }
            if ($n['type'] === 'handoff') {
                $this->c['status'] = 'waiting_for_human';
            }
            if ($n['type'] === 'end') {
                $this->c['status'] = 'closed';
                $this->c['resolution'] = 'workflow_completed';
            }
            return [];
        }
        throw new \RuntimeException('Automatic step budget exceeded');
    }

    /** Route an idle session through handlers.timeout; an ending timeout path restarts at entry when $restart. */
    public function timeout(int $at, bool $restart): array
    {
        $this->transitions[] = 'timeout';
        $this->c['values'] = [];
        $this->c['attempts'] = [];
        $this->c['vars'] = [];
        $this->c['idleHandledAt'] = $at;
        $this->c['node'] = $this->bundle['graph']['handlers']['timeout'];
        $paused = $this->run();
        if (!$restart || isset($paused['lookup']) || $this->c['status'] !== 'closed') {
            return $paused;
        }
        $prior = $this->c;
        $this->c = array_merge(WhatsAppChatbotWorkflowEngine::startWhatsAppChatbotSession($this->bundle, $prior, $this->context), ['epoch' => $prior['epoch'], 'lastCustomerAt' => $prior['lastCustomerAt'], 'lastProcessedAt' => $prior['lastProcessedAt'], 'revision' => $prior['revision'] ?? null, 'idleHandledAt' => $at, 'locale' => $prior['locale'], 'localeSource' => $prior['localeSource'] ?? 'default']);
        return $this->run();
    }

    public function expire(): void
    {
        $handlers = $this->bundle['graph']['handlers'];
        $this->c['status'] = 'closed';
        $this->c['node'] = $handlers['expired'];
        $this->c['resolution'] = 'window_expired';
        array_push($this->transitions, 'expired', $handlers['expired']);
    }
}
