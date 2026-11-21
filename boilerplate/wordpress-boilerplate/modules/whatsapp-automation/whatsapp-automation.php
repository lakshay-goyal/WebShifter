<?php
/**
 * Plugin Name: Agency WhatsApp Support Automation
 * Description: Deterministic chatbot editor and inbox for a client-owned WhatsApp Cloud API account.
 * Version: 1.0.0
 */
declare(strict_types=1);
namespace Agency\Modules\WhatsAppAutomation;
if (!defined('ABSPATH')) { exit; }
require_once __DIR__ . '/engine.php';
require_once __DIR__ . '/store.php';
require_once __DIR__ . '/provider.php';
require_once __DIR__ . '/service.php';
require_once __DIR__ . '/admin.php';

final class Plugin
{
    public const ROUTE = '/agency-whatsapp/v1/webhook';
    public function __construct(public readonly Service $service) {}
    public function boot(): void
    {
        add_action('init', [$this, 'init']);
        add_action('rest_api_init', [$this, 'routes']);
        add_action('agency_whatsapp_worker', [$this, 'work']);
        add_action('agency_whatsapp_retention', [$this, 'retention']);
        add_filter('cron_schedules', static function (array $schedules): array { $schedules['agency_whatsapp_minute'] = ['interval' => 60, 'display' => 'Every minute (WhatsApp)']; return $schedules; });
        add_filter('rest_pre_serve_request', [$this, 'serveChallenge'], 10, 4);
        (new Admin($this->service))->boot();
    }
    public function init(): void { $this->service->store->install(); if (!wp_next_scheduled('agency_whatsapp_worker')) { wp_schedule_event(time() + 30, 'agency_whatsapp_minute', 'agency_whatsapp_worker'); } if (!wp_next_scheduled('agency_whatsapp_retention')) { wp_schedule_event(time() + 45, 'agency_whatsapp_minute', 'agency_whatsapp_retention'); } }
    public function routes(): void
    {
        register_rest_route('agency-whatsapp/v1', '/webhook', [
            ['methods' => 'GET', 'permission_callback' => [$this, 'challengePermission'], 'callback' => [$this, 'challenge']],
            ['methods' => 'POST', 'permission_callback' => [$this, 'webhookPermission'], 'callback' => [$this, 'webhook']],
        ]);
    }
    private function param(\WP_REST_Request $request, string $key): string { return (string) ($request->get_param($key) ?? $request->get_param(str_replace('.', '_', $key)) ?? ''); }
    public function challengePermission(\WP_REST_Request $request): bool
    {
        try { $connection = $this->service->store->get('connection'); if (!$connection) { return false; } $credentials = Provider::decrypt($connection['credentials']); return $this->param($request, 'hub.mode') === 'subscribe' && hash_equals($credentials['verifyToken'], $this->param($request, 'hub.verify_token')) && (bool) preg_match('/^[0-9]{1,100}$/D', $this->param($request, 'hub.challenge')); } catch (\Throwable) { return false; }
    }
    public function challenge(\WP_REST_Request $request): \WP_REST_Response
    {
        if (!$this->challengePermission($request)) { return new \WP_REST_Response(['error' => 'Forbidden'], 403); }
        $this->service->store->locked(function () use ($request): void { $connection = $this->service->store->get('connection'); $credentials = Provider::decrypt($connection['credentials']); if (!hash_equals($credentials['verifyToken'], $this->param($request, 'hub.verify_token'))) { throw new \RuntimeException('Connection changed'); } $connection['webhookVerifiedAt'] = Engine::now(); $this->service->store->put('connection', 'connection', '', $connection); });
        return new \WP_REST_Response($this->param($request, 'hub.challenge'), 200, ['Content-Type' => 'text/plain', 'Cache-Control' => 'no-store']);
    }
    public function serveChallenge(bool $served, \WP_REST_Response $response, \WP_REST_Request $request, \WP_REST_Server $server): bool
    {
        if ($request->get_route() === self::ROUTE && $request->get_method() === 'GET' && $response->get_status() === 200 && is_string($response->get_data()) && preg_match('/^[0-9]{1,100}$/D', $response->get_data())) { echo esc_html($response->get_data()); return true; } return $served;
    }
    public function webhookPermission(\WP_REST_Request $request): bool
    {
        try { $raw = $request->get_body(); if (strlen($raw) > 1000000) { return false; } $connection = $this->service->store->get('connection'); if (!$connection) { return false; } $c = Provider::decrypt($connection['credentials']); return Provider::signature($raw, (string) $request->get_header('x-hub-signature-256'), $c['appSecret']); } catch (\Throwable) { return false; }
    }
    public function webhook(\WP_REST_Request $request): \WP_REST_Response
    {
        if (!$this->webhookPermission($request)) { return new \WP_REST_Response(['error' => 'Forbidden'], 403); }
        try { $connection = $this->service->store->get('connection'); $c = Provider::decrypt($connection['credentials']); $this->service->ingest(json_decode($request->get_body(), true, 512, JSON_THROW_ON_ERROR), $c); return new \WP_REST_Response(['received' => true], 200); }
        catch (\InvalidArgumentException | \JsonException $error) { return new \WP_REST_Response(['error' => 'Invalid webhook scope or payload'], 400); }
        catch (\Throwable $error) { agency_log('whatsapp-automation', 'Webhook persistence failed'); return new \WP_REST_Response(['error' => 'Persistence unavailable'], 503); }
    }
    public function work(): void { try { $this->service->work(); } catch (\Throwable $error) { agency_log('whatsapp-automation', 'Worker stopped; inspect the admin inbox and recovery status'); } }
    public function retention(): void { try { $this->service->prune(); } catch (\Throwable $error) { agency_log('whatsapp-automation', 'Retention work stopped; inspect worker recovery'); } }
}

(new Plugin(new Service(new Store())))->boot();
