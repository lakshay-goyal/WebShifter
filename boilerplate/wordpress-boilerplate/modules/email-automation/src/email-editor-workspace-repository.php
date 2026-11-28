<?php

declare(strict_types=1);

namespace Agency\Modules\EmailAutomation;

require_once __DIR__ . '/email-template-and-sequence-draft-compiler.php';
require_once __DIR__ . '/email-runtime-settings-and-send-policy.php';
/** Save versioned client email drafts, imports, published revisions and restores without overwriting concurrent edits. */
final class EmailMarketingWorkspaceRepository
{

    public const KEY = 'agency_email_editor_v1';

    private function loadStoredEmailEditorWorkspace(): array
    {
        $s = get_option(self::KEY, null);
        if (is_array($s)) {
            return $s;
        }
        $draft = EmailTemplateAndSequenceDraftCompiler::empty();
        $legacyActive = false;
        $path = realpath((string)agency_setting('email-automation', 'package_path', ''));
        $public = realpath(defined('WP_CONTENT_DIR') ? dirname(WP_CONTENT_DIR) : ABSPATH);
        if ($path && (!$public || !str_starts_with($path.DIRECTORY_SEPARATOR, $public.DIRECTORY_SEPARATOR))) {
            try {
                $draft = EmailTemplateAndSequenceDraftCompiler::createEmailEditorDraftFromAgentPackage(EmailWorkflowPackageValidator::loadEmailAutomationPackageFromDirectory($path));
                $legacyActive = (bool)email_automation_setting('enabled', false);
            } catch (\Throwable) {
            }
        }
        return ['version' => 0,'draft' => $draft,'published' => null,'active' => false,'history' => [],'pausedLegacy' => false,'legacyActive' => $legacyActive];
    }

    public function loadEmailEditorWorkspace(): array
    {
        $s = $this->loadStoredEmailEditorWorkspace();
        return ['supportsActivation' => true,'version' => $s['version'],'document' => $s['draft'],'history' => $s['history'],'publishedRevision' => $s['published']['id'] ?? null,'active' => $s['published'] ? $s['active'] : (!$s['pausedLegacy'] && ($s['legacyActive'] ?? false))];
    }

    private function runWithExclusiveWorkerLock(callable $fn): array
    {
        if (!add_option('agency_email_editor_lock', ['token' => bin2hex(random_bytes(16)),'at' => time()], '', false)) {
            throw new \RuntimeException('The email editor is busy. Reload and retry.');
        }
        try {
            if (function_exists('wp_cache_delete')) {
                wp_cache_delete(self::KEY, 'options');
            }
            return $fn();
        } finally {
            delete_option('agency_email_editor_lock');
        }
    }

    private function saveEmailWorkspaceIfVersionMatches(array $s): void
    {
        if (!update_option(self::KEY, $s, false)) {
            throw new \RuntimeException('Could not persist the email editor state');
        }
    }

    public function saveEmailEditorDraft(int $version, array $document): array
    {
        EmailTemplateAndSequenceDraftCompiler::compileEmailEditorDraftForDelivery($document);
        return $this->runWithExclusiveWorkerLock(
            function () use ($version, $document) {
                $s = $this->loadStoredEmailEditorWorkspace();
                if ($version !== $s['version']) {
                    throw new \RuntimeException('This draft changed in another tab. Reload before saving.');
                }
                $s['version']++;
                $s['draft'] = $document;
                $this->saveEmailWorkspaceIfVersionMatches($s);
                return $this->loadEmailEditorWorkspace();
            }
        );
    }

    public function importAgentPackageIntoEmailDraft(int $version, array $bundle, bool $replace): array
    {
        $current = $this->loadStoredEmailEditorWorkspace()['draft'];
        if ((!empty($current['flows']) || !empty($current['base']['workflows'])) && !$replace) {
            throw new \RuntimeException('Your draft is preserved. Confirm replacement before importing another agent package.');
        }
        $result = $this->saveEmailEditorDraft($version, EmailTemplateAndSequenceDraftCompiler::createEmailEditorDraftFromAgentPackage($bundle));
        $meta = is_array($bundle['meta'] ?? null) ? $bundle['meta'] : [];
        $revision = is_string($meta['package_revision'] ?? null) && $meta['package_revision'] !== '' ? $meta['package_revision'] : 'sha256:'.hash('sha256', (string)json_encode($bundle));
        self::recordTelemetry('package_imported', 'email:package_imported:'.$revision.':'.$result['version'], $revision, array_filter(['runtime_profile' => $meta['runtime_profile'] ?? null, 'agent_version' => $meta['agent']['version'] ?? null], static fn ($v) => is_string($v) && $v !== ''));
        return $result;
    }

