<?php
declare(strict_types=1);
namespace Agency\Modules\WhatsAppAgentPremium;
require_once __DIR__ . '/premium-operation-request-factory.php';
require_once __DIR__ . '/tenant-bound-premium-api-client.php';
require_once __DIR__ . '/premium-store-evidence-feed.php';
require_once __DIR__ . '/premium-admin-dashboard.php';
use Agency\Modules\WhatsAppEngine\WhatsAppConversationRecordRepository;
use Agency\Modules\WhatsAppEngine\WhatsAppConversationOrchestrator;
use Agency\Modules\WhatsAppEngine\ApprovedWhatsAppTemplateCampaignManager;
use Agency\Modules\MarketingData\MarketingHistoryRecordRepository;

/** Composition root keeps configuration and concrete WordPress dependencies together. */
final class PremiumWordPressPluginFactory
{
    public static function createServerConnection(): PremiumServerConnection
    {
        $read = static fn ($key) => (string) agency_setting('whatsapp-agent-premium', $key, '');
        return new PremiumServerConnection($read('api_url'), $read('tenant_id'), $read('viewer_token'), $read('operator_token'), $read('feed_token'));
    }
    public static function createPlugin(): PremiumWordPressPlugin
    {
        $store = new WhatsAppConversationRecordRepository();
        return new PremiumWordPressPlugin($store, new PremiumStoreEvidenceFeed(new PremiumReadOnlyRecordAdapter($store), new PremiumReadOnlyRecordAdapter(new MarketingHistoryRecordRepository())));
    }
}

