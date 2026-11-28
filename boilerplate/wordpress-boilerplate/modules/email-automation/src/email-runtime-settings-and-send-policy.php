<?php

declare(strict_types=1);

namespace Agency\Modules\EmailAutomation;

/**
 * Read one email-automation setting: the client's Agency Agents → Setup value stored in this site's database first,
 * then the optional agency defaults (constant, composition config, AGENCY_EMAIL_AUTOMATION_* environment).
 */
function email_automation_setting(string $key, mixed $default = null, string $module = 'email-automation'): mixed
{
    if (function_exists('agency_agents_setting')) {
        return agency_agents_setting($module, $key, $default);
    }
    return function_exists('agency_setting') ? agency_setting($module, $key, $default) : $default;
}

/**
 * The single settings boundary for the email runtime (runtime profile `settings`). Storage is the per-site
 * database (Agency Agents → Setup → Email); constants and environment variables are only agency defaults.
 * Callers must only use this function. Defaults come from contracts/agency/email/runtime-profile.v2.json.
 *
 * @return array{timezone:string, global_cap_count:int, global_cap_days:int, quiet_hours_start:string, quiet_hours_end:string}
 */
function get_email_runtime_settings(): array
{
    $setting = static fn (string $key, mixed $default) => email_automation_setting($key, $default);
    $timezone = trim((string) $setting('timezone', ''));
    if ($timezone === '' && function_exists('wp_timezone_string')) {
        $timezone = (string) wp_timezone_string();
    }
    try {
        new \DateTimeZone($timezone !== '' ? $timezone : 'UTC');
    } catch (\Throwable) {
        $timezone = 'UTC';
    }
    // WordPress may return a fixed offset such as "+05:30"; DateTimeZone accepts it, the renderer's Intl twin does too.
    $int = static function (mixed $v, int $default, int $min, int $max): int {
        $n = filter_var($v, FILTER_VALIDATE_INT);
        return $n === false || $n < $min || $n > $max ? $default : $n;
    };
    $time = static fn (mixed $v): string => is_string($v) && preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/D', trim($v)) ? trim($v) : '';
    return [
        'timezone' => $timezone !== '' ? $timezone : 'UTC',
        'global_cap_count' => $int($setting('global_cap_count', 0), 0, 0, 50),
        'global_cap_days' => $int($setting('global_cap_days', 7), 7, 1, 30),
        'quiet_hours_start' => $time($setting('quiet_hours_start', '')),
        'quiet_hours_end' => $time($setting('quiet_hours_end', '')),
    ];
}

/**
 * Sender identity used at send time and checked at activation. Precedence per field: the value the client saved in
 * Agency Agents → Setup, then the package's own `delivery` block (edited in the email editor), then the agency
 * default (constant, composition config or environment). inactivitySeconds follows the same rule.
 * @return array{storeName:string,storeUrl:string,fromName:string,fromAddress:string,replyTo:string,postalAddress:string,preferencesUrl:string,inactivitySeconds:int}
 */
function get_email_sender_identity(?array $packageDelivery = null): array
{
    $stored = static fn (string $key): bool => function_exists('agency_agents_setting') && \Agency\Agents\AgentSettingsStore::hasStored('email-automation', $key);
    $map = ['storeName' => 'store_name', 'storeUrl' => 'store_url', 'fromName' => 'from_name', 'fromAddress' => 'from_address', 'replyTo' => 'reply_to', 'postalAddress' => 'postal_address', 'preferencesUrl' => 'preferences_url'];
    $out = [];
    foreach ($map as $field => $key) {
        $packaged = trim((string) ($packageDelivery[$field] ?? ''));
        $value = $stored($key) || $packaged === '' ? trim((string) email_automation_setting($key, '')) : $packaged;
        $out[$field] = $value !== '' ? $value : $packaged;
    }
    $packaged = $packageDelivery['inactivitySeconds'] ?? null;
    $configured = filter_var(email_automation_setting('inactivity_delay_seconds', 3600), FILTER_VALIDATE_INT);
    $configured = $configured !== false && $configured >= 1 && $configured <= 2592000 ? $configured : 3600;
    $out['inactivitySeconds'] = is_int($packaged) && $packaged >= 1 && $packaged <= 2592000 && !$stored('inactivity_delay_seconds') ? $packaged : $configured;
    return $out;
}

/** Deterministic send-time policy: quiet hours, global frequency cap and provider retry delays. Defer, never drop. */
final class EmailRuntimeSendPolicy
{
    public const LATE_SECONDS = 21600;
    public const LEASE_SECONDS = 600;
    public const MAX_ATTEMPTS = 3;

    /** When $now falls inside the quiet window (store timezone), the epoch at which the window ends; otherwise null. */
    public static function quietHoursEnd(int $now, array $settings): ?int
    {
        [$start, $end] = [$settings['quiet_hours_start'] ?? '', $settings['quiet_hours_end'] ?? ''];
        if ($start === '' || $end === '' || $start === $end) {
            return null;
        }
        $tz = new \DateTimeZone($settings['timezone'] ?? 'UTC');
        $local = (new \DateTimeImmutable('@' . $now))->setTimezone($tz);
        $minutes = (int) $local->format('G') * 60 + (int) $local->format('i');
        $toMinutes = static fn (string $hm) => (int) substr($hm, 0, 2) * 60 + (int) substr($hm, 3, 2);
        [$s, $e] = [$toMinutes($start), $toMinutes($end)];
        $inside = $s < $e ? ($minutes >= $s && $minutes < $e) : ($minutes >= $s || $minutes < $e);
        if (!$inside) {
            return null;
        }
        $endDay = $s > $e && $minutes >= $s ? $local->modify('+1 day') : $local;
        return $endDay->setTime(intdiv($e, 60), $e % 60)->getTimestamp();
    }

    /**
     * When sending now would exceed the global cap, the epoch at which the oldest counted send leaves the window.
     * @param list<int> $sentAt epoch seconds of counted commercial sends
     */
    public static function capDeferralUntil(int $now, array $sentAt, array $settings): ?int
    {
        $cap = (int) ($settings['global_cap_count'] ?? 0);
        if ($cap < 1) {
            return null;
        }
        $window = (int) ($settings['global_cap_days'] ?? 7) * 86400;
        $recent = array_values(array_filter($sentAt, static fn ($t) => is_int($t) && $t > $now - $window));
        if (count($recent) < $cap) {
            return null;
        }
        sort($recent);
        return $recent[count($recent) - $cap] + $window + 1;
    }

    /** Keep only sends inside the cap window, bounded to 50 entries. */
    public static function pruneCapLog(int $now, mixed $log, array $settings): array
    {
        $window = (int) ($settings['global_cap_days'] ?? 7) * 86400;
        $log = is_array($log) ? array_values(array_filter($log, static fn ($t) => is_int($t) && $t > $now - $window)) : [];
        return array_slice($log, -50);
    }

    /** Retry delay: Retry-After (delta seconds or HTTP date) when given, else exponential from 60 seconds. */
    public static function retryDelaySeconds(?string $retryAfter, int $attempt, int $now): int
    {
        $retryAfter = trim((string) $retryAfter);
        if ($retryAfter !== '' && ctype_digit($retryAfter)) {
            return max(1, min(86400, (int) $retryAfter));
        }
        if ($retryAfter !== '' && ($at = strtotime($retryAfter)) !== false) {
            return max(1, min(86400, $at - $now));
        }
        return 60 * (2 ** max(0, $attempt - 1));
    }
}