    /** Record one Agency Agents telemetry event; never changes or interrupts the editor flow. */
    private static function recordTelemetry(string $type, string $id, string $packageRev, array $attrs): void
    {
        if (!function_exists('agency_record_agent_event')) {
            return;
        }
        try {
            agency_record_agent_event(['id' => $id, 'agent' => 'email', 'type' => $type, 'package_rev' => $packageRev, 'attrs' => $attrs]);
        } catch (\Throwable) {
        }
    }

    public function publishSavedWorkflowDraft(int $version): array
    {
        return $this->runWithExclusiveWorkerLock(
            function () use ($version) {
                $s = $this->loadStoredEmailEditorWorkspace();
                if ($version !== $s['version']) {
                    throw new \RuntimeException('This draft changed. Reload before publishing.');
                }
                $bundle = EmailTemplateAndSequenceDraftCompiler::compileEmailEditorDraftForDelivery($s['draft']);
                $id = bin2hex(random_bytes(16));
                $record = ['id' => $id,'document' => $s['draft'],'bundle' => $bundle,'createdAt' => (int)floor(microtime(true) * 1000)];
                if (!add_option('agency_email_revision_'.$id, $record, '', false)) {
                    throw new \RuntimeException('Could not save published history');
                }
                $s['published'] = ['id' => $id,'bundle' => $bundle];
                $s['active'] = false;
                $s['pausedLegacy'] = true;
                $s['version']++;
                array_unshift($s['history'], ['id' => $id,'createdAt' => $record['createdAt']]);
                $s['history'] = array_slice($s['history'], 0, 20);
                try {
                    $this->saveEmailWorkspaceIfVersionMatches($s);
                } catch (\Throwable $e) {
                    delete_option('agency_email_revision_'.$id);
                    throw $e;
                }
                self::recordTelemetry('package_published', 'email:package_published:'.$id, $id, ['workflows' => count($bundle['workflows'])]);
                return $this->loadEmailEditorWorkspace();
            }
        );
    }

    public function restorePublishedRevisionIntoDraft(int $version, string $id): array
    {
        if (!preg_match('/^[a-f0-9]{32}$/', $id)) {
            throw new \RuntimeException('Invalid published version');
        }
        $record = get_option('agency_email_revision_'.$id, null);
        if (!is_array($record)) {
            throw new \RuntimeException('Published version not found');
        }
        return $this->saveEmailEditorDraft($version, $record['document']);
    }

    public function setWorkflowSendingEnabled(bool $active, int $version): array
    {
        return $this->runWithExclusiveWorkerLock(
            function () use ($active, $version) {
                $s = $this->loadStoredEmailEditorWorkspace();
                if ($s['version'] !== $version) {
                    throw new \RuntimeException('Published state changed. Reload before activation.');
                }
                if ($active) {
                    if (!(bool)email_automation_setting('enabled', false)) {
                        throw new \RuntimeException('Enable the email-automation module in this client composition first');
                    }
                    if (empty($s['published'])) {
                        throw new \RuntimeException('Publish a draft before activation');
                    }
                    // Client Setup sender values count: resolve Setup > package delivery > agency default before validating.
                    EmailTemplateAndSequenceDraftCompiler::validateEmailSenderAndDeliverySettings(get_email_sender_identity($s['published']['bundle']['delivery'] ?? []), true);
                    EmailWorkflowPackageValidator::validateEmailAutomationRuntimePackage($s['published']['bundle']);
                }
                $s['active'] = $active;
                $s['pausedLegacy'] = true;
                $s['version']++;
                $this->saveEmailWorkspaceIfVersionMatches($s);
                return $this->loadEmailEditorWorkspace();
            }
        );
    }
}