/** Register the optional admin dashboard and authenticated read-only store feed. */
final class PremiumWordPressPlugin
{
    public function __construct(private readonly WhatsAppConversationRecordRepository $store, private readonly PremiumStoreEvidenceFeed $feed) {}
    public function registerWordPressHooks(): void
    {
        add_action('admin_menu', function (): void { add_submenu_page((string) apply_filters('agency_agents_admin_menu_parent', 'tools.php'), 'WhatsApp Premium', 'WhatsApp Premium', 'manage_options', 'agency-whatsapp-premium', [$this, 'renderAdminDashboard']); }, 20);
        add_action('admin_post_agency_whatsapp_premium', [$this, 'processAuthorizedDashboardAction']);
        // While Premium is enabled it owns marketing outreach; the engine's support-inbox composer defers to it.
        add_filter('agency_whatsapp_marketing_outreach_owner', static fn ($owner) => get_option('agency_whatsapp_premium_enabled', false) ? 'WhatsApp Premium' : $owner);
        add_action('rest_api_init', function (): void {
            register_rest_route('agency-whatsapp-premium/v1', '/feed', ['methods' => 'GET', 'permission_callback' => [$this, 'authorizeDataFeedRequest'], 'callback' => [$this, 'serveDataFeedPage']]);
        });
    }
    public function authorizeDataFeedRequest(\WP_REST_Request $request): bool
    {
        try {
            $connection = PremiumWordPressPluginFactory::createServerConnection();
            return (bool) get_option('agency_whatsapp_premium_enabled', false) && hash_equals('Bearer ' . $connection->feedToken, $request->get_header('authorization')) && hash_equals($connection->tenantId, (string) $request->get_param('tenant_id'));
        } catch (\Throwable) { return false; }
    }
    public function serveDataFeedPage(\WP_REST_Request $request): \WP_REST_Response
    {
        try {
            $connection = PremiumWordPressPluginFactory::createServerConnection();
            $response = new \WP_REST_Response($this->feed->collectEvidencePage($connection->tenantId, $request->get_param('cursor')), 200);
        } catch (\Throwable) { $response = new \WP_REST_Response(['error' => 'Premium feed unavailable or invalid cursor'], 400); }
        $response->header('Cache-Control', 'no-store');
        return $response;
    }
    public function renderAdminDashboard(): void
    {
        if (!current_user_can('manage_options')) { wp_die('Administrator access required', '', ['response' => 403]); }
        $configured = true; $tenant = '';
        try { $tenant = PremiumWordPressPluginFactory::createServerConnection()->tenantId; } catch (\Throwable) { $configured = false; }
        $key = 'agency_whatsapp_premium_result_' . get_current_blog_id() . '_' . get_current_user_id();
        $result = get_transient($key); delete_transient($key);
        (new PremiumAdminDashboard())->renderDashboard($configured, (bool) get_option('agency_whatsapp_premium_enabled', false), $tenant, $result ?: null);
    }
    public function processAuthorizedDashboardAction(): void
    {
        if (!current_user_can('manage_options')) { wp_die('Administrator access required', '', ['response' => 403]); }
        check_admin_referer('agency_whatsapp_premium');
        if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 128000) { wp_die('Request too large', '', ['response' => 413]); }
        $form = wp_unslash($_POST); $operationId = sanitize_key((string) ($form['operation'] ?? ''));
        $actor = 'wordpress-admin:' . get_current_user_id();
        try {
            $connection = PremiumWordPressPluginFactory::createServerConnection();
            if (in_array($operationId, ['enable', 'disable'], true)) {
                if ($operationId === 'disable') { (new TenantBoundPremiumApiClient($connection))->executeAllowedOperation('pause', [], $actor); }
                $this->store->runWithExclusiveWorkerLock(function () use ($operationId): void {
                    if ($operationId === 'enable') {
                        for ($offset = 0; ; $offset += 1000) {
                            $rows = $this->store->listRecords('outbox', null, 1000, $offset);
                            foreach ($rows as $row) { if (!empty($row['value']['campaignId']) && in_array($row['value']['state'] ?? '', ['queued','sending','held'], true)) { throw new \RuntimeException('Resolve pending support-inbox campaigns before enabling Premium outreach'); } }
                            if (count($rows) < 1000) { break; }
                        }
                    }
                    update_option('agency_whatsapp_premium_enabled', $operationId === 'enable', false);
                });
                $result = ['enabled' => $operationId === 'enable'];
            } else {
                if (!get_option('agency_whatsapp_premium_enabled', false)) { throw new \RuntimeException('Enable the configured Premium connection first'); }
                $request = (new PremiumOperationRequestFactory($connection->tenantId, $actor))->createRequest($operationId, $form);
                if ($request['operation']['confirm'] && ($form['confirm'] ?? '') !== 'yes') { throw new \RuntimeException('Confirm the reviewed action before continuing'); }
                $orchestrator = new WhatsAppConversationOrchestrator($this->store);
                if (in_array($operationId, ['handoff', 'reply'], true)) { $orchestrator->applyWhatsAppSupportInboxAction((string) $form['contact_id'], 'takeover', $actor); }
                if ($operationId === 'opt_out') { (new ApprovedWhatsAppTemplateCampaignManager($this->store))->recordWhatsAppMarketingConsent((string) $form['contact_id'], false, 'Premium dashboard marketing opt-out', $actor); }
                $result = (new TenantBoundPremiumApiClient($connection))->executeAllowedOperation($operationId, $form, $actor);
                if ($operationId === 'erase') { $orchestrator->eraseStoredCustomerHistory((string) $form['contact_id']); }
            }
            $this->store->saveRecord('premium:audit:' . bin2hex(random_bytes(12)), 'audit', '', ['action' => 'premium.' . $operationId, 'actor' => $actor, 'at' => (int) (microtime(true)*1000)]);
            $notice = ['success' => true, 'result' => $result];
        } catch (\Throwable $error) {
            agency_log('whatsapp-premium', 'Premium action failed', ['operation' => $operationId]);
            $notice = ['success' => false, 'error' => $error instanceof \JsonException ? 'Enter valid template substitution JSON' : $error->getMessage()];
        }
        set_transient('agency_whatsapp_premium_result_' . get_current_blog_id() . '_' . get_current_user_id(), $notice, 60);
        wp_safe_redirect(admin_url('tools.php?page=agency-whatsapp-premium')); exit;
    }
}
