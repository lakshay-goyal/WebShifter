<?php

declare(strict_types=1);

namespace Agency\Agents;

require_once __DIR__ . '/agent-event-store.php';

/**
 * Normalize and persist one agent_event. Recording never throws into the caller: a telemetry failure must not stop
 * a send, a webhook or a chatbot turn. Customer identifiers are hashed; raw email/phone never reach the table.
 */
final class AgentEventRecorder
{
    public const AGENTS = ['email', 'whatsapp', 'pinterest'];
    public const TYPES = [
        'sent', 'delivered', 'opened', 'clicked', 'bounced', 'complained', 'unsubscribed', 'expired', 'held',
        'conversation_started', 'message_in', 'message_out', 'node_entered', 'choice_selected', 'handoff',
        'fallback_hit', 'opt_out', 'opt_in', 'window_expired', 'resolved',
        'pin_published', 'pin_impression', 'pin_save', 'pin_click',
        'package_imported', 'package_published', 'agent_run_started', 'agent_run_finished',
        'worker_heartbeat', 'error', 'order_attributed',
    ];
    /** attrs keys that could carry personal data are dropped. */
    private const PII_KEYS = ['email', 'to', 'from', 'phone', 'contact', 'text', 'body', 'name', 'first_name', 'last_name', 'address', 'customer_email', 'wa_id'];

    private static ?AgentEventStore $store = null;
    /** @var list<array> rows rejected or failed, for diagnostics in the Health panel (bounded) */
    public static array $failures = [];

    public static function useStore(?AgentEventStore $store): void
    {
        self::$store = $store;
    }

    public static function store(): AgentEventStore
    {
        return self::$store ??= new WpdbAgentEventStore();
    }

    /** Shopify uses the shop domain; WordPress uses the home URL host (plus the blog id on multisite). */
    public static function tenant(): string
    {
        $host = function_exists('home_url') ? (string) parse_url((string) home_url('/'), PHP_URL_HOST) : '';
        $host = strtolower($host !== '' ? $host : 'localhost');
        if (function_exists('is_multisite') && is_multisite() && function_exists('get_current_blog_id')) {
            $host .= '#' . get_current_blog_id();
        }
        return substr($host, 0, 191);
    }

    /**
     * sha256(tenant + ':' + platform customer id or normalized email/phone). Accepts ['user' => id], ['email' => e],
     * ['phone' => p], a WP user id (int), an email string or any other string as a phone number. A signed-in
     * customer is always identified by the user id so email, chat and orders join on one ref.
     * Returns null when nothing usable is given.
     */
    public static function customerRef(mixed $who, ?string $tenant = null): ?string
    {
        $tenant ??= self::tenant();
        $key = null;
        if (is_int($who)) {
            $key = $who > 0 ? (string) $who : null;
        } elseif (is_array($who)) {
            if (!empty($who['user'])) {
                $key = (string) (int) $who['user'];
            } elseif (!empty($who['email'])) {
                $key = self::normalizeEmail((string) $who['email']);
            } elseif (!empty($who['phone'])) {
                $key = self::normalizePhone((string) $who['phone']);
            }
        } elseif (is_string($who) && str_contains($who, '@')) {
            $key = self::normalizeEmail($who);
        } elseif (is_string($who) && $who !== '') {
            $key = self::normalizePhone($who);
        }
        return $key ? hash('sha256', $tenant . ':' . $key) : null;
    }

    public static function normalizeEmail(string $email): ?string
    {
        $email = strtolower(trim($email));
        return filter_var($email, FILTER_VALIDATE_EMAIL) ? $email : null;
    }

    /** E.164-ish: "+" and the digits. At least seven digits. */
    public static function normalizePhone(string $phone): ?string
    {
        $digits = preg_replace('/\D+/', '', $phone);
        return strlen((string) $digits) >= 7 && strlen((string) $digits) <= 20 ? '+' . $digits : null;
    }

