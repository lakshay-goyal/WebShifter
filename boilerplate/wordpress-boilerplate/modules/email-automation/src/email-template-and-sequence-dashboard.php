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
        add_action('admin_menu', fn () => add_management_page('Email Marketing', 'Email Marketing', \Agency\Modules\MarketingData\MarketingDashboardPermissions::getMarketingDashboardMenuCapability(), 'agency-email-marketing', [$this,'renderMarketingDashboardPage']));
        add_action('admin_enqueue_scripts', [$this,'enqueueMarketingEditorAssets']);
        add_action('admin_post_agency_email_editor', [$this,'handleMarketingDashboardFormSubmission']);
    }

    public function enqueueMarketingEditorAssets(string $hook): void
    {
        if ($hook === 'tools_page_agency-email-marketing') {
            wp_enqueue_script_module('agency-email-editor', plugins_url('../assets/initialize-email-template-and-sequence-editor.mjs', __FILE__), [], '1.0.0');
        }
    }

    public function renderMarketingDashboardPage(): void
    {
        $this->requireMarketingEditorAccess();
        $state = (new EmailMarketingWorkspaceRepository())->loadEmailEditorWorkspace();
        $url = wp_nonce_url(admin_url('admin-post.php?action=agency_email_editor'), 'agency_email_editor');
        echo '<div class="wrap"><h1>Email content, design and sequences</h1><p><a href="tools.php?page=agency-marketing">Customer marketing history and engagement reports</a></p><p>Save a draft, preview it, then publish. Publishing pauses sending. Client edits are stored in this WordPress database.</p><div id="agency-email-editor" data-endpoint="'.esc_url($url).'"></div><script type="application/json" id="agency-email-initial">'.wp_json_encode($state, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT).'</script></div>';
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
                'reload' => $s->loadEmailEditorWorkspace(),'preview' => ['preview' => EmailTemplateAndSequenceDraftCompiler::renderEmailTemplateDraftPreview($input['document'], (string)$input['emailId'])],'save-draft' => $s->saveEmailEditorDraft($version, $input['document']),'import' => $s->importAgentPackageIntoEmailDraft($version, $input['bundle'], ($input['replace'] ?? false) === true),'publish' => $s->publishSavedWorkflowDraft($version),'restore' => $s->restorePublishedRevisionIntoDraft($version, (string)$input['id']),'activate' => $s->setWorkflowSendingEnabled(true, $version),'pause' => $s->setWorkflowSendingEnabled(false, $version),default => throw new \RuntimeException('Unknown editor action')
            }
            ;
            nocache_headers();
            wp_send_json($result);
        } catch (\Throwable $e) {
            wp_send_json(['error' => $e->getMessage()],400);
        }
    }
}
