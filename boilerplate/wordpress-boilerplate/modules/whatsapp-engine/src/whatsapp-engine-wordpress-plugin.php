<?php

/**
 * Plugin Name: Agency WhatsApp Engine
 * Description: Tier-neutral WhatsApp Cloud API connection, verified webhook, inbox, opt-out, queue worker and retention.
 * Version: 1.0.0
 */
declare(strict_types=1);

namespace Agency\Modules\WhatsAppEngine;

if (!defined('ABSPATH')) {
    exit;
}
require_once __DIR__ . '/whatsapp-messaging-primitives.php';
require_once __DIR__ . '/whatsapp-conversation-record-repository.php';
require_once __DIR__ . '/whatsapp-cloud-api-client.php';
require_once __DIR__ . '/whatsapp-conversation-and-message-orchestrator.php';
require_once __DIR__ . '/whatsapp-connection-and-inbox-dashboard.php';
require_once __DIR__ . '/whatsapp-store-data-erasure.php';

/** Register Meta verification/webhook routes, initialize WhatsApp storage and schedule queue/retention workers. */
final class WhatsAppEngineWordPressPlugin
{

    public const ROUTE = '/agency-whatsapp/v1/webhook';

    public function __construct(public readonly WhatsAppConversationOrchestrator $service)
    {
    }

    public function registerWordPressHooks(): void
    {
        add_action('init', [$this, 'initializeDatabaseAndScheduledJobs']);
        add_action('rest_api_init', [$this, 'registerMarketingRestApiRoutes']);
        add_action('agency_whatsapp_worker', [$this, 'processPendingProviderMessages']);
        add_action('agency_whatsapp_worker_now', [$this, 'processPendingProviderMessages']);
        add_action('agency_whatsapp_retention', [$this, 'runWhatsAppHistoryRetention']);
        add_filter('cron_schedules', static function (array $schedules): array {
            $schedules['agency_whatsapp_minute'] = ['interval' => 60, 'display' => 'Every minute (WhatsApp)'];
            return $schedules;
        });
        add_filter('rest_pre_serve_request', [$this, 'serveMetaVerificationChallengeAsPlainText'], 10, 4);
        (new WhatsAppSupportDashboardController($this->service))->registerWordPressHooks();
    }

    public function initializeDatabaseAndScheduledJobs(): void
    {
        $this->service->store->ensureDatabaseTableExists();
        if (!wp_next_scheduled('agency_whatsapp_worker')) {
            wp_schedule_event(time() + 30, 'agency_whatsapp_minute', 'agency_whatsapp_worker');
        } if (!wp_next_scheduled('agency_whatsapp_retention')) {
            wp_schedule_event(time() + 45, 'agency_whatsapp_minute', 'agency_whatsapp_retention');
        }
    }

    public function registerMarketingRestApiRoutes(): void
    {
        register_rest_route('agency-whatsapp/v1', '/webhook', [
            ['methods' => 'GET', 'permission_callback' => [$this, 'verifyMetaWebhookChallengePermission'], 'callback' => [$this, 'respondToMetaWebhookVerificationChallenge']],
            ['methods' => 'POST', 'permission_callback' => [$this, 'verifyMetaWebhookSignaturePermission'], 'callback' => [$this, 'captureVerifiedMetaWebhookEvents']],
        ]);
    }

    private function readMetaWebhookVerificationParameter(\WP_REST_Request $request, string $key): string
    {
        return (string) ($request->get_param($key) ?? $request->get_param(str_replace('.', '_', $key)) ?? '');
    }

    public function verifyMetaWebhookChallengePermission(\WP_REST_Request $request): bool
    {
        try {
            $connection = $this->service->store->findRecordById('connection');
            if (!$connection) {
                return false;
            } $credentials = WhatsAppCloudApiClient::decryptWhatsAppCloudApiCredentials($connection['credentials']);
            return $this->readMetaWebhookVerificationParameter($request, 'hub.mode') === 'subscribe' && hash_equals($credentials['verifyToken'], $this->readMetaWebhookVerificationParameter($request, 'hub.verify_token')) && (bool) preg_match('/^[0-9]{1,100}$/D', $this->readMetaWebhookVerificationParameter($request, 'hub.challenge'));
        } catch (\Throwable) {
            return false;
        }
    }

