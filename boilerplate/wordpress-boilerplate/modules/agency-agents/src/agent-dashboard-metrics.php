<?php

declare(strict_types=1);

namespace Agency\Agents;

/**
 * Pure aggregation behind Agency Agents → Dashboard. Reads agent_event rows through an AgentEventStore and groups
 * them in PHP (no JSON SQL, so the same code runs on MySQL 8, MariaDB and the in-memory test store).
 * Day buckets use the site timezone passed in.
 */
final class AgentDashboardMetrics
{
    public const MAX_ROWS = 20000;
    /** Types that count as a customer interaction per agent (Overview). */
    public const INTERACTIONS = [
        'email' => ['sent', 'opened', 'clicked'],
        'whatsapp' => ['message_in', 'message_out'],
        'pinterest' => ['pin_impression', 'pin_save', 'pin_click'],
    ];
    private const EMAIL_COUNTS = ['sent', 'delivered', 'opened', 'clicked', 'unsubscribed', 'bounced', 'complained', 'held', 'expired'];

    public function __construct(private readonly AgentEventStore $store, private readonly string $tenant, private readonly \DateTimeZone $timezone)
    {
    }

    public static function forSite(): self
    {
        return new self(AgentEventRecorder::store(), AgentEventRecorder::tenant(), AgentMetricRollup::siteTimezone());
    }

    /** UTC [from, to) covering the last $days local calendar days including today. */
    public function rangeBounds(int $days, ?int $now = null): array
    {
        $now ??= time();
        $today = (new \DateTimeImmutable('@' . $now))->setTimezone($this->timezone)->setTime(0, 0);
        $start = $today->modify('-' . max(0, $days - 1) . ' days');
        $utc = new \DateTimeZone('UTC');
        return [$start->setTimezone($utc)->format('Y-m-d H:i:s'), gmdate('Y-m-d H:i:s', $now + 1)];
    }

    public function localDay(string $iso): string
    {
        return (new \DateTimeImmutable($iso))->setTimezone($this->timezone)->format('Y-m-d');
    }

    /** @return list<array> all matching rows, oldest first, capped at MAX_ROWS */
    public function events(array $filter): array
    {
        $filter['tenant'] = $this->tenant;
        $out = [];
        for ($offset = 0; $offset < self::MAX_ROWS; $offset += 2000) {
            $rows = $this->store->query($filter, 2000, $offset);
            array_push($out, ...$rows);
            if (count($rows) < 2000) {
                break;
            }
        }
        return $out;
    }

    private static function rate(float $part, float $whole): ?float
    {
        return $whole > 0 ? round($part / $whole, 4) : null;
    }

    /** Email funnel per workflow and per step, with rates relative to sent and attributed revenue. */
    public function emailFunnel(string $from, string $to): array
    {
        $blank = array_fill_keys(self::EMAIL_COUNTS, 0) + ['revenue' => 0.0, 'orders' => 0];
        $workflows = [];
        $steps = [];
        foreach ($this->events(['agent' => 'email', 'from' => $from, 'to' => $to]) as $row) {
            $wf = (string) ($row['workflow_id'] ?? '') ?: '(none)';
            $step = (string) ($row['step_id'] ?? '') ?: '(none)';
            $key = $wf . "\0" . $step;
            $workflows[$wf] ??= $blank + ['workflow_id' => $wf];
            $steps[$key] ??= $blank + ['workflow_id' => $wf, 'step_id' => $step];
            if (in_array($row['type'], self::EMAIL_COUNTS, true)) {
                $workflows[$wf][$row['type']]++;
                $steps[$key][$row['type']]++;
            } elseif ($row['type'] === 'order_attributed') {
                foreach ([&$workflows[$wf], &$steps[$key]] as &$bucket) {
                    $bucket['revenue'] += (float) ($row['revenue'] ?? 0);
                    $bucket['orders']++;
                }
                unset($bucket);
            }
        }
        $withRates = static function (array $b): array {
            foreach (['delivered', 'opened', 'clicked', 'unsubscribed', 'bounced', 'complained'] as $k) {
                $b[$k . '_rate'] = self::rate((float) $b[$k], (float) $b['sent']);
            }
            return $b;
        };
        ksort($workflows);
        ksort($steps);
        return ['workflows' => array_values(array_map($withRates, $workflows)), 'steps' => array_values(array_map($withRates, $steps))];
    }

