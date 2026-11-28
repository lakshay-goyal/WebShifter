<?php

declare(strict_types=1);

namespace Agency\Agents;

/**
 * Telemetry storage. Rows use exactly the columns of contracts/agency/telemetry/agent-event.schema.json:
 * id, tenant, agent, type, package_rev, workflow_id, step_id, customer_ref, order_id, revenue, currency, attrs,
 * occurred_at. occurred_at is stored as UTC DATETIME and returned as ISO 8601 (Z).
 */
interface AgentEventStore
{
    /** INSERT that ignores an existing (tenant, id). Returns true when a new row was written. */
    public function insert(array $row): bool;

    /** Insert or replace (pulled analytics whose value can change for the same key). */
    public function upsert(array $row): void;

    public function find(string $tenant, string $id): ?array;

    /**
     * @param array{tenant:string, agent?:string, types?:list<string>, from?:string, to?:string, customer_refs?:list<string>, order_id?:string, workflow_id?:string} $filter
     *        from/to are UTC "Y-m-d H:i:s", from inclusive and to exclusive.
     * @return list<array<string,mixed>>
     */
    public function query(array $filter, int $limit = 1000, int $offset = 0, bool $newestFirst = false): array;

    /** @return list<array{agent:string,type:string,n:int,revenue:float}> */
    public function countByAgentAndType(string $tenant, string $from, string $to): array;

    /** Delete a person's rows; order_attributed rows are kept with customer_ref cleared. @param list<string> $refs */
    public function deleteByCustomerRefs(string $tenant, array $refs): int;

    public function deleteOlderThan(string $tenant, string $before, array $keepTypes = []): int;

    public function upsertDailyMetric(string $tenant, string $agent, string $metric, string $day, float $value): void;

    /** @return list<array{agent:string,metric:string,day:string,value:float}> */
    public function dailyMetrics(string $tenant, string $fromDay, string $toDay, ?string $agent = null): array;
}

