<?php

declare(strict_types=1);

namespace Agency\Modules\WhatsAppAutomation;

/** InnoDB records are appropriate for durable queues/history, unlike one autoloaded option. */
/** Persist WhatsApp conversations, queued messages, workflow revisions and interaction records transactionally. */
final class WhatsAppConversationRecordRepository
{

    private string $table;

    private bool $transactional = false;

    public function __construct()
    {
        global $wpdb;
        $this->table = $wpdb->prefix . 'agency_whatsapp';
    }

    public function ensureDatabaseTableExists(): void
    {
        if (get_option('agency_whatsapp_schema') === '1.0.0') {
            return;
        }
        global $wpdb;
        require_once ABSPATH . 'wp-admin/includes/upgrade.php';
        $collation = $wpdb->get_charset_collate();
        dbDelta("CREATE TABLE {$this->table} (
            id varchar(191) NOT NULL,
            kind varchar(32) NOT NULL,
            parent varchar(191) NOT NULL DEFAULT '',
            payload longtext NOT NULL,
            created_at bigint NOT NULL,
            updated_at bigint NOT NULL,
            PRIMARY KEY  (id),
            KEY kind_parent_created (kind, parent, created_at)
        ) ENGINE=InnoDB $collation;");
        if ($wpdb->last_error) {
            throw new \RuntimeException('WhatsApp database installation failed');
        }
        update_option('agency_whatsapp_schema', '1.0.0', false);
    }

    private function throwIfDatabaseOperationFailed(): void
    {
        global $wpdb;
        if ($wpdb->last_error) {
            throw new \RuntimeException('WhatsApp database operation failed');
        }
    }

    public function findRecordById(string $id): ?array
    {
        global $wpdb;
        $raw = $wpdb->get_var($wpdb->prepare("SELECT payload FROM {$this->table} WHERE id=%s" . ($this->transactional ? " FOR UPDATE" : ""), $id));
        $this->throwIfDatabaseOperationFailed();
        return $raw === null ? null : json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
    }

    public function saveRecord(string $id, string $kind, string $parent, array $value): void
    {
        global $wpdb;
        $now = WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds();
        $wpdb->query($wpdb->prepare("INSERT INTO {$this->table}(id,kind,parent,payload,created_at,updated_at) VALUES(%s,%s,%s,%s,%d,%d) ON DUPLICATE KEY UPDATE kind=VALUES(kind),parent=VALUES(parent),payload=VALUES(payload),updated_at=VALUES(updated_at)", $id, $kind, $parent, wp_json_encode($value), $now, $now));
        $this->throwIfDatabaseOperationFailed();
    }

    public function insertRecordIfMissing(string $id, string $kind, string $parent, array $value): bool
    {
        global $wpdb;
        $now = WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds();
        $result = $wpdb->query($wpdb->prepare("INSERT IGNORE INTO {$this->table}(id,kind,parent,payload,created_at,updated_at) VALUES(%s,%s,%s,%s,%d,%d)", $id, $kind, $parent, wp_json_encode($value), $now, $now));
        $this->throwIfDatabaseOperationFailed();
        return $result === 1;
    }

    public function listRecords(string $kind, ?string $parent = null, int $limit = 50, int $offset = 0, bool $oldest = false): array
    {
        global $wpdb;
        $limit = max(1, min(1000, $limit));
        $offset = max(0, min(1000000, $offset));
        $order = $oldest ? 'ASC' : 'DESC';
        $sql = $parent === null ? $wpdb->prepare("SELECT * FROM {$this->table} WHERE kind=%s ORDER BY created_at $order,id $order LIMIT %d OFFSET %d", $kind, $limit, $offset) : $wpdb->prepare("SELECT * FROM {$this->table} WHERE kind=%s AND parent=%s ORDER BY created_at $order,id $order LIMIT %d OFFSET %d", $kind, $parent, $limit, $offset);
        $rows = $wpdb->get_results($sql . ($this->transactional ? " FOR UPDATE" : ""), ARRAY_A);
        $this->throwIfDatabaseOperationFailed();
        return array_map(static fn ($r) => ['id' => $r['id'], 'kind' => $r['kind'], 'parent' => $r['parent'], 'value' => json_decode($r['payload'], true, 512, JSON_THROW_ON_ERROR), 'createdAt' => (int) $r['created_at'], 'updatedAt' => (int) $r['updated_at']], $rows);
    }

    public function deleteRecordById(string $id, ?array $expected = null): void
    {
        global $wpdb;
        $sql = $expected === null ? $wpdb->prepare("DELETE FROM {$this->table} WHERE id=%s", $id) : $wpdb->prepare("DELETE FROM {$this->table} WHERE id=%s AND payload=%s", $id, wp_json_encode($expected));
        $wpdb->query($sql);
        $this->throwIfDatabaseOperationFailed();
    }

    public function deleteRecordsByParentId(string $parent): void
    {
        global $wpdb;
        $wpdb->query($wpdb->prepare("DELETE FROM {$this->table} WHERE parent=%s", $parent));
        $this->throwIfDatabaseOperationFailed();
    }

    public function runInDatabaseTransaction(callable $callback): mixed
    {
        if ($this->transactional) {
            return $callback($this);
        } global $wpdb;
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

    public function runWithExclusiveWorkerLock(callable $callback): mixed
    {
        $lease = ['token' => bin2hex(random_bytes(16)), 'acquiredAt' => WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds()];
        if (!$this->insertRecordIfMissing('lock', 'lock', '', $lease)) {
            throw new \RuntimeException('WhatsApp is busy or a previous worker stopped. Check the worker before recovering its lock.');
        } try {
            return $callback();
        } finally {
            $this->deleteRecordById('lock', $lease);
        }
    }
}
