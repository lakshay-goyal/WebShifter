<?php

declare(strict_types=1);

namespace Agency\Modules\EmailAutomation;

require_once __DIR__ . '/../../marketing-data/src/email-message-history-ledger.php';

/** Schedule sequence jobs, record expired jobs for client re-queueing, and submit to the HTTP provider with retry classification. */
final class EmailSequenceJobQueue
{
    public const JOB = 'agency_email_automation_step_v1';
    public const GROUP = 'agency-email-automation';
    public const EXPIRED_KIND = 'email-expired';

    public function __construct(private readonly \Agency\Modules\MarketingData\MarketingHistoryRecordStorage $store)
    {
    }

    public static function schedule(array $job, int $when): bool
    {
        $job['due_at'] = $when;
        if (function_exists('as_schedule_single_action')) {
            if (function_exists('as_has_scheduled_action') && as_has_scheduled_action(self::JOB, [$job], self::GROUP)) {
                return true;
            }
            return (bool) as_schedule_single_action($when, self::JOB, [$job], self::GROUP, true);
        }
        if (wp_next_scheduled(self::JOB, [$job])) {
            return true;
        }
        return wp_schedule_single_event($when, self::JOB, [$job]) === true;
    }

    /** True when a scheduled step belongs to this customer: a user ID, or a guest email address. */
    public static function jobBelongsTo(mixed $job, int|string $customer): bool
    {
        if (!is_array($job)) {
            return false;
        }
        if (is_int($customer)) {
            return $customer > 0 && (int) ($job['user'] ?? 0) === $customer && empty($job['guest']);
        }
        return $customer !== '' && strtolower((string) ($job['guest'] ?? '')) === strtolower($customer);
    }

    /**
     * Cancel a customer's pending sequence steps (owner suppression, bounce/complaint feedback). Action Scheduler
     * when present, else WP-Cron. Returns how many steps were cancelled.
     */
    public static function cancelPendingJobsForCustomer(int|string $customer, int $limit = 5000): int
    {
        $cancelled = 0;
        if (function_exists('as_get_scheduled_actions') && function_exists('as_unschedule_action')) {
            foreach (as_get_scheduled_actions(['hook' => self::JOB, 'group' => self::GROUP, 'status' => 'pending', 'per_page' => $limit]) as $action) {
                $args = is_object($action) && method_exists($action, 'get_args') ? $action->get_args() : [];
                if (self::jobBelongsTo($args[0] ?? null, $customer)) {
                    as_unschedule_action(self::JOB, $args, self::GROUP);
                    $cancelled++;
                }
            }
            return $cancelled;
        }
        $cron = function_exists('_get_cron_array') ? _get_cron_array() : [];
        foreach (is_array($cron) ? $cron : [] as $timestamp => $hooks) {
            foreach ($hooks[self::JOB] ?? [] as $event) {
                $args = $event['args'] ?? [];
                if (self::jobBelongsTo($args[0] ?? null, $customer) && wp_unschedule_event((int) $timestamp, self::JOB, $args) !== false) {
                    $cancelled++;
                }
            }
        }
        return $cancelled;
    }

    /** Schedule a hook with fixed arguments once; a pending one is kept, never duplicated. */
    public static function scheduleOnce(string $hook, array $args, int $when): bool
    {
        if (function_exists('as_schedule_single_action')) {
            if (function_exists('as_has_scheduled_action') && as_has_scheduled_action($hook, $args, self::GROUP)) {
                return true;
            }
            return (bool) as_schedule_single_action($when, $hook, $args, self::GROUP, true);
        }
        if (wp_next_scheduled($hook, $args)) {
            return true;
        }
        return wp_schedule_single_event($when, $hook, $args) === true;
    }

    public static function expiredId(array $job): string
    {
        return hash('sha256', ($job['workflow'] ?? '') . ':' . ($job['user'] ?? 0) . ':' . ($job['guest'] ?? '') . ':' . ($job['subject'] ?? '') . ':' . ($job['step'] ?? '') . ':' . ($job['version'] ?? ''));
    }

    /** Record a job that woke more than six hours late, instead of dropping it silently. */
    public function recordExpiredJob(array $job, int $now): string
    {
        $id = self::expiredId($job);
        $this->store->saveRecord(self::EXPIRED_KIND . ':' . $id, self::EXPIRED_KIND, (string) ($job['user'] ?? 0), ['id' => $id, 'job' => $job, 'workflowId' => (string) ($job['workflow'] ?? ''), 'stepId' => (string) ($job['step'] ?? ''), 'dueAt' => (int) ($job['due_at'] ?? 0), 'expiredAt' => $now]);
        return $id;
    }

    public function listExpiredJobs(int $limit = 50): array
    {
        return array_map(static fn ($row) => $row['value'], $this->store->listRecords(self::EXPIRED_KIND, null, $limit));
    }

    /** Client re-queue from the admin: the job runs now with a fresh lateness window. */
    public function requeueExpiredJob(string $id, int $now): bool
    {
        if (!preg_match('/^[a-f0-9]{64}$/D', $id)) {
            throw new \RuntimeException('Invalid expired job');
        }
        $record = $this->store->findRecordById(self::EXPIRED_KIND . ':' . $id);
        if (!$record || !is_array($record['job'] ?? null)) {
            throw new \RuntimeException('Expired job not found');
        }
        $job = $record['job'];
        $job['requeued_at'] = $now;
        if (!self::schedule($job, $now)) {
            return false;
        }
        $this->store->deleteRecordById(self::EXPIRED_KIND . ':' . $id);
        return true;
    }

    public function deleteExpiredJobsOlderThan(int $cutoff): int
    {
        $deleted = 0;
        foreach ($this->store->listRecords(self::EXPIRED_KIND, null, 500) as $row) {
            if (($row['value']['expiredAt'] ?? 0) < $cutoff) {
                $this->store->deleteRecordById($row['id']);
                $deleted++;
            }
        }
        return $deleted;
    }

    /**
     * Submit through Resend when configured. Delegates to the single provider path,
     * EmailMessageHistoryLedger::submitProviderEmail(): 429/5xx are classified as retryable (the Idempotency-Key makes
     * the retry safe); a transport error or other rejection throws.
     * @return array{status:'accepted',id:string}|array{status:'retry',retry_after:?string,http:int}|null null when no provider is configured
     */
    public static function submitToHttpProvider(array $payload, string $id): ?array
    {
        return \Agency\Modules\MarketingData\EmailMessageHistoryLedger::submitProviderEmail($payload, $id);
    }
}