final class WpdbAgentEventStore implements AgentEventStore
{
    public static function eventTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'agency_agent_event';
    }

    public static function metricTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'agency_agent_metric_daily';
    }

    private static function check(): void
    {
        global $wpdb;
        if (!empty($wpdb->last_error)) {
            throw new \RuntimeException('Agent telemetry storage unavailable');
        }
    }

    /** @return array{0:string,1:list<mixed>} columns SQL fragment values */
    private static function columns(array $row): array
    {
        return [
            '(id,tenant,agent,type,package_rev,workflow_id,step_id,customer_ref,order_id,revenue,currency,attrs,occurred_at) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)',
            [$row['id'], $row['tenant'], $row['agent'], $row['type'], $row['package_rev'], $row['workflow_id'], $row['step_id'], $row['customer_ref'], $row['order_id'], $row['revenue'] === null ? null : (string) $row['revenue'], $row['currency'], $row['attrs'] === null ? null : wp_json_encode($row['attrs']), AgentEventRecorder::toSqlTime($row['occurred_at'])],
        ];
    }

    /** $wpdb->prepare() turns null into ''; NULL columns are written explicitly. */
    private static function prepareWithNulls(string $sql, array $values): string
    {
        global $wpdb;
        $parts = explode('%s', $sql);
        $out = array_shift($parts);
        foreach ($values as $i => $value) {
            $out .= ($value === null ? 'NULL' : $wpdb->prepare('%s', $value)) . ($parts[$i] ?? '');
        }
        return $out;
    }

    public function insert(array $row): bool
    {
        global $wpdb;
        [$cols, $values] = self::columns($row);
        $n = $wpdb->query(self::prepareWithNulls('INSERT IGNORE INTO ' . self::eventTable() . ' ' . $cols, $values));
        self::check();
        return $n === 1;
    }

    public function upsert(array $row): void
    {
        global $wpdb;
        [$cols, $values] = self::columns($row);
        $wpdb->query(self::prepareWithNulls('INSERT INTO ' . self::eventTable() . ' ' . $cols . ' ON DUPLICATE KEY UPDATE attrs=VALUES(attrs),revenue=VALUES(revenue),occurred_at=VALUES(occurred_at),step_id=VALUES(step_id),workflow_id=VALUES(workflow_id)', $values));
        self::check();
    }

    private static function hydrate(array $r): array
    {
        return [
            'id' => (string) $r['id'], 'tenant' => (string) $r['tenant'], 'agent' => (string) $r['agent'], 'type' => (string) $r['type'],
            'package_rev' => $r['package_rev'], 'workflow_id' => $r['workflow_id'], 'step_id' => $r['step_id'], 'customer_ref' => $r['customer_ref'],
            'order_id' => $r['order_id'], 'revenue' => $r['revenue'] === null ? null : (float) $r['revenue'], 'currency' => $r['currency'],
            'attrs' => $r['attrs'] === null || $r['attrs'] === '' ? [] : (json_decode((string) $r['attrs'], true) ?: []),
            'occurred_at' => gmdate('Y-m-d\TH:i:s\Z', (int) strtotime($r['occurred_at'] . ' UTC')),
        ];
    }

    public function find(string $tenant, string $id): ?array
    {
        global $wpdb;
        $row = $wpdb->get_row($wpdb->prepare('SELECT * FROM ' . self::eventTable() . ' WHERE tenant=%s AND id=%s', $tenant, $id), ARRAY_A);
        self::check();
        return $row ? self::hydrate($row) : null;
    }

    public function query(array $filter, int $limit = 1000, int $offset = 0, bool $newestFirst = false): array
    {
        global $wpdb;
        $where = [$wpdb->prepare('tenant=%s', $filter['tenant'])];
        foreach (['agent', 'order_id', 'workflow_id'] as $column) {
            if (isset($filter[$column]) && $filter[$column] !== '') {
                $where[] = $wpdb->prepare("$column=%s", $filter[$column]);
            }
        }
        foreach (['types' => 'type', 'customer_refs' => 'customer_ref'] as $key => $column) {
            if (isset($filter[$key])) {
                $list = array_values(array_filter((array) $filter[$key], 'is_string'));
                if (!$list) {
                    return [];
                }
                $where[] = "$column IN (" . implode(',', array_map(static fn ($v) => $wpdb->prepare('%s', $v), $list)) . ')';
            }
        }
        if (!empty($filter['from'])) {
            $where[] = $wpdb->prepare('occurred_at>=%s', $filter['from']);
        }
        if (!empty($filter['to'])) {
            $where[] = $wpdb->prepare('occurred_at<%s', $filter['to']);
        }
        $order = $newestFirst ? 'DESC' : 'ASC';
        $rows = $wpdb->get_results('SELECT * FROM ' . self::eventTable() . ' WHERE ' . implode(' AND ', $where) . " ORDER BY occurred_at $order, id $order " . $wpdb->prepare('LIMIT %d OFFSET %d', max(1, min(5000, $limit)), max(0, $offset)), ARRAY_A);
        self::check();
        return array_map([self::class, 'hydrate'], $rows ?: []);
    }

    public function countByAgentAndType(string $tenant, string $from, string $to): array
    {
        global $wpdb;
        $rows = $wpdb->get_results($wpdb->prepare('SELECT agent,type,COUNT(*) n,COALESCE(SUM(revenue),0) revenue FROM ' . self::eventTable() . ' WHERE tenant=%s AND occurred_at>=%s AND occurred_at<%s GROUP BY agent,type', $tenant, $from, $to), ARRAY_A);
        self::check();
        return array_map(static fn ($r) => ['agent' => (string) $r['agent'], 'type' => (string) $r['type'], 'n' => (int) $r['n'], 'revenue' => (float) $r['revenue']], $rows ?: []);
    }

    public function deleteByCustomerRefs(string $tenant, array $refs): int
    {
        global $wpdb;
        $refs = array_values(array_filter($refs, static fn ($r) => is_string($r) && preg_match('/^[a-f0-9]{64}$/D', $r)));
        if (!$refs) {
            return 0;
        }
        $in = ' customer_ref IN (' . implode(',', array_fill(0, count($refs), '%s')) . ')';
        // Attributed revenue stays in reports, unlinked from the person.
        $kept = $wpdb->query($wpdb->prepare('UPDATE ' . self::eventTable() . " SET customer_ref=NULL WHERE tenant=%s AND type='order_attributed' AND" . $in, $tenant, ...$refs));
        $n = $wpdb->query($wpdb->prepare('DELETE FROM ' . self::eventTable() . ' WHERE tenant=%s AND' . $in, $tenant, ...$refs));
        self::check();
        return (int) $n + (int) $kept;
    }

    public function deleteOlderThan(string $tenant, string $before, array $keepTypes = []): int
    {
        global $wpdb;
        $keep = $keepTypes ? ' AND type NOT IN (' . implode(',', array_map(static fn ($v) => $wpdb->prepare('%s', $v), $keepTypes)) . ')' : '';
        $n = $wpdb->query($wpdb->prepare('DELETE FROM ' . self::eventTable() . ' WHERE tenant=%s AND occurred_at<%s' . $keep . ' LIMIT 5000', $tenant, $before));
        self::check();
        return (int) $n;
    }

    public function upsertDailyMetric(string $tenant, string $agent, string $metric, string $day, float $value): void
    {
        global $wpdb;
        $wpdb->query($wpdb->prepare('INSERT INTO ' . self::metricTable() . ' (tenant,agent,metric,day,value) VALUES (%s,%s,%s,%s,%s) ON DUPLICATE KEY UPDATE value=VALUES(value)', $tenant, $agent, $metric, $day, (string) $value));
        self::check();
    }

    public function dailyMetrics(string $tenant, string $fromDay, string $toDay, ?string $agent = null): array
    {
        global $wpdb;
        $sql = $wpdb->prepare('SELECT agent,metric,day,value FROM ' . self::metricTable() . ' WHERE tenant=%s AND day>=%s AND day<=%s', $tenant, $fromDay, $toDay);
        if ($agent !== null) {
            $sql .= $wpdb->prepare(' AND agent=%s', $agent);
        }
        $rows = $wpdb->get_results($sql . ' ORDER BY day ASC', ARRAY_A);
        self::check();
        return array_map(static fn ($r) => ['agent' => (string) $r['agent'], 'metric' => (string) $r['metric'], 'day' => substr((string) $r['day'], 0, 10), 'value' => (float) $r['value']], $rows ?: []);
    }
}

