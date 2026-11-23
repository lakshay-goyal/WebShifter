<?php

declare(strict_types=1);

namespace Agency\Modules\MarketingData;

interface MarketingHistoryRecordStorage
{

    public function findRecordById(string $id): ?array;

    public function saveRecord(string $id, string $kind, string $parent, array $value): void;

    public function insertRecordIfMissing(string $id, string $kind, string $parent, array $value): bool;

    public function listRecords(string $kind, ?string $parent = null, int $limit = 50, int $offset = 0): array;

    public function deleteRecordById(string $id): void;

    public function deleteRecordsByParentId(string $parent): void;

    public function runInDatabaseTransaction(callable $callback): mixed;
}
/** Read and write indexed marketing records with database transactions and tenant/site isolation. */
final class MarketingHistoryRecordRepository implements MarketingHistoryRecordStorage
{

    private bool $transactional = false;

    public function getDatabaseTableName(): string
    {
        global $wpdb;
        return $wpdb->prefix.'agency_marketing';
    }

    private function throwIfDatabaseOperationFailed(): void
    {
        global $wpdb;
        if ($wpdb->last_error) {
            throw new \RuntimeException('Marketing database unavailable');
        }
    }

    public function ensureDatabaseTableExists(): void
    {
        if (get_option('agency_marketing_schema') === '1.0.0') {
            return;
        }
        global $wpdb;
        require_once ABSPATH.'wp-admin/includes/upgrade.php';
        $table = $this->getDatabaseTableName();
        $collation = $wpdb->get_charset_collate();
        dbDelta("CREATE TABLE $table (
            id varchar(191) NOT NULL,
            kind varchar(32) NOT NULL,
            parent varchar(191) NOT NULL DEFAULT '',
            payload longtext NOT NULL,
            created_at bigint NOT NULL,
            updated_at bigint NOT NULL,
            PRIMARY KEY  (id),
            KEY kind_parent_created (kind,parent,created_at),
            KEY kind_created (kind,created_at)
        ) ENGINE=InnoDB $collation;");
        $this->throwIfDatabaseOperationFailed();
        update_option('agency_marketing_schema', '1.0.0', false);
    }

    public function findRecordById(string $id): ?array
    {
        global $wpdb;
        $t = $this->getDatabaseTableName();
        $raw = $wpdb->get_var($wpdb->prepare("SELECT payload FROM $t WHERE id=%s".($this->transactional ? ' FOR UPDATE' : ''), $id));
        $this->throwIfDatabaseOperationFailed();
        return $raw === null ? null : json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
    }

    public function saveRecord(string $id, string $kind, string $parent, array $value): void
    {
        global $wpdb;
        $t = $this->getDatabaseTableName();
        $now = (int)(microtime(true) * 1000);
        $wpdb->query($wpdb->prepare("INSERT INTO $t(id,kind,parent,payload,created_at,updated_at) VALUES(%s,%s,%s,%s,%d,%d) ON DUPLICATE KEY UPDATE kind=VALUES(kind),parent=VALUES(parent),payload=VALUES(payload),updated_at=VALUES(updated_at)", $id, $kind, $parent, wp_json_encode($value), $now, $now));
        $this->throwIfDatabaseOperationFailed();
    }

    public function insertRecordIfMissing(string $id, string $kind, string $parent, array $value): bool
    {
        global $wpdb;
        $t = $this->getDatabaseTableName();
        $now = (int)(microtime(true) * 1000);
        $n = $wpdb->query($wpdb->prepare("INSERT IGNORE INTO $t(id,kind,parent,payload,created_at,updated_at) VALUES(%s,%s,%s,%s,%d,%d)", $id, $kind, $parent, wp_json_encode($value), $now, $now));
        $this->throwIfDatabaseOperationFailed();
        return $n === 1;
    }

    public function listRecords(string $kind, ?string $parent = null, int $limit = 50, int $offset = 0): array
    {
        global $wpdb;
        $t = $this->getDatabaseTableName();
        $limit = max(1, min(1000, $limit));
        $offset = max(0, $offset);
        $sql = $parent === null ? $wpdb->prepare("SELECT * FROM $t WHERE kind=%s ORDER BY created_at DESC,id DESC LIMIT %d OFFSET %d", $kind, $limit, $offset) : $wpdb->prepare("SELECT * FROM $t WHERE kind=%s AND parent=%s ORDER BY created_at DESC,id DESC LIMIT %d OFFSET %d", $kind, $parent, $limit, $offset);
        $rows = $wpdb->get_results($sql.($this->transactional ? ' FOR UPDATE' : ''), ARRAY_A);
        $this->throwIfDatabaseOperationFailed();
        return array_map(static fn ($r) => ['id' => $r['id'],'parent' => $r['parent'],'value' => json_decode($r['payload'], true, 512, JSON_THROW_ON_ERROR),'createdAt' => (int)$r['created_at']], $rows);
    }

    public function deleteRecordById(string $id): void
    {
        global $wpdb;
        $wpdb->delete($this->getDatabaseTableName(), ['id' => $id]);
        $this->throwIfDatabaseOperationFailed();
    }

    public function deleteRecordsByParentId(string $parent): void
    {
        global $wpdb;
        $wpdb->delete($this->getDatabaseTableName(), ['parent' => $parent]);
        $this->throwIfDatabaseOperationFailed();
    }

    public function runInDatabaseTransaction(callable $callback): mixed
    {
        if ($this->transactional) {
            return $callback($this);
        }global $wpdb;
        $wpdb->query('START TRANSACTION');
        $this->throwIfDatabaseOperationFailed();
        $this->transactional = true;
        try {
            $result = $callback($this);
            $wpdb->query('COMMIT');
            $this->throwIfDatabaseOperationFailed();
            return $result;
        } catch (\Throwable $e) {
            $wpdb->query('ROLLBACK');
            throw $e;
        } finally {
            $this->transactional = false;
        }
    }
}
