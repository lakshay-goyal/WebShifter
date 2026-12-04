<?php

declare(strict_types=1);

namespace Agency\Modules\EmailAutomation;

require_once __DIR__ . '/email-editor-workspace-repository.php';
require_once __DIR__ . '/../../marketing-data/src/marketing-dashboard-permissions.php';
/** Register the WordPress email editor screen and authorize draft editing, preview, publishing and activation. */
final class EmailMarketingDashboardController
{

    public static function currentUserCanAccessMarketingDashboard(): bool
    {
        return \Agency\Modules\MarketingData\MarketingDashboardPermissions::currentUserCanAccessMarketingDashboard();
    }

    private function requireMarketingEditorAccess(): void
    {
        if (!self::currentUserCanAccessMarketingDashboard()) {
            wp_die('Administrator access required', '', ['response' => 403]);
        }
    }

    public function registerWordPressHooks(): void
    {
        add_action('admin_menu', fn () => add_submenu_page((string) apply_filters('agency_agents_admin_menu_parent', 'tools.php'), 'Email Marketing', 'Email Marketing', \Agency\Modules\MarketingData\MarketingDashboardPermissions::getMarketingDashboardMenuCapability(), 'agency-email-marketing', [$this,'renderMarketingDashboardPage']), 20);
        add_action('admin_enqueue_scripts', [$this,'enqueueMarketingEditorAssets']);
        add_action('admin_post_agency_email_editor', [$this,'handleMarketingDashboardFormSubmission']);
        add_action('admin_post_agency_email_requeue_expired', [$this,'handleRequeueExpiredJobSubmission']);
    }

    private static function expiredJobQueue(): EmailSequenceJobQueue
    {
        require_once __DIR__ . '/email-sequence-job-queue.php';
        require_once __DIR__ . '/../../marketing-data/src/email-message-history-ledger.php';
        return new EmailSequenceJobQueue((new \Agency\Modules\MarketingData\EmailMessageHistoryLedger())->store);
    }

    /** Jobs that woke more than six hours late, with a re-queue button each (capability + nonce checked on submit). */
    public function renderExpiredJobsSection(): string
    {
        $rows = '';
        foreach (self::expiredJobQueue()->listExpiredJobs() as $job) {
            $action = esc_url(admin_url('admin-post.php'));
            $rows .= '<tr><td>' . esc_html($job['workflowId']) . '</td><td>' . esc_html($job['stepId']) . '</td><td>' . esc_html(function_exists('wp_date') ? (string) wp_date('Y-m-d H:i T', (int) $job['dueAt']) : gmdate('Y-m-d H:i', (int) $job['dueAt']) . ' UTC') . '</td><td><form method="post" action="' . $action . '"><input type="hidden" name="action" value="agency_email_requeue_expired"><input type="hidden" name="id" value="' . esc_attr($job['id']) . '">' . wp_nonce_field('agency_email_requeue_expired', '_wpnonce', true, false) . '<button class="button">Re-queue</button></form></td></tr>';
        }
        return '<h2>Expired email jobs</h2><p>Jobs more than six hours late are not sent automatically. Check the cause (for example a stopped scheduler), then re-queue.</p>'
            . ($rows ? '<table class="widefat"><thead><tr><th>Workflow</th><th>Step</th><th>Was due</th><th></th></tr></thead><tbody>' . $rows . '</tbody></table>' : '<p>No expired jobs.</p>');
    }

    public function handleRequeueExpiredJobSubmission(): void
    {
        $this->requireMarketingEditorAccess();
        check_admin_referer('agency_email_requeue_expired');
        $id = sanitize_text_field(wp_unslash($_POST['id'] ?? ''));
        try {
            self::expiredJobQueue()->requeueExpiredJob($id, time());
            $status = 'requeued';
        } catch (\Throwable) {
            $status = 'requeue-failed';
        }
        wp_safe_redirect(admin_url('tools.php?page=agency-email-marketing&email_jobs=' . $status));
        exit;
    }

    public function enqueueMarketingEditorAssets(string $hook): void
    {
        // The hook prefix follows the menu parent (Tools or Agency Agents), so match on the page slug suffix.
        if (str_ends_with($hook, '_page_agency-email-marketing')) {
            wp_enqueue_script_module('agency-email-editor', plugins_url('../assets/initialize-email-template-and-sequence-editor.mjs', __FILE__), [], '1.1.0');
        }
    }

    public function renderMarketingDashboardPage(): void
    {
        $this->requireMarketingEditorAccess();
        $state = (new EmailMarketingWorkspaceRepository())->loadEmailEditorWorkspace();
        $url = wp_nonce_url(admin_url('admin-post.php?action=agency_email_editor'), 'agency_email_editor');
        echo '<div class="wrap"><h1>Email content, design and sequences</h1><p><a href="'.esc_url(admin_url('admin.php?page=agency-marketing')).'">Customer marketing history and engagement reports</a></p><p>Save a draft, preview it, then publish. Publishing pauses sending. Client edits are stored in this WordPress database.</p><div id="agency-email-editor" data-endpoint="'.esc_url($url).'" data-sender-settings-url="'.esc_url(admin_url('admin.php?page=agency-agents&tab=email')).'"></div><script type="application/json" id="agency-email-initial">'.wp_json_encode($state, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT).'</script>'.$this->renderExpiredJobsSection().'</div>';
    }

    public function handleMarketingDashboardFormSubmission(): void
    {
        $this->requireMarketingEditorAccess();
        check_admin_referer('agency_email_editor');
        try {
            $raw = file_get_contents('php://input');
            if (strlen((string)$raw) > 10000000) {
                throw new \RuntimeException('Draft is too large');
            }
            $input = json_decode((string)$raw, true, 64, JSON_THROW_ON_ERROR);
            if (!is_array($input) || !is_int($input['version'] ?? null) || $input['version'] < 0) {
                throw new \RuntimeException('Invalid draft version');
            }
            $s = new EmailMarketingWorkspaceRepository();
            $version = $input['version'];
            $result = match($input['intent'] ?? '') {
                'reload' => $s->loadEmailEditorWorkspace(),'preview' => ['preview' => EmailTemplateAndSequenceDraftCompiler::renderEmailTemplateDraftPreview($input['document'], (string)$input['emailId'])],'save-draft' => $s->saveEmailEditorDraft($version, $input['document']),'import' => $s->importAgentPackageIntoEmailDraft($version, $input['bundle'], ($input['replace'] ?? false) === true),'publish' => $s->publishSavedWorkflowDraft($version),'restore' => $s->restorePublishedRevisionIntoDraft($version, (string)$input['id']),'activate' => $s->setWorkflowSendingEnabled(true, $version),'pause' => $s->setWorkflowSendingEnabled(false, $version),'list-expired' => ['expired' => self::expiredJobQueue()->listExpiredJobs()],'requeue-expired' => ['requeued' => self::expiredJobQueue()->requeueExpiredJob((string)($input['id'] ?? ''), time())],default => throw new \RuntimeException('Unknown editor action')
            }
            ;
            nocache_headers();
            wp_send_json($result);
        } catch (\Throwable $e) {
            wp_send_json(['error' => $e->getMessage()],400);
        }
    }
}
