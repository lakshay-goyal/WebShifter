<?php

declare(strict_types=1);
namespace Agency\Modules\EmailAgentPremium;

require_once __DIR__.'/premium-connection-and-http-client.php';
require_once __DIR__.'/premium-state-repository.php';
require_once __DIR__.'/premium-command-controller.php';
require_once __DIR__.'/premium-snapshot-producer.php';
require_once __DIR__.'/premium-feedback-and-scheduled-jobs.php';
require_once __DIR__.'/premium-dashboard-controller.php';

use Agency\Modules\MarketingData\MarketingHistoryRecordRepository;
use Agency\Modules\MarketingData\MarketingHistoryRecordStorage;

final class PremiumPluginFactory
{
    public function connection(): PremiumConnection
    {
        return new PremiumConnection((string)agency_setting('email-agent-premium','service_url',''),
            (string)agency_setting('email-agent-premium','tenant_id',''),
            (string)agency_setting('email-agent-premium','operator_token',''),
            (string)agency_setting('email-agent-premium','snapshot_token',''),
            (bool)agency_setting('email-agent-premium','enabled',false),
            (bool)agency_setting('email-agent-premium','complete_email_ledger',false),
            (int)agency_setting('email-agent-premium','record_limit',5000));
    }
    public function create(?PremiumHttpTransport $transport = null, ?PremiumStateStorage $state = null,
        ?MarketingHistoryRecordStorage $records = null, ?PremiumCommerceSource $commerce = null): PremiumWordPressPlugin
    {
        $connection = $this->connection();
        $state ??= new WordPressPremiumStateRepository();
        $records ??= new MarketingHistoryRecordRepository();
        $client = new PremiumApiClient($connection, $transport ?? new WordPressPremiumHttpTransport());
        $feedback = new PremiumFeedbackSynchronizer($client,$records,$state);
        $commands = new PremiumCommandController($connection,$state,$client);
        $dashboard = new PremiumDashboardController($connection,$state,$client,$commands,$feedback);
        $snapshot = new PremiumSnapshotProducer($connection,$records,$commerce ?? new WordPressWooPremiumCommerceSource(),
            (int)agency_setting('email-agent-premium','history_days',180),
            (string)agency_setting('marketing-data','tracking_state','unknown'));
        return new PremiumWordPressPlugin($connection,$state,$records,$snapshot,$dashboard,
            new PremiumScheduledJobs($connection,$state,$client,$feedback));
    }
}