    public function respondToMetaWebhookVerificationChallenge(\WP_REST_Request $request): \WP_REST_Response
    {
        if (!$this->verifyMetaWebhookChallengePermission($request)) {
            return new \WP_REST_Response(['error' => 'Forbidden'], 403);
        }
        $this->service->store->runWithExclusiveWorkerLock(function () use ($request): void {
            $connection = $this->service->store->findRecordById('connection');
            $credentials = WhatsAppCloudApiClient::decryptWhatsAppCloudApiCredentials($connection['credentials']);
            if (!hash_equals($credentials['verifyToken'], $this->readMetaWebhookVerificationParameter($request, 'hub.verify_token'))) {
                throw new \RuntimeException('Connection changed');
            } $connection['webhookVerifiedAt'] = WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds();
            $this->service->store->saveRecord('connection', 'connection', '', $connection);
        });
        return new \WP_REST_Response($this->readMetaWebhookVerificationParameter($request, 'hub.challenge'), 200, ['Content-Type' => 'text/plain', 'Cache-Control' => 'no-store']);
    }

    public function serveMetaVerificationChallengeAsPlainText(bool $served, \WP_REST_Response $response, \WP_REST_Request $request, \WP_REST_Server $server): bool
    {
        if ($request->get_route() === self::ROUTE && $request->get_method() === 'GET' && $response->get_status() === 200 && is_string($response->get_data()) && preg_match('/^[0-9]{1,100}$/D', $response->get_data())) {
            echo esc_html($response->get_data());
            return true;
        } return $served;
    }

    public function verifyMetaWebhookSignaturePermission(\WP_REST_Request $request): bool
    {
        try {
            $raw = $request->get_body();
            if (strlen($raw) > 1000000) {
                return false;
            } $connection = $this->service->store->findRecordById('connection');
            if (!$connection) {
                return false;
            } $c = WhatsAppCloudApiClient::decryptWhatsAppCloudApiCredentials($connection['credentials']);
            return WhatsAppCloudApiClient::verifyMetaWhatsAppWebhookSignature($raw, (string) $request->get_header('x-hub-signature-256'), $c['appSecret']);
        } catch (\Throwable) {
            return false;
        }
    }

    public function captureVerifiedMetaWebhookEvents(\WP_REST_Request $request): \WP_REST_Response
    {
        if (!$this->verifyMetaWebhookSignaturePermission($request)) {
            return new \WP_REST_Response(['error' => 'Forbidden'], 403);
        }
        try {
            $connection = $this->service->store->findRecordById('connection');
            $c = WhatsAppCloudApiClient::decryptWhatsAppCloudApiCredentials($connection['credentials']);
            $this->service->recordIncomingWhatsAppWebhookEvents(json_decode($request->get_body(), true, 512, JSON_THROW_ON_ERROR), $c);
        } catch (\InvalidArgumentException | \JsonException $error) {
            return new \WP_REST_Response(['error' => 'Invalid webhook scope or payload'], 400);
        } catch (\Throwable $error) {
            agency_log('whatsapp-engine', 'Webhook persistence failed');
            return new \WP_REST_Response(['error' => 'Persistence unavailable'], 503);
        }
        $this->processRepliesInlineAfterWebhook();
        return new \WP_REST_Response(['received' => true], 200);
    }

    /**
     * Reply right after the event is durably stored instead of waiting for WP-Cron. A busy or failed
     * inline run is handed to Action Scheduler (or a single cron event); the minute cron stays as fallback.
     */
    public function processRepliesInlineAfterWebhook(): void
    {
        try {
            $this->service->processPendingProviderMessages();
        } catch (\Throwable $error) {
            agency_log('whatsapp-engine', 'Inline reply processing deferred to the background worker');
            if (function_exists('as_enqueue_async_action')) {
                as_enqueue_async_action('agency_whatsapp_worker', [], 'agency-whatsapp');
            } elseif (!wp_next_scheduled('agency_whatsapp_worker_now')) {
                wp_schedule_single_event(time(), 'agency_whatsapp_worker_now');
            }
        }
    }

    public function processPendingProviderMessages(): void
    {
        try {
            $this->service->processPendingProviderMessages();
        } catch (\Throwable $error) {
            agency_log('whatsapp-engine', 'Worker stopped; inspect the admin inbox and recovery status');
        }
    }

    public function runWhatsAppHistoryRetention(): void
    {
        try {
            $this->service->eraseExpiredWhatsAppConversationHistory();
        } catch (\Throwable $error) {
            agency_log('whatsapp-engine', 'Retention work stopped; inspect worker recovery');
        }
    }
}

// require_once keeps this to one registration whether the engine entry or whatsapp-automation loads it first.
(new WhatsAppEngineWordPressPlugin(new WhatsAppConversationOrchestrator(new WhatsAppConversationRecordRepository())))->registerWordPressHooks();
