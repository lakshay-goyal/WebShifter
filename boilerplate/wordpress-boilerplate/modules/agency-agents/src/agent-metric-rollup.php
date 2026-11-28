<?php

declare(strict_types=1);

namespace Agency\Agents;

/**
 * Nightly rollup of agent_event rows into agent_metric_daily {tenant, agent, metric, day, value}.
 * Days are calendar days in the site timezone (Settings → General), so charts and CSV match what the client sees.
 * Metric names follow x-daily-metrics in the telemetry contract.
 */
final class AgentMetricRollup
{
    public const METRICS = [
        'email' => ['sent', 'delivered', 'opened_unique', 'clicked_unique', 'bounced', 'unsubscribed', 'expired', 'revenue'],
        'whatsapp' => ['conversations', 'messages_in', 'messages_out', 'handoffs', 'contained', 'opt_outs', 'window_expired', 'revenue'],
        'pinterest' => ['pins_published', 'impressions', 'saves', 'outbound_clicks', 'revenue'],
        'ops' => ['heartbeats', 'errors', 'agent_runs'],
    ];
    /** Event type => [agent bucket, metric]. Email opens/clicks are stored once per message, so counts are unique. */
    private const COUNTS = [
        'email' => ['sent' => 'sent', 'delivered' => 'delivered', 'opened' => 'opened_unique', 'clicked' => 'clicked_unique', 'bounced' => 'bounced', 'unsubscribed' => 'unsubscribed', 'expired' => 'expired'],
        'whatsapp' => ['conversation_started' => 'conversations', 'message_in' => 'messages_in', 'message_out' => 'messages_out', 'handoff' => 'handoffs', 'opt_out' => 'opt_outs', 'window_expired' => 'window_expired'],
        'pinterest' => ['pin_published' => 'pins_published'],
    ];
    /** Pulled analytics carry the day's count in attrs.value. */
    private const SUMMED = ['pin_impression' => 'impressions', 'pin_save' => 'saves', 'pin_click' => 'outbound_clicks'];

    public function __construct(private readonly AgentEventStore $store, private readonly string $tenant, private readonly \DateTimeZone $timezone)
    {
    }

    public static function forSite(): self
    {
        return new self(AgentEventRecorder::store(), AgentEventRecorder::tenant(), self::siteTimezone());
    }

    public static function siteTimezone(): \DateTimeZone
    {
        if (function_exists('wp_timezone')) {
            return wp_timezone();
        }
        return new \DateTimeZone('UTC');
    }

    /** UTC [from, to) for a local calendar day. */
    public function utcBounds(string $day): array
    {
        $start = new \DateTimeImmutable($day . ' 00:00:00', $this->timezone);
        $end = $start->modify('+1 day');
        $utc = new \DateTimeZone('UTC');
        return [$start->setTimezone($utc)->format('Y-m-d H:i:s'), $end->setTimezone($utc)->format('Y-m-d H:i:s')];
    }

    public function localDay(int $timestamp): string
    {
        return (new \DateTimeImmutable('@' . $timestamp))->setTimezone($this->timezone)->format('Y-m-d');
    }

    /** @return array<string,array<string,float>> agent => metric => value for one local day */
    public function computeDay(string $day): array
    {
        [$from, $to] = $this->utcBounds($day);
        $out = [];
        foreach (self::METRICS as $agent => $metrics) {
            $out[$agent] = array_fill_keys($metrics, 0.0);
        }
        foreach ($this->store->countByAgentAndType($this->tenant, $from, $to) as $row) {
            $agent = $row['agent'];
            $type = $row['type'];
            if (isset(self::COUNTS[$agent][$type])) {
                $out[$agent][self::COUNTS[$agent][$type]] += $row['n'];
            }
            if ($type === 'order_attributed' && isset($out[$agent]['revenue'])) {
                $out[$agent]['revenue'] += $row['revenue'];
            }
            if ($type === 'worker_heartbeat') {
                $out['ops']['heartbeats'] += $row['n'];
            } elseif ($type === 'error') {
                $out['ops']['errors'] += $row['n'];
            } elseif ($type === 'agent_run_finished') {
                $out['ops']['agent_runs'] += $row['n'];
            }
        }
        // Contained conversations: resolved by the bot with no hand-off, and pulled Pinterest daily values.
        for ($offset = 0; ; $offset += 2000) {
            $rows = $this->store->query(['tenant' => $this->tenant, 'types' => ['resolved', 'pin_impression', 'pin_save', 'pin_click'], 'from' => $from, 'to' => $to], 2000, $offset);
            foreach ($rows as $row) {
                if ($row['type'] === 'resolved' && $row['agent'] === 'whatsapp' && ($row['attrs']['by'] ?? '') === 'bot') {
                    $out['whatsapp']['contained']++;
                } elseif (isset(self::SUMMED[$row['type']])) {
                    $out['pinterest'][self::SUMMED[$row['type']]] += (float) ($row['attrs']['value'] ?? 0);
                }
            }
            if (count($rows) < 2000) {
                break;
            }
        }
        return $out;
    }

    /** Recompute and store [today - $days + 1 .. today]; late events are covered by recomputing a few days. */
    public function rollUp(int $days = 3, ?int $now = null): int
    {
        $now ??= time();
        $written = 0;
        for ($i = $days - 1; $i >= 0; $i--) {
            $day = $this->localDay($now - $i * 86400);
            foreach ($this->computeDay($day) as $agent => $metrics) {
                foreach ($metrics as $metric => $value) {
                    $this->store->upsertDailyMetric($this->tenant, $agent, $metric, $day, (float) $value);
                    $written++;
                }
            }
        }
        return $written;
    }

    /** Nightly job: roll up the last three days, then apply raw-event retention. */
    public static function runNightly(): void
    {
        try {
            $rollup = self::forSite();
            $rollup->rollUp(3);
            $retention = function_exists('agency_agents_setting') ? (int) agency_agents_setting('agency-agents', 'telemetry_retention_days', 400) : 400;
            $retention = max(30, min(3650, $retention));
            AgentEventRecorder::store()->deleteOlderThan(AgentEventRecorder::tenant(), gmdate('Y-m-d H:i:s', time() - $retention * 86400), ['order_attributed']);
        } catch (\Throwable $error) {
            AgentEventRecorder::record(['agent' => 'email', 'type' => 'error', 'attrs' => ['code' => 'rollup_failed', 'component' => 'rollup']]);
        }
    }

    /**
     * Series for charts and CSV: one point per local day from metric_daily (zero-filled).
     * @return array{days:list<string>, series:array<string,array<string,list<float>>>}
     */
    public function series(int $days, ?int $now = null): array
    {
        $now ??= time();
        $labels = [];
        for ($i = $days - 1; $i >= 0; $i--) {
            $labels[] = $this->localDay($now - $i * 86400);
        }
        $index = array_flip($labels);
        $series = [];
        foreach (self::METRICS as $agent => $metrics) {
            foreach ($metrics as $metric) {
                $series[$agent][$metric] = array_fill(0, count($labels), 0.0);
            }
        }
        foreach ($this->store->dailyMetrics($this->tenant, $labels[0], end($labels)) as $row) {
            if (isset($index[$row['day']], $series[$row['agent']][$row['metric']])) {
                $series[$row['agent']][$row['metric']][$index[$row['day']]] = $row['value'];
            }
        }
        return ['days' => $labels, 'series' => $series];
    }
}