/** In-memory store with the same semantics; used by tests and as a no-database fallback. */
final class InMemoryAgentEventStore implements AgentEventStore
{
    /** @var array<string,array> "tenant|id" => row */
    public array $rows = [];
    /** @var array<string,array> */
    public array $metrics = [];

    public function insert(array $row): bool
    {
        $key = $row['tenant'] . '|' . $row['id'];
        if (isset($this->rows[$key])) {
            return false;
        }
        $this->rows[$key] = $row;
        return true;
    }

    public function upsert(array $row): void
    {
        $this->rows[$row['tenant'] . '|' . $row['id']] = $row;
    }

    public function find(string $tenant, string $id): ?array
    {
        return $this->rows[$tenant . '|' . $id] ?? null;
    }

    public function query(array $filter, int $limit = 1000, int $offset = 0, bool $newestFirst = false): array
    {
        $rows = array_values(array_filter($this->rows, static function ($r) use ($filter) {
            $at = AgentEventRecorder::toSqlTime($r['occurred_at']);
            return $r['tenant'] === $filter['tenant']
                && (!isset($filter['agent']) || $filter['agent'] === '' || $r['agent'] === $filter['agent'])
                && (!isset($filter['order_id']) || $r['order_id'] === $filter['order_id'])
                && (!isset($filter['workflow_id']) || $r['workflow_id'] === $filter['workflow_id'])
                && (!isset($filter['types']) || in_array($r['type'], $filter['types'], true))
                && (!isset($filter['customer_refs']) || in_array($r['customer_ref'], $filter['customer_refs'], true))
                && (empty($filter['from']) || $at >= $filter['from'])
                && (empty($filter['to']) || $at < $filter['to']);
        }));
        usort($rows, static fn ($a, $b) => [$a['occurred_at'], $a['id']] <=> [$b['occurred_at'], $b['id']]);
        if ($newestFirst) {
            $rows = array_reverse($rows);
        }
        return array_slice($rows, $offset, $limit);
    }

    public function countByAgentAndType(string $tenant, string $from, string $to): array
    {
        $out = [];
        foreach ($this->query(['tenant' => $tenant, 'from' => $from, 'to' => $to], 1000000) as $r) {
            $k = $r['agent'] . '|' . $r['type'];
            $out[$k] ??= ['agent' => $r['agent'], 'type' => $r['type'], 'n' => 0, 'revenue' => 0.0];
            $out[$k]['n']++;
            $out[$k]['revenue'] += (float) ($r['revenue'] ?? 0);
        }
        return array_values($out);
    }

    public function deleteByCustomerRefs(string $tenant, array $refs): int
    {
        $n = 0;
        foreach ($this->rows as $k => $r) {
            if ($r['tenant'] === $tenant && $r['customer_ref'] !== null && in_array($r['customer_ref'], $refs, true)) {
                if ($r['type'] === 'order_attributed') {
                    $this->rows[$k]['customer_ref'] = null;
                } else {
                    unset($this->rows[$k]);
                }
                $n++;
            }
        }
        return $n;
    }

    public function deleteOlderThan(string $tenant, string $before, array $keepTypes = []): int
    {
        $n = 0;
        foreach ($this->rows as $k => $r) {
            if ($r['tenant'] === $tenant && AgentEventRecorder::toSqlTime($r['occurred_at']) < $before && !in_array($r['type'], $keepTypes, true)) {
                unset($this->rows[$k]);
                $n++;
            }
        }
        return $n;
    }

    public function upsertDailyMetric(string $tenant, string $agent, string $metric, string $day, float $value): void
    {
        $this->metrics["$tenant|$agent|$metric|$day"] = ['agent' => $agent, 'metric' => $metric, 'day' => $day, 'value' => $value];
    }

    public function dailyMetrics(string $tenant, string $fromDay, string $toDay, ?string $agent = null): array
    {
        $rows = array_values(array_filter($this->metrics, static fn ($m, $k) => str_starts_with($k, $tenant . '|') && $m['day'] >= $fromDay && $m['day'] <= $toDay && ($agent === null || $m['agent'] === $agent), ARRAY_FILTER_USE_BOTH));
        usort($rows, static fn ($a, $b) => $a['day'] <=> $b['day']);
        return $rows;
    }
}