final class PremiumWordPressPlugin
{
    public const TICK = 'agency_email_agent_premium_tick_v1';
    public function __construct(private readonly PremiumConnection $connection, private readonly PremiumStateStorage $state,
        private readonly MarketingHistoryRecordStorage $records, private readonly PremiumSnapshotProducer $snapshot,
        private readonly PremiumDashboardController $dashboard, private readonly PremiumScheduledJobs $jobs) {}
    public function register(): void
    {
        $this->dashboard->register();
        add_filter('cron_schedules', static function (array $s): array { $s['agency_premium_fifteen_minutes'] = ['interval' => 900,'display' => 'Premium email operations']; return $s; });
        add_action('init', [$this,'initializeScheduledJobs']);
        add_action(self::TICK, [$this->jobs,'tick']);
        add_action('rest_api_init', [$this,'registerSourceRoute']);
        add_action('updated_user_meta', [$this,'captureConsentChange'],10,4);
        add_action('added_user_meta', [$this,'captureConsentChange'],10,4);
        add_action('template_redirect', [$this,'captureConsentedProductView']);
        add_action('agency_email_premium_verified_event', [$this,'recordVerifiedInteraction'],10,4);
        // Tier-neutral verified events from marketing-data (WooCommerce hooks, signed storefront bridge, daily birthdays).
        add_action('agency_marketing_verified_email_event', [$this,'recordTierNeutralVerifiedEvent'],10,5);
        add_action('delete_user', function (int $id): void { $this->eraseLocalAndQueueRemote((string)$id); });
        add_filter('wp_privacy_personal_data_erasers', function (array $erasers): array {
            $erasers['agency-email-premium'] = ['eraser_friendly_name' => 'Email Agent Premium', 'callback' => [$this,'erasePersonalData']]; return $erasers;
        });
    }
    public function initializeScheduledJobs(): void
    {
        $state = $this->state->state();
        $needed = $this->connection->configured() && (($this->connection->serverEnabled && $state['enabled']) || $state['privacy'] || $state['protection']);
        if ($needed && !wp_next_scheduled(self::TICK)) { wp_schedule_event(time()+30,'agency_premium_fifteen_minutes',self::TICK); }
        if (!$needed && wp_next_scheduled(self::TICK)) { wp_clear_scheduled_hook(self::TICK); }
    }
    public function registerSourceRoute(): void
    {
        register_rest_route('agency-email-premium/v1','/snapshot', ['methods' => 'GET',
            'permission_callback' => [$this,'canReadSourceSnapshot'], 'callback' => [$this,'sourceSnapshot']]);
    }
    public function canReadSourceSnapshot(\WP_REST_Request $request): bool
    {
        return $this->connection->serverEnabled && $this->state->state()['enabled']
            && $this->connection->verifySnapshotToken((string)$request->get_header('authorization'));
    }
    public function sourceSnapshot(\WP_REST_Request $request): \WP_REST_Response
    {
        if (!$this->canReadSourceSnapshot($request)) { return new \WP_REST_Response(['error' => 'Forbidden'],403); }
        try {
            $payload = $this->snapshot->collect();
            if (strlen(json_encode($payload, JSON_THROW_ON_ERROR)) > 20971520) { throw new \LengthException('Snapshot size limit exceeded.'); }
            return new \WP_REST_Response($payload,200,['Cache-Control' => 'no-store']);
        } catch (\LengthException $error) { return new \WP_REST_Response(['error' => 'Snapshot limit exceeded; no partial completeness asserted.'],413); }
        catch (\Throwable $error) { return new \WP_REST_Response(['error' => 'Premium source unavailable.'],503); }
    }
    public function recordVerifiedInteraction(string $kind, int $userId, array $properties = [], string $dedupeKey = ''): void
    {
        if (!$this->connection->serverEnabled || !$this->state->state()['enabled'] || !$userId || !get_user_by('id',$userId)) { return; }
        // This hook is server-only. Callers must verify identity/event provenance before invoking it.
        $allowed = ['subscribed','unsubscribed','viewed','order.placed','quote.requested','account.approved',
            'birthday','anniversary','reward.earned','referral.completed','price.dropped','back_in_stock'];
        if (!in_array($kind,$allowed,true)) { throw new \InvalidArgumentException('Unsupported verified premium event.'); }
        $clean = [];
        foreach (['product_id','previous_price','current_price','requested_notification','order_id','reward_id','referral_id','quote_id'] as $key) {
            if (isset($properties[$key]) && (is_bool($properties[$key]) || is_string($properties[$key]) || is_int($properties[$key]))) {
                $clean[$key] = is_string($properties[$key]) ? substr($properties[$key],0,200) : $properties[$key];
            }
        }
        $now = time();
        $id = 'wordpress-premium-event:'.hash('sha256',$kind.':'.$userId.':'.($dedupeKey !== '' ? $dedupeKey : bin2hex(random_bytes(16))));
        $this->records->insertRecordIfMissing($id,'premium-event',(string)$userId,
            ['id' => $id, 'kind' => $kind, 'occurred_at' => gmdate('Y-m-d\TH:i:s\Z',$now),
                'customer_id' => (string)$userId,'source' => 'wordpress-verified-event', 'properties' => $clean === [] ? (object)[] : $clean]);
    }
    /** Map an agency_marketing_verified_email_event to a premium event kind; events premium does not use are ignored. */
    public function recordTierNeutralVerifiedEvent(string $event, int $userId, string $subject, array $values = [], array $context = []): void
    {
        $kind = ['order.placed' => 'order.placed', 'customer.subscribed' => 'subscribed', 'product.viewed' => 'viewed',
            'inventory.back_in_stock' => 'back_in_stock', 'customer.birthday' => 'birthday'][$event] ?? null;
        if ($kind === null || ($kind === 'viewed' && get_user_meta($userId,'agency_email_marketing_consent',true) !== 'yes')) { return; }
        $properties = [];
        if (isset($values['order.id']) && is_string($values['order.id'])) { $properties['order_id'] = $values['order.id']; }
        foreach (['product.id','inventory.product_id'] as $key) {
            if (isset($values[$key]) && is_string($values[$key])) { $properties['product_id'] = $values[$key]; }
        }
        if ($kind === 'back_in_stock') { $properties['requested_notification'] = true; }
        // The subject is stable per real-world event, so WooCommerce + bridge duplicates collapse to one record.
        $this->recordVerifiedInteraction($kind,$userId,$properties,$event.':'.$subject);
    }
    public function captureConsentChange(mixed $metaId, int $userId, string $key, mixed $value): void
    {
        if ($key !== 'agency_email_marketing_consent' || !in_array($value,['yes','no'],true)) { return; }
        $this->recordVerifiedInteraction($value === 'yes' ? 'subscribed' : 'unsubscribed',$userId,[],(string)$metaId.':'.time().':'.$value);
    }
    public function captureConsentedProductView(): void
    {
        if (!(bool)agency_setting('email-agent-premium','capture_browse_events',false) || !function_exists('is_product') || !is_product()) { return; }
        $userId = get_current_user_id();
        if (!$userId || get_user_meta($userId,'agency_email_marketing_consent',true) !== 'yes') { return; }
        $name = (string)agency_config('consent','cookie_name','agency_consent');
        $cookie = isset($_COOKIE[$name]) && is_string($_COOKIE[$name]) ? json_decode(rawurldecode(wp_unslash($_COOKIE[$name])),true) : null;
        if (!is_array($cookie) || ($cookie['categories']['marketing'] ?? false) !== true) { return; }
        $productId = get_queried_object_id();
        if (!$productId || !wc_get_product($productId)) { return; }
        $this->recordVerifiedInteraction('viewed',$userId,['product_id' => (string)$productId],$productId.':'.gmdate('YmdH'));
    }
    public function eraseLocalAndQueueRemote(string $id): void
    {
        $this->records->deleteRecordsByParentId($id);
        $this->jobs->queuePrivacyErasure($id);
        $this->initializeScheduledJobs();
    }
    public function erasePersonalData(string $email, int $page = 1): array
    {
        $user = get_user_by('email',$email);
        if (!$user) { return ['items_removed' => false,'items_retained' => false,'messages' => [],'done' => true]; }
        $this->eraseLocalAndQueueRemote((string)$user->ID);
        return ['items_removed' => true,'items_retained' => $this->connection->configured(),
            'messages' => $this->connection->configured() ? ['Premium privacy propagation queued; inspect pending privacy status until acknowledged.'] : [], 'done' => true];
    }
}
