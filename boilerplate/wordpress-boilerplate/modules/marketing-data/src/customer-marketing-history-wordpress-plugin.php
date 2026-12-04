<?php

/** Plugin Name: Agency Customer Marketing History */
declare(strict_types=1);

namespace Agency\Modules\MarketingData;

if (!defined('ABSPATH')) {
    exit;
}
require_once __DIR__ . '/customer-marketing-history-dashboard.php';
require_once __DIR__ . '/whatsapp-customer-account-linking.php';
require_once __DIR__ . '/incoming-email-query-receiver.php';
require_once __DIR__ . '/customer-marketing-privacy-requests.php';
require_once __DIR__ . '/email-customer-signals.php';
require_once __DIR__ . '/email-verified-event-dispatcher.php';
require_once __DIR__ . '/email-storefront-signed-rest-endpoints.php';
/** Register signed email callbacks, incoming/retention jobs, account linking and WordPress privacy hooks. */
final class CustomerMarketingHistoryWordPressPlugin
{

    public function registerWordPressHooks(): void
    {
        add_shortcode('agency_whatsapp_link', fn () => WhatsAppCustomerAccountLinking::renderLoggedInCustomerAccountLinkWidget());
        add_action('woocommerce_account_dashboard', static function () {
            echo WhatsAppCustomerAccountLinking::renderLoggedInCustomerAccountLinkWidget();
        });
        add_filter('cron_schedules', static function ($s) {
            $s['agency_marketing_minute'] = ['interval' => 60,'display' => 'Every minute (marketing inbox)'];
            return $s;
        });
        add_action('agency_marketing_incoming', fn () => (new IncomingEmailQueryReceiver())->processPendingProviderMessages());
        add_action('init', [$this,'initializeDatabaseAndScheduledJobs']);
        // Every selected module has loaded by now, so an authoring module can claim storefront signal capture.
        add_action('plugins_loaded', [EmailCustomerSignals::class, 'registerStorefrontCaptureUnlessOwned']);
        // Tier-neutral verified events: native WooCommerce sources fan out to whichever email tier is installed.
        add_action('plugins_loaded', [EmailVerifiedEvents::class, 'registerNativeSources']);
        add_action('rest_api_init', [new EmailStorefrontSignedEndpoints(), 'registerRoutes']);
        EmailCustomerSignals::registerOwnerSuppressionControls();
        add_action('rest_api_init', [$this,'registerMarketingRestApiRoutes']);
        add_action('agency_marketing_maintenance', [$this,'runMarketingHistoryRetentionAndReconciliation']);
        add_filter('wp_privacy_personal_data_exporters', function (array $exporters): array {
            $exporters['agency-marketing'] = ['exporter_friendly_name' => 'Customer marketing history','callback' => fn (string $email, int $page = 1) => (new CustomerMarketingPrivacyRequests())->export($email, $page)];
            return $exporters;
        });
        add_filter('wp_privacy_personal_data_erasers', function (array $erasers): array {
            $erasers['agency-marketing'] = ['eraser_friendly_name' => 'Customer marketing history','callback' => fn (string $email, int $page = 1) => (new CustomerMarketingPrivacyRequests())->erase($email, $page)];
            return $erasers;
        });
        add_action('delete_user', fn (int $id) => $this->eraseStoredCustomerHistory((string)$id));
        (new MarketingHistoryDashboardController())->registerWordPressHooks();
    }

    public function initializeDatabaseAndScheduledJobs(): void
    {
        (new MarketingHistoryRecordRepository())->ensureDatabaseTableExists();
        if (!wp_next_scheduled('agency_marketing_incoming')) {
            wp_schedule_event(time() + 30, 'agency_marketing_minute', 'agency_marketing_incoming');
        }if (!wp_next_scheduled('agency_marketing_maintenance')) {
            wp_schedule_event(time() + 60, 'hourly', 'agency_marketing_maintenance');
        }
    }

    public function verifyResendWebhookSignaturePermission(\WP_REST_Request $request): bool
    {
        $headers = [];
        foreach (['svix-id','svix-timestamp','svix-signature'] as $h) {
            $headers[$h] = (string)$request->get_header($h);
        }
        return EmailMessageHistoryLedger::verifyResendWebhookSignatureAndTimestamp($request->get_body(), $headers, (string)EmailMessageHistoryLedger::readMarketingSetting('webhook_secret', ''));
    }

    public function registerMarketingRestApiRoutes(): void
    {
        register_rest_route('agency-marketing/v1', '/receipts', ['methods' => 'POST','permission_callback' => [$this,'verifyResendWebhookSignaturePermission'],'callback' => [$this,'captureVerifiedResendEmailEvent']]);
    }