    /** WhatsApp: volume, containment, hand-off rate, first response time, per-node drop-off, opt-outs, expiries. */
    public function whatsappSummary(string $from, string $to): array
    {
        $count = array_fill_keys(['conversation_started', 'message_in', 'message_out', 'handoff', 'fallback_hit', 'opt_out', 'opt_in', 'window_expired', 'resolved', 'choice_selected'], 0);
        $perDay = [];
        $conversations = [];
        $resolvedByBot = 0;
        $revenue = 0.0;
        foreach ($this->events(['agent' => 'whatsapp', 'from' => $from, 'to' => $to]) as $row) {
            $type = $row['type'];
            if (isset($count[$type])) {
                $count[$type]++;
            }
            if ($type === 'order_attributed') {
                $revenue += (float) ($row['revenue'] ?? 0);
            }
            if ($type === 'conversation_started') {
                $day = $this->localDay($row['occurred_at']);
                $perDay[$day] = ($perDay[$day] ?? 0) + 1;
            }
            if ($type === 'resolved' && ($row['attrs']['by'] ?? '') === 'bot') {
                $resolvedByBot++;
            }
            $c = (string) ($row['attrs']['c'] ?? '');
            if ($c === '') {
                continue;
            }
            $conv = &$conversations[$c];
            $conv ??= ['first_in' => null, 'first_out' => null, 'last_node' => null, 'resolved' => false, 'handoff' => false];
            $at = (int) strtotime($row['occurred_at']);
            if ($type === 'message_in' && $conv['first_in'] === null) {
                $conv['first_in'] = $at;
            } elseif ($type === 'message_out' && $conv['first_in'] !== null && $conv['first_out'] === null && $at >= $conv['first_in']) {
                $conv['first_out'] = $at;
            } elseif ($type === 'node_entered' && $row['step_id'] !== null) {
                $conv['last_node'] = (string) $row['step_id'];
            } elseif ($type === 'resolved') {
                $conv['resolved'] = true;
            } elseif ($type === 'handoff') {
                $conv['handoff'] = true;
            }
            unset($conv);
        }
        $responses = [];
        $dropoff = [];
        foreach ($conversations as $conv) {
            if ($conv['first_in'] !== null && $conv['first_out'] !== null) {
                $responses[] = $conv['first_out'] - $conv['first_in'];
            }
            if (!$conv['resolved'] && !$conv['handoff'] && $conv['last_node'] !== null) {
                $dropoff[$conv['last_node']] = ($dropoff[$conv['last_node']] ?? 0) + 1;
            }
        }
        sort($responses);
        arsort($dropoff);
        ksort($perDay);
        $started = $count['conversation_started'];
        return [
            'counts' => $count,
            'conversations_per_day' => $perDay,
            'contained' => $resolvedByBot,
            'containment_rate' => self::rate($resolvedByBot, $started),
            'handoff_rate' => self::rate($count['handoff'], $started),
            'first_response_avg_seconds' => $responses ? round(array_sum($responses) / count($responses), 1) : null,
            'first_response_median_seconds' => $responses ? (float) $responses[intdiv(count($responses) - 1, 2)] : null,
            'dropoff' => $dropoff,
            'revenue' => $revenue,
        ];
    }