    public static function toSqlTime(mixed $value): string
    {
        if (is_int($value) || is_float($value)) {
            $seconds = $value > 100000000000 ? intdiv((int) $value, 1000) : (int) $value;
            return gmdate('Y-m-d H:i:s', $seconds);
        }
        $t = is_string($value) && $value !== '' ? strtotime($value) : false;
        return gmdate('Y-m-d H:i:s', $t === false ? time() : $t);
    }

    /** @return array<string,mixed>|null the normalized row, or null when the event is invalid */
    public static function normalize(array $event): ?array
    {
        $agent = (string) ($event['agent'] ?? '');
        $type = (string) ($event['type'] ?? '');
        if (!in_array($agent, self::AGENTS, true) || !in_array($type, self::TYPES, true)) {
            return null;
        }
        $tenant = substr((string) ($event['tenant'] ?? self::tenant()), 0, 191);
        $ref = $event['customer_ref'] ?? null;
        if (isset($event['customer'])) {
            $ref = self::customerRef($event['customer'], $tenant);
        } elseif ($ref !== null && !(is_string($ref) && preg_match('/^[a-f0-9]{64}$/D', $ref))) {
            $ref = self::customerRef($ref, $tenant);
        }
        $text = static fn (mixed $v, int $max) => $v === null || $v === '' ? null : substr((string) $v, 0, $max);
        $attrs = is_array($event['attrs'] ?? null) ? $event['attrs'] : [];
        foreach (self::PII_KEYS as $key) {
            unset($attrs[$key]);
        }
        $json = (string) json_encode($attrs, JSON_UNESCAPED_SLASHES);
        if (strlen($json) > 4096) {
            $attrs = ['truncated' => true];
        }
        $id = $text($event['id'] ?? null, 191) ?? self::uuid();
        $currency = $event['currency'] ?? null;
        return [
            'id' => $id,
            'tenant' => $tenant,
            'agent' => $agent,
            'type' => $type,
            'package_rev' => $text($event['package_rev'] ?? null, 100),
            'workflow_id' => $text($event['workflow_id'] ?? null, 191),
            'step_id' => $text($event['step_id'] ?? null, 191),
            'customer_ref' => $ref,
            'order_id' => $text($event['order_id'] ?? null, 191),
            'revenue' => isset($event['revenue']) && is_numeric($event['revenue']) ? round((float) $event['revenue'], 4) : null,
            'currency' => is_string($currency) && preg_match('/^[A-Za-z]{3}$/D', $currency) ? strtoupper($currency) : null,
            'attrs' => $attrs,
            'occurred_at' => gmdate('Y-m-d\TH:i:s\Z', (int) strtotime(self::toSqlTime($event['occurred_at'] ?? time()) . ' UTC')),
        ];
    }

    /** Record once per (tenant, id). Returns true when a new row was stored; never throws. */
    public static function record(array $event, bool $upsert = false): bool
    {
        try {
            if (function_exists('apply_filters') && !apply_filters('agency_agents_telemetry_enabled', true, $event)) {
                return false;
            }
            $row = self::normalize($event);
            if ($row === null) {
                self::fail(['reason' => 'invalid', 'agent' => (string) ($event['agent'] ?? ''), 'type' => (string) ($event['type'] ?? '')]);
                return false;
            }
            if (self::$store === null && !AgentsSchemaInstaller::isInstalled()) {
                return false;
            }
            if ($upsert) {
                self::store()->upsert($row);
                return true;
            }
            return self::store()->insert($row);
        } catch (\Throwable $error) {
            self::fail(['reason' => 'storage', 'type' => (string) ($event['type'] ?? '')]);
            if (function_exists('agency_log')) {
                agency_log('agency-agents', 'Telemetry event not recorded', ['type' => (string) ($event['type'] ?? '')]);
            }
            return false;
        }
    }

    private static function fail(array $detail): void
    {
        self::$failures[] = $detail;
        self::$failures = array_slice(self::$failures, -20);
    }

    public static function uuid(): string
    {
        $b = random_bytes(16);
        $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
        $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
    }
}