    public function captureVerifiedResendEmailEvent(\WP_REST_Request $request): \WP_REST_Response
    {
        if (!$this->verifyResendWebhookSignaturePermission($request)) {
            return new \WP_REST_Response(['error' => 'Forbidden'], 403);
        }
        try {
            $input = json_decode($request->get_body(), true, 64, JSON_THROW_ON_ERROR);
            if ((new IncomingEmailQueryReceiver())->recordProviderEmailEvent($input)) {
                return new \WP_REST_Response(null, 204);
            }$event = EmailMessageHistoryLedger::parseResendEmailEngagementEvent($input, (string)$request->get_header('svix-id'));
            if ($event) {
                (new EmailMessageHistoryLedger())->recordProviderEmailEvent($event);
            }return new \WP_REST_Response(null, 204);
        } catch (\InvalidArgumentException|\JsonException $e) {
            return new \WP_REST_Response(['error' => 'Invalid event'], 400);
        } catch (\Throwable $e) {
            agency_log('marketing-data', 'Event persistence unavailable');
            return new \WP_REST_Response(['error' => 'Persistence unavailable'], 503);
        }
    }

    public function eraseStoredCustomerHistory(string $id): void
    {
        $store = new MarketingHistoryRecordRepository();
        $links = [];
        for ($offset = 0;;$offset += 1000) {
            $batch = $store->listRecords('link', $id, 1000, $offset);
            array_push($links, ...$batch);
            if (count($batch) < 1000) {
                break;
            }
        }
        foreach ($links as $l) {
            if (class_exists('Agency\\Modules\\WhatsAppEngine\\WhatsAppConversationOrchestrator')) {
                (new \Agency\Modules\WhatsAppEngine\WhatsAppConversationOrchestrator(new \Agency\Modules\WhatsAppEngine\WhatsAppConversationRecordRepository()))->eraseStoredCustomerHistory($l['id']);
            }
        }
        (new EmailMessageHistoryLedger($store))->eraseCustomerEmailHistory($id);
    }

    /** Kept for callers of the old API; the registered exporter/eraser use CustomerMarketingPrivacyRequests. */
    public function exportCustomerMarketingPersonalData(string $email, int $page = 1): array
    {
        return (new CustomerMarketingPrivacyRequests())->export($email, $page);
    }

    public function eraseCustomerMarketingPersonalData(string $email, int $page = 1): array
    {
        return (new CustomerMarketingPrivacyRequests())->erase($email, $page);
    }

    public function runMarketingHistoryRetentionAndReconciliation(): void
    {
        try {
            $store = new MarketingHistoryRecordRepository();
            $ledger = new EmailMessageHistoryLedger($store);
            $settings = $store->findRecordById('settings');
            $cutoff = EmailMessageHistoryLedger::getCurrentTimeInMilliseconds() - max(1, min(3650, (int)($settings['retentionDays'] ?? 365))) * 86400000;
            $cursor = $store->findRecordById('maintenance-cursor') ?? ['emails' => 0,'receipts' => 0];
            $rows = $store->listRecords('email', null, 100, $cursor['emails']);
            $removed = 0;
            foreach ($rows as $r) {
                if ($r['value']['createdAt'] < $cutoff) {
                    $ledger->eraseEmailMessageAndEngagementHistory($r['value']);
                    $removed++;
                }
            }
            $cursor['emails'] = count($rows) < 100 ? 0 : $cursor['emails'] + count($rows) - $removed;
            $receipts = $store->listRecords('receipt', null, 100, $cursor['receipts']);
            $removed = 0;
            foreach ($receipts as $r) {
                if ($r['value']['receivedAt'] < EmailMessageHistoryLedger::getCurrentTimeInMilliseconds() - 14 * 86400000) {
                    $store->deleteRecordById($r['id']);
                    $removed++;
                } else {
                    $ledger->applyPendingEventsForProviderEmail($r['value']['providerId']);
                    if (!in_array($r['id'], array_column($store->listRecords('receipt', $r['value']['providerId'], 1000), 'id'), true)) {
                        $removed++;
                    }
                }
            }
            $cursor['receipts'] = count($receipts) < 100 ? 0 : max(0, $cursor['receipts'] + count($receipts) - $removed);
            $store->saveRecord('maintenance-cursor', 'maintenance', '', $cursor);
            foreach (['incoming','link-code','link-rate'] as $kind) {
                $key = 'cleanup:'.$kind;
                $position = $store->findRecordById($key) ?? ['offset' => 0];
                $batch = $store->listRecords($kind, null, 100, $position['offset']);
                $removed = 0;
                foreach ($batch as $r) {
                    $v = $r['value'];
                    $expired = $kind === 'link-code' ? $v['expiresAt'] < EmailMessageHistoryLedger::getCurrentTimeInMilliseconds() : ($kind === 'link-rate' ? $v['at'] < EmailMessageHistoryLedger::getCurrentTimeInMilliseconds() - 3600000 : $v['receivedAt'] < $cutoff);
                    if ($expired) {
                        $store->deleteRecordById($r['id']);
                        $removed++;
                    }
                }$store->saveRecord($key, 'maintenance', '', ['offset' => count($batch) < 100 ? 0 : $position['offset'] + count($batch) - $removed]);
            }
            (new IncomingEmailQueryReceiver($store))->processPendingProviderMessages();
        } catch (\Throwable $e) {
            agency_log('marketing-data','Maintenance stopped; inspect database and scheduler');
        }
    }
}
(new CustomerMarketingHistoryWordPressPlugin())->registerWordPressHooks();