    public function pinterestSummary(string $from, string $to): array
    {
        $out = ['pins_published' => 0, 'impressions' => 0.0, 'saves' => 0.0, 'outbound_clicks' => 0.0, 'attributed_orders' => 0, 'revenue' => 0.0, 'rate_limit_hits' => 0, 'errors' => 0];
        $sum = ['pin_impression' => 'impressions', 'pin_save' => 'saves', 'pin_click' => 'outbound_clicks'];
        foreach ($this->events(['agent' => 'pinterest', 'from' => $from, 'to' => $to]) as $row) {
            if ($row['type'] === 'pin_published') {
                $out['pins_published']++;
            } elseif (isset($sum[$row['type']])) {
                $out[$sum[$row['type']]] += (float) ($row['attrs']['value'] ?? 0);
            } elseif ($row['type'] === 'order_attributed') {
                $out['attributed_orders']++;
                $out['revenue'] += (float) ($row['revenue'] ?? 0);
            } elseif ($row['type'] === 'error') {
                ($row['attrs']['code'] ?? '') === 'pin_rate_limited' ? $out['rate_limit_hits']++ : $out['errors']++;
            }
        }
        return $out;
    }

    /** Overview row per agent. $packageRevisions agent => fallback revision from the channel module. */
    public function overview(?int $now = null, array $packageRevisions = []): array
    {
        $now ??= time();
        [$from30, $to] = $this->rangeBounds(30, $now);
        [$from7] = $this->rangeBounds(7, $now);
        $out = [];
        foreach (AgentEventRecorder::AGENTS as $agent) {
            $out[$agent] = ['agent' => $agent, 'last_run' => null, 'package_rev' => $packageRevisions[$agent] ?? null, 'interactions_7' => 0.0, 'interactions_30' => 0.0, 'revenue_30' => 0.0, 'orders_30' => 0, 'open_errors' => 0, 'events_30' => 0];
            $beat = $this->store->query(['tenant' => $this->tenant, 'agent' => $agent, 'types' => ['worker_heartbeat']], 1, 0, true);
            $out[$agent]['last_run'] = $beat[0]['occurred_at'] ?? null;
            $package = $this->store->query(['tenant' => $this->tenant, 'agent' => $agent, 'types' => ['package_published', 'package_imported']], 1, 0, true);
            if ($package && !empty($package[0]['package_rev'])) {
                $out[$agent]['package_rev'] = $package[0]['package_rev'];
            }
        }
        foreach ($this->events(['from' => $from30, 'to' => $to]) as $row) {
            $o = &$out[$row['agent']];
            if (!isset($o)) {
                unset($o);
                continue;
            }
            $o['events_30']++;
            $recent = $row['occurred_at'] >= gmdate('Y-m-d\TH:i:s\Z', (int) strtotime($from7 . ' UTC'));
            if (in_array($row['type'], self::INTERACTIONS[$row['agent']] ?? [], true)) {
                $value = $row['agent'] === 'pinterest' ? (float) ($row['attrs']['value'] ?? 0) : 1.0;
                $o['interactions_30'] += $value;
                if ($recent) {
                    $o['interactions_7'] += $value;
                }
            } elseif ($row['type'] === 'order_attributed') {
                $o['revenue_30'] += (float) ($row['revenue'] ?? 0);
                $o['orders_30']++;
            } elseif ($recent && in_array($row['type'], ['error', 'held'], true)) {
                $o['open_errors']++;
            }
            unset($o);
        }
        foreach ($out as &$o) {
            $age = $o['last_run'] ? $now - (int) strtotime($o['last_run']) : null;
            $o['status'] = $age === null ? ($o['events_30'] ? 'no_heartbeat' : 'not_started') : ($age <= AgentSchedulerHealth::STALE_AFTER_SECONDS ? ($o['open_errors'] ? 'attention' : 'running') : 'stale');
        }
        unset($o);
        return $out;
    }

