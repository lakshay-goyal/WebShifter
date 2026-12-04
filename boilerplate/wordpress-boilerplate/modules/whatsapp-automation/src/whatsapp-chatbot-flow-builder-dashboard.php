<?php

declare(strict_types=1);

namespace Agency\Modules\WhatsAppAutomation;

require_once __DIR__ . '/../../whatsapp-engine/src/whatsapp-connection-and-inbox-dashboard.php';
require_once __DIR__ . '/whatsapp-chatbot-workflow-engine.php';

use Agency\Modules\WhatsAppEngine\WhatsAppConversationOrchestrator;
use Agency\Modules\WhatsAppEngine\WhatsAppDashboardExtension;
use Agency\Modules\WhatsAppEngine\WhatsAppSupportDashboardController;

/** One-time chatbot flow builder on Tools -> WhatsApp Support: visual editor, bundle import, draft save and publish. */
final class WhatsAppChatbotFlowBuilderDashboard implements WhatsAppDashboardExtension
{
    public function __construct(private readonly WhatsAppConversationOrchestrator $service)
    {
    }

    public function enqueueAssets(string $hook): void
    {
        if (str_ends_with((string) $hook, '_page_agency-whatsapp')) { // tools_page_ (fallback) or agency-agents_page_ (plugin hub)
            wp_enqueue_script_module('agency-whatsapp-admin', plugins_url('../assets/initialize-whatsapp-workflow-editor.mjs', __FILE__), [], '1.1.0');
        }
    }

    public function handleIntent(string $intent, array $form): bool
    {
        if ($intent === 'save') {
            $raw = (string) ($form['payload'] ?? '');
            if (!empty($_FILES['bundleFile']['size'])) {
                if ($_FILES['bundleFile']['size'] > 2000000 || !is_uploaded_file($_FILES['bundleFile']['tmp_name'])) {
                    throw new \InvalidArgumentException('Choose a bundle below 2 MB');
                } $raw = file_get_contents($_FILES['bundleFile']['tmp_name']);
            } if (strlen($raw) > 2000000) {
                throw new \InvalidArgumentException('Bundle exceeds 2 MB');
            } $this->service->saveWhatsAppWorkflowDraft(json_decode($raw, true, 512, JSON_THROW_ON_ERROR), (string) ($form['etag'] ?? ''));
            return true;
        }
        if ($intent === 'publish') {
            $this->service->publishSavedWorkflowDraft((string) ($form['etag'] ?? ''));
            return true;
        }
        return false;
    }

    public function renderSections(WhatsAppSupportDashboardController $dashboard, ?array $connection): void
    {
        $draft = $this->service->store->findRecordById('draft');
        $published = $this->service->store->findRecordById('published');
        echo '<section class="card" style="max-width:none"><h2>Design and publish your chatbot</h2><p>Save a draft before publishing. New conversations use the new version; active conversations keep their pinned version. Outbound campaigns use the separate approved-template composer below.</p>';
        $dashboard->beginMarketingDashboardActionForm('save');
        echo '<input type="hidden" name="etag" value="' . esc_attr($draft['etag'] ?? '') . '"><input id="agency-wa-payload" type="hidden" name="payload" value="' . esc_attr($draft ? wp_json_encode(WhatsAppChatbotWorkflowEngine::serializeWhatsAppWorkflowForFingerprint($draft['bundle'])) : '{}') . '">';
        if ($draft) {
            echo '<script type="application/json" id="agency-wa-initial">' . wp_json_encode(WhatsAppChatbotWorkflowEngine::serializeWhatsAppWorkflowForFingerprint($draft['bundle']), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) . '</script><div id="agency-wa-editor"></div>';
        } else {
            echo '<p>Import a runtime bundle exported from whatsapp_agent to begin editing.</p>';
        }
        echo '<p><label>Import a runtime bundle <input type="file" name="bundleFile" accept=".json,application/json"></label></p><button class="button button-primary">Save draft</button><p id="agency-wa-save-result" role="status"></p></form>';
        $dashboard->beginMarketingDashboardActionForm('publish');
        echo '<input type="hidden" name="etag" value="' . esc_attr($draft['etag'] ?? '') . '"><button class="button"' . (!$draft ? ' disabled' : '') . '>Publish saved draft</button></form>';
        $dashboard->beginMarketingDashboardActionForm(!empty($connection['active']) ? 'pause' : 'activate');
        echo '<button class="button">' . (!empty($connection['active']) ? 'Pause chatbot' : 'Activate chatbot') . '</button></form><p>Published version: ' . esc_html($published['id'] ?? 'none') . '. Chatbot: ' . (!empty($connection['active']) ? 'active' : 'paused') . '.</p></section>';
    }
}
