<?php

declare(strict_types=1);
namespace Agency\Modules\EmailAgentPremium;

interface PremiumStateStorage
{
    public function state(): array;
    public function save(array $state): void;
    public function acquireLock(int $now): ?string;
    public function releaseLock(string $owner): void;
}

final class WordPressPremiumStateRepository implements PremiumStateStorage
{
    public const KEY = 'agency_email_agent_premium_state_v1';
    private const LOCK = 'agency_email_agent_premium_lock_v1';
    public function state(): array
    {
        $stored = get_option(self::KEY, []);
        return array_replace(['enabled' => false, 'schedule_owner' => 'service', 'reviews_enabled' => false,
            'worker_enabled' => false, 'daily_hour' => 3, 'weekly_day' => 1,
            'jobs' => [], 'last_sync' => null, 'privacy' => [], 'protection' => null], is_array($stored) ? $stored : []);
    }
    public function save(array $state): void { update_option(self::KEY, $state, false); }
    public function acquireLock(int $now): ?string
    {
        $owner = bin2hex(random_bytes(16));
        $value = ['owner' => $owner, 'at' => $now];
        if (add_option(self::LOCK, $value, '', false)) { return $owner; }
        $lock = get_option(self::LOCK);
        // Recovery is only for this coordination lease; provider uncertain sends remain held remotely.
        if (is_array($lock) && (int)($lock['at'] ?? 0) < $now - 900) {
            delete_option(self::LOCK);
            return add_option(self::LOCK, $value, '', false) ? $owner : null;
        }
        return null;
    }
    public function releaseLock(string $owner): void
    {
        $lock = get_option(self::LOCK);
        if (is_array($lock) && hash_equals((string)$lock['owner'], $owner)) { delete_option(self::LOCK); }
    }
}
