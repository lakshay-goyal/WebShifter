<?php

declare(strict_types=1);

namespace Agency\Modules\WhatsAppEngine;

/**
 * Tier-neutral WhatsApp Cloud API primitives shared by the engine, the one-time chatbot and Premium:
 * clock, runtime settings, Meta webhook parsing, delivery status, redaction, the customer-service
 * window, message payloads and the STOP/START opt-out keywords used when no chatbot flow answers.
 */
final class WhatsAppMessagingPrimitives
{
    public const WEEK_DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

    public const DEFAULT_RUNTIME_SETTINGS = ['business_hours' => null, 'session_timeout_minutes' => 60, 'stop_confirmation' => '', 'start_keywords' => ['start'], 'order_lookup_enabled' => false, 'store_name' => ''];

    /** STOP words honoured when no published chatbot flow defines its own (Meta opt-out guidance). */
    public const DEFAULT_STOP_KEYWORDS = ['stop', 'unsubscribe'];

    public static function normalizeWhatsAppCommandWord(mixed $word): string
    {
        $word = self::trimText((string) ($word ?? ''));
        return function_exists('mb_strtolower') ? mb_strtolower($word, 'UTF-8') : strtolower($word);
    }

    public static function trimText(string $text): string
    {
        return (string) preg_replace('/^[\s\x{A0}\x{FEFF}\x{2028}\x{2029}]+|[\s\x{A0}\x{FEFF}\x{2028}\x{2029}]+$/u', '', $text);
    }

    public static function isValidClockTime(mixed $time): bool
    {
        return is_string($time) && (bool) preg_match('/^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/D', $time);
    }

    public static function isValidTimeZone(mixed $zone): bool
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

    /** Keep only a safe first name from a provider profile name. */
    public static function sanitizeWhatsAppCustomerFirstName(mixed $name): string
    {
        $first = preg_split('/\s+/u', self::trimText((string) ($name ?? '')))[0] ?? '';
        $first = (string) preg_replace("/[^\\p{L}\\p{M}'-]/u", '', $first);
        preg_match_all('/./us', $first, $characters);
        return implode('', array_slice($characters[0], 0, 40));
    }

    public static function requireValidWhatsAppWorkflowCondition(bool $condition, string $message): void
    {
        if (!$condition) {
            throw new \InvalidArgumentException($message);
        }
    }

    public static function getCurrentTimeInMilliseconds(): int
    {
        return (int) floor(microtime(true) * 1000);
    }

    public static function countUnicodeCharacters(string $text): int
    {
        return preg_match_all('/./us', $text);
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

    public static function findWhatsAppContactProfileName(array $contacts, string $from, string $contact): string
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

    /** 'stop', 'start' or null for one customer text, using the flow's STOP words or the defaults plus runtime START words. */
    public static function matchWhatsAppOptOutKeyword(array $settings, string $text, ?array $stopKeywords = null): ?string
    {
        $word = self::normalizeWhatsAppCommandWord($text);
        if ($word === '') {
            return null;
        }
        foreach ($stopKeywords ?? self::DEFAULT_STOP_KEYWORDS as $stop) {
            if (self::normalizeWhatsAppCommandWord($stop) === $word) {
                return 'stop';
            }
        }
        foreach ($settings['start_keywords'] ?? self::DEFAULT_RUNTIME_SETTINGS['start_keywords'] as $start) {
            if (self::normalizeWhatsAppCommandWord($start) === $word) {
                return 'start';
            }
        }
        return null;
    }
}