    /**
     * Refs for a timeline search. $lookup(kind, value) returns ['ID'=>int,'email'=>string,'phone'=>string] or null,
     * kind 'id' or 'email'. A signed-in customer is found under the user id, the email and the billing phone.
     * @return list<string>
     */
    public function customerRefs(string $query, ?callable $lookup = null): array
    {
        $query = trim($query);
        if ($query === '') {
            return [];
        }
        $user = null;
        $refs = [];
        if (ctype_digit($query) && strlen($query) <= 10) {
            $user = $lookup ? $lookup('id', $query) : null;
            if (!$user) {
                $refs[] = AgentEventRecorder::customerRef(['phone' => $query], $this->tenant);
            }
        } elseif (str_contains($query, '@')) {
            $refs[] = AgentEventRecorder::customerRef(['email' => $query], $this->tenant);
            $user = $lookup ? $lookup('email', strtolower($query)) : null;
        } else {
            $refs[] = AgentEventRecorder::customerRef(['phone' => $query], $this->tenant);
        }
        if ($user) {
            $refs[] = AgentEventRecorder::customerRef((int) $user['ID'], $this->tenant);
            if (!empty($user['email'])) {
                $refs[] = AgentEventRecorder::customerRef(['email' => $user['email']], $this->tenant);
            }
            if (!empty($user['phone'])) {
                $refs[] = AgentEventRecorder::customerRef(['phone' => $user['phone']], $this->tenant);
            }
        }
        return array_values(array_unique(array_filter($refs)));
    }

    /** Every event for the refs, newest first. */
    public function timeline(array $refs, int $limit = 500): array
    {
        return $refs ? $this->store->query(['tenant' => $this->tenant, 'customer_refs' => $refs], $limit, 0, true) : [];
    }

    /** Errors by code, heartbeats per agent and agent runs for the Health tab. */
    public function health(string $from, string $to): array
    {
        $errors = [];
        $beats = array_fill_keys(AgentEventRecorder::AGENTS, 0);
        $runs = [];
        foreach ($this->events(['types' => ['error', 'worker_heartbeat', 'agent_run_started', 'agent_run_finished'], 'from' => $from, 'to' => $to]) as $row) {
            if ($row['type'] === 'error') {
                $code = $row['agent'] . ':' . (string) ($row['attrs']['code'] ?? 'unknown');
                $errors[$code] ??= ['agent' => $row['agent'], 'code' => (string) ($row['attrs']['code'] ?? 'unknown'), 'count' => 0, 'last' => null];
                $errors[$code]['count']++;
                $errors[$code]['last'] = $row['occurred_at'];
            } elseif ($row['type'] === 'worker_heartbeat') {
                $beats[$row['agent']] = ($beats[$row['agent']] ?? 0) + 1;
            } else {
                $runs[] = $row;
            }
        }
        usort($runs, static fn ($a, $b) => strcmp($b['occurred_at'], $a['occurred_at']));
        return ['errors' => array_values($errors), 'heartbeats' => $beats, 'runs' => array_slice($runs, 0, 50)];
    }

    /** Neutralize spreadsheet formula injection in an exported cell. */
    public static function csvCell(mixed $value): string
    {
        $text = is_bool($value) ? ($value ? 'true' : 'false') : (is_array($value) ? (string) json_encode($value, JSON_UNESCAPED_SLASHES) : (string) $value);
        return $text !== '' && in_array($text[0], ['=', '+', '-', '@', "\t", "\r"], true) ? "'" . $text : $text;
    }

    /** CSV rows (header first) for daily metrics in the range. */
    public function metricCsvRows(array $series): array
    {
        $rows = [['day', 'agent', 'metric', 'value']];
        foreach ($series['series'] as $agent => $metrics) {
            foreach ($metrics as $metric => $values) {
                foreach ($values as $i => $value) {
                    $rows[] = [$series['days'][$i], $agent, $metric, (string) (float) $value];
                }
            }
        }
        return array_map(static fn ($r) => array_map([self::class, 'csvCell'], $r), $rows);
    }

    public function timelineCsvRows(array $events): array
    {
        $rows = [['occurred_at_local', 'agent', 'type', 'workflow_id', 'step_id', 'order_id', 'revenue', 'currency', 'package_rev', 'attrs']];
        foreach ($events as $e) {
            $rows[] = [(new \DateTimeImmutable($e['occurred_at']))->setTimezone($this->timezone)->format('Y-m-d H:i:s'), $e['agent'], $e['type'], $e['workflow_id'], $e['step_id'], $e['order_id'], $e['revenue'], $e['currency'], $e['package_rev'], $e['attrs']];
        }
        return array_map(static fn ($r) => array_map([self::class, 'csvCell'], $r), $rows);
    }
}
