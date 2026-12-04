<?php

declare(strict_types=1);

namespace Agency\Modules\EmailAutomation;

if (!defined('ABSPATH')) {
    exit;
}
require_once __DIR__ . '/email-workflow-package-validation.php';
require_once __DIR__ . '/email-runtime-settings-and-send-policy.php';
require_once __DIR__ . '/email-woocommerce-event-adapters.php';
require_once __DIR__ . '/email-sequence-job-queue.php';
require_once __DIR__ . '/email-template-and-sequence-dashboard.php';
require_once __DIR__ . '/../../marketing-data/src/email-message-history-ledger.php';
require_once __DIR__ . '/../../marketing-data/src/email-verified-event-dispatcher.php';

/**
 * Register authenticated WordPress/WooCommerce event sources, consent settings and scheduled email delivery
 * (runtime profile email/2: contracts/agency/email/runtime-profile.v2.json).
 */
final class EmailAutomationWordPressPlugin
{
    public function __construct(private readonly \Agency\Modules\MarketingData\EmailMessageHistoryLedger $ledger = new \Agency\Modules\MarketingData\EmailMessageHistoryLedger())
    {
        $this->queue = new EmailSequenceJobQueue($this->ledger->store);
    }

    private const JOB = EmailSequenceJobQueue::JOB;
    public const ACTIVITY_JOB = 'agency_email_automation_activity_v2';
    public const DAILY_JOB = 'agency_email_automation_daily_v2';
    public const MAINTENANCE_JOB = 'agency_email_automation_maintenance_v2';
    private const RECOVERY_DEDUPE_SECONDS = 40 * 86400;
    private const FINAL_STATE_RETENTION_SECONDS = 31 * 86400;

    private EmailSequenceJobQueue $queue;
    private ?array $package = null;
    /** Overridable clock for deterministic tests. */
    public ?int $now = null;

    private function now(): int
    {
        return $this->now ?? time();
    }

    /** Agent telemetry (contracts/agency/telemetry); a no-op when the Agency Agents platform is not loaded. */
    private static function telemetry(string $type, string $id, array $job, array $attrs = []): void
    {
        if (!function_exists('agency_record_agent_event')) {
            return;
        }
        $guest = (string) ($job['guest'] ?? '');
        agency_record_agent_event([
            'id' => 'email:' . $type . ':' . $id, 'agent' => 'email', 'type' => $type,
            'workflow_id' => $job['workflow'] ?? null, 'step_id' => $job['step'] ?? null, 'package_rev' => $job['version'] ?? null,
            'customer' => $guest !== '' ? ['email' => $guest] : ['user' => (int) ($job['user'] ?? 0)],
            'attrs' => $attrs,
        ]);
    }

    public function registerWordPressHooks(): void
    {
        // This module captures consent and cart activity itself (and enrolls sequences); marketing-data's neutral capture stands down.
        if (function_exists('add_filter')) {
            add_filter('agency_email_storefront_signal_capture_owner', static fn () => 'email-automation');
        }
        (new EmailMarketingDashboardController())->registerWordPressHooks();
        if (!(bool) email_automation_setting('enabled', false)) {
            return;
        }
        add_action('woocommerce_init', [$this, 'registerBlockCheckoutMarketingConsentField']);
        add_action('wp_login', [$this, 'enrollVerifiedCustomerAfterLogin'], 10, 2);
        add_action('user_register', [$this, 'enrollNewlyRegisteredCustomer'], 20, 1);
        add_action('woocommerce_created_customer', [$this, 'enrollNewlyRegisteredCustomer'], 20, 1);
        add_action('woocommerce_checkout_create_order', [$this, 'captureGuestCheckoutMarketingConsent'], 10, 2);
        add_action('woocommerce_review_order_before_submit', [$this, 'renderGuestCheckoutMarketingConsent']);
        add_action('woocommerce_checkout_order_processed', [$this, 'captureVerifiedCustomerOrderEvent']);
        add_action('woocommerce_store_api_checkout_order_processed', [$this, 'captureWooCommerceStoreApiOrderEvent']);
        add_action('woocommerce_payment_complete', [$this, 'cancelRecoverySequencesAfterPayment']);
        add_action('woocommerce_order_status_completed', [$this, 'captureOrderShippedEvent']);
        add_action('woocommerce_product_set_stock_status', [$this, 'notifyBackInStockSubscribers'], 10, 3);
        add_action('woocommerce_variation_set_stock_status', [$this, 'notifyBackInStockSubscribers'], 10, 3);
        add_action('woocommerce_cart_updated', [$this, 'captureAuthenticatedCartActivity']);
        add_action('template_redirect', [$this, 'captureAuthenticatedCheckoutActivity']);
        add_action('template_redirect', [$this, 'handleEmailPreferencesRequest']);
        add_action('rest_api_init', [$this, 'registerStorefrontEndpoints']);
        add_action('woocommerce_edit_account_form', [$this, 'renderEmailMarketingConsentSettings']);
        add_action('woocommerce_save_account_details', [$this, 'saveCustomerEmailMarketingConsent']);
        add_action('agency_email_automation_event', [$this, 'enrollVerifiedCustomerFromCustomEvent'], 10, 4);
        // Tier-neutral verified events (signed storefront bridge) and owner/feedback suppression from marketing-data.
        add_action(\Agency\Modules\MarketingData\EmailVerifiedEvents::ACTION, [$this, 'enrollFromVerifiedMarketingEvent'], 10, 5);
        add_action('agency_email_customer_suppressed', [$this, 'cancelPendingStepsForSuppressedCustomer'], 10, 2);
        add_action(self::JOB, [$this, 'processScheduledEmailSequenceStep']);
        add_action(self::ACTIVITY_JOB, [$this, 'deriveAbandonmentAfterInactivity'], 10, 2);
        add_action(self::DAILY_JOB, [$this, 'runDailyDerivationAndCleanup']);
        add_action(self::MAINTENANCE_JOB, [$this, 'reclaimStaleProcessingSteps']);
        add_action('init', [$this, 'ensureRecurringMaintenanceScheduled']);
    }

    public function ensureRecurringMaintenanceScheduled(): void
    {
        if (function_exists('as_schedule_recurring_action') && function_exists('as_has_scheduled_action')) {
            if (!as_has_scheduled_action(self::DAILY_JOB, [], EmailSequenceJobQueue::GROUP)) {
                as_schedule_recurring_action(time() + 300, 86400, self::DAILY_JOB, [], EmailSequenceJobQueue::GROUP, true);
            }
            if (!as_has_scheduled_action(self::MAINTENANCE_JOB, [], EmailSequenceJobQueue::GROUP)) {
                as_schedule_recurring_action(time() + 60, EmailRuntimeSendPolicy::LEASE_SECONDS, self::MAINTENANCE_JOB, [], EmailSequenceJobQueue::GROUP, true);
            }
            return;
        }
        if (function_exists('wp_schedule_event')) {
            if (!wp_next_scheduled(self::DAILY_JOB)) {
                wp_schedule_event(time() + 300, 'daily', self::DAILY_JOB);
            }
            if (!wp_next_scheduled(self::MAINTENANCE_JOB)) {
                wp_schedule_event(time() + 60, 'hourly', self::MAINTENANCE_JOB);
            }
        }
    }

    private function loadPublishedOrConfiguredEmailPackage(): array
    {
        $editor = get_option(EmailMarketingWorkspaceRepository::KEY, null);
        if (is_array($editor) && !empty($editor['published'])) {
            if (empty($editor['active'])) {
                return [];
            }
            try {
                $bundle = EmailWorkflowPackageValidator::validateEmailAutomationRuntimePackage($editor['published']['bundle']);
                $bundle['delivery'] = get_email_sender_identity($bundle['delivery'] ?? []);
                EmailTemplateAndSequenceDraftCompiler::validateEmailSenderAndDeliverySettings($bundle['delivery'], true);
                $bundle['version'] = $editor['published']['id'];
                return $bundle;
            } catch (\Throwable $error) {
                agency_log('email-automation', 'Published editor package rejected', ['reason' => $error->getMessage()]);
                return [];
            }
        }
        if (is_array($editor) && !empty($editor['pausedLegacy'])) {
            return [];
        }
        if ($this->package !== null) {
            return $this->package;
        }
        $path = realpath((string) agency_setting('email-automation', 'package_path', ''));
        // Packages carry private campaign data. Refuse placement inside the public WordPress tree.
        $public = realpath(defined('WP_CONTENT_DIR') ? dirname(WP_CONTENT_DIR) : ABSPATH);
        if (!$path || !is_dir($path) || ($public && ($path === $public || str_starts_with($path, $public . DIRECTORY_SEPARATOR)))) {
            return $this->package = [];
        }
        try {
            $bundle = EmailWorkflowPackageValidator::loadEmailAutomationPackageFromDirectory($path);
            $bundle['version'] = hash('sha256', (string) json_encode($bundle));
            $identity = get_email_sender_identity([]);
            $bundle['delivery'] = !in_array('', $identity, true) ? $identity : null;
            return $this->package = $bundle;
        } catch (\Throwable $error) {
            agency_log('email-automation', 'Package rejected', ['reason' => $error->getMessage()]);
            return $this->package = [];
        }
    }

    /**
     * The bundle a job runs on. Running enrollments stay pinned to the published revision they started on;
     * the current bundle only acts as a kill switch (paused sending, or the workflow disabled/removed).
     * Legacy directory packages have no stored revisions, so replacing them still invalidates queued work.
     */
    private function resolvePinnedEmailPackage(string $version, string $workflowId): array
    {
        $current = $this->loadPublishedOrConfiguredEmailPackage();
        if (!$current) {
            return [];
        }
        if (($current['version'] ?? '') === $version) {
            return $current;
        }
        if (!preg_match('/^[a-f0-9]{32}$/D', $version)) {
            return [];
        }
        $live = null;
        foreach ($current['workflows'] as $candidate) {
            if ($candidate['workflow_id'] === $workflowId) {
                $live = $candidate;
            }
        }
        if (!$live || ($live['enabled'] ?? true) === false) {
            return [];
        }
        $record = get_option('agency_email_revision_' . $version, null);
        if (!is_array($record) || !is_array($record['bundle'] ?? null)) {
            return [];
        }
        try {
            $bundle = EmailWorkflowPackageValidator::validateEmailAutomationRuntimePackage($record['bundle']);
        } catch (\Throwable) {
            return [];
        }
        $bundle['version'] = $version;
        $bundle['delivery'] = $current['delivery'] ?? ($bundle['delivery'] ?? null);
        return $bundle;
    }

    private function inactivityDelaySeconds(): int
    {
        return max(1, min(2592000, (int) get_email_sender_identity($this->loadPublishedOrConfiguredEmailPackage()['delivery'] ?? [])['inactivitySeconds']));
    }

    private function packageHasTrigger(string $event): bool
    {
        foreach ($this->loadPublishedOrConfiguredEmailPackage()['workflows'] ?? [] as $workflow) {
            if (($workflow['trigger']['event'] ?? '') === $event && ($workflow['enabled'] ?? true) !== false) {
                return true;
            }
        }
        return false;
    }

    private static function storeCurrency(): string
    {
        return function_exists('get_woocommerce_currency') ? (string) get_woocommerce_currency() : '';
    }

    // ---- Event sources ------------------------------------------------------------------------------------------

    public function enrollVerifiedCustomerAfterLogin(string $login, \WP_User $user): void
    {
        // This event means first authenticated use of this integration, not the account creation time.
        $this->enrollCustomerInMatchingEmailSequences('customer.login', $user->ID, 'customer:' . $user->ID);
    }

    /** user_register and woocommerce_created_customer both fire for one signup; the subject dedupes to one enrollment. */
    public function enrollNewlyRegisteredCustomer(int $userId): void
    {
        $this->enrollCustomerInMatchingEmailSequences('customer.created', $userId, 'customer:' . $userId);
    }

    public function enrollVerifiedCustomerFromCustomEvent(string $event, int $userId, string $subject, array $values = []): void
    {
        if (!$userId || get_current_user_id() !== $userId || !in_array($event, ['customer.created', 'customer.subscribed', 'order.placed'], true)) {
            return;
        }
        $this->enrollCustomerInMatchingEmailSequences($event, $userId, $subject, $values);
    }

    /**
     * agency_marketing_verified_email_event subscriber. Native WooCommerce events ('woocommerce'), events this
     * module derived itself ('email-automation') and the older custom action ('custom-hook') are already enrolled
     * directly above, so only external verified sources (the signed storefront bridge) enroll here.
     */
    public function enrollFromVerifiedMarketingEvent(string $event, int $userId, string $subject, array $values = [], array $context = []): void
    {
        if (in_array((string) ($context['source'] ?? ''), ['woocommerce', 'email-automation', 'custom-hook'], true) || !$userId) {
            return;
        }
        if ($event === 'product.viewed') {
            // Browse abandonment: the same inactivity path as the signed-in storefront beacon.
            $this->recordProductViewForCustomer($userId, (int) ($values['product.id'] ?? 0));
            return;
        }
        $this->enrollCustomerInMatchingEmailSequences($event, $userId, $subject, $values);
    }

    /** Owner suppression (and bounce/complaint feedback) cancels the customer's pending sequence steps. */
    public function cancelPendingStepsForSuppressedCustomer(int|string $customer, string $reason = 'owner'): int
    {
        $customer = is_string($customer) && ctype_digit($customer) ? (int) $customer : $customer;
        $cancelled = EmailSequenceJobQueue::cancelPendingJobsForCustomer($customer);
        if (is_int($customer)) {
            foreach (['cart', 'checkout', 'product'] as $scope) {
                if (function_exists('as_unschedule_all_actions')) {
                    as_unschedule_all_actions(self::ACTIVITY_JOB, [$customer, $scope], EmailSequenceJobQueue::GROUP);
                } elseif (function_exists('wp_clear_scheduled_hook')) {
                    wp_clear_scheduled_hook(self::ACTIVITY_JOB, [$customer, $scope]);
                }
            }
        }
        agency_log('email-automation', 'Pending email steps cancelled after suppression', ['reason' => $reason, 'cancelled' => $cancelled]);
        return $cancelled;
    }

    public const BLOCK_CONSENT_FIELD = 'agency/email-marketing-consent';

    /** Block (Store API) checkout: an optional opt-in checkbox through the Additional Checkout Fields API. */
    public function registerBlockCheckoutMarketingConsentField(): void
    {
        if (!function_exists('woocommerce_register_additional_checkout_field')) {
            return;
        }
        try {
            woocommerce_register_additional_checkout_field(['id' => self::BLOCK_CONSENT_FIELD, 'label' => 'Send me marketing emails. I can unsubscribe at any time.', 'location' => 'order', 'type' => 'checkbox', 'required' => false]);
        } catch (\Throwable $error) {
            agency_log('email-automation', 'Block checkout consent field unavailable', ['reason' => $error->getMessage()]);
        }
    }

    /** True when the block checkout opt-in was ticked for this order. */
    public static function blockCheckoutConsentGiven(mixed $order): bool
    {
        if (!is_object($order) || !method_exists($order, 'get_meta')) {
            return false;
        }
        $value = null;
        if (class_exists('Automattic\\WooCommerce\\Blocks\\Package') && class_exists('Automattic\\WooCommerce\\Blocks\\Domain\\Services\\CheckoutFields')) {
            try {
                $fields = \Automattic\WooCommerce\Blocks\Package::container()->get(\Automattic\WooCommerce\Blocks\Domain\Services\CheckoutFields::class);
                $value = $fields->get_field_from_object(self::BLOCK_CONSENT_FIELD, $order, 'other');
            } catch (\Throwable) {
                $value = null;
            }
        }
        foreach (['_wc_other/', '_wc_additional/'] as $prefix) {
            if ($value === null || $value === '') {
                $value = $order->get_meta($prefix . self::BLOCK_CONSENT_FIELD, true);
            }
        }
        return in_array($value, [true, 1, '1', 'yes', 'true'], true);
    }

    /** Explicit opt-in at block checkout: guests get a consent record by address, signed-in customers their meta. */
    public function captureBlockCheckoutMarketingConsent(mixed $order): void
    {
        if (!self::blockCheckoutConsentGiven($order)) {
            return;
        }
        $userId = (int) $order->get_customer_id();
        if ($userId) {
            $before = get_user_meta($userId, 'agency_email_marketing_consent', true);
            update_user_meta($userId, 'agency_email_marketing_consent', 'yes');
            update_user_meta($userId, 'agency_email_consent_updated_at', $this->now());
            if ($before !== 'yes') {
                $this->enrollCustomerInMatchingEmailSequences('customer.subscribed', $userId, 'customer:' . $userId);
            }
            return;
        }
        $email = strtolower(trim((string) $order->get_billing_email()));
        if (is_email($email)) {
            $record = self::guestRecord($email);
            $record['consent'] = 'yes';
            $record['consent_updated_at'] = $this->now();
            $record['consent_source'] = 'block_checkout';
            update_option(self::guestKey($email), $record, false);
        }
    }

    public function captureWooCommerceStoreApiOrderEvent($order): void
    {
        $this->captureBlockCheckoutMarketingConsent($order);
        $this->captureVerifiedCustomerOrderEvent((int) $order->get_id());
    }

    /** Recipient of an order: the verified signed-in owner, or the guest billing address on a guest order. */
    private function orderRecipient(mixed $order, bool $requireCurrentUser): ?array
    {
        $customerId = (int) $order->get_customer_id();
        if ($customerId) {
            return !$requireCurrentUser || get_current_user_id() === $customerId ? ['user' => $customerId] : null;
        }
        $email = strtolower(trim((string) $order->get_billing_email()));
        return is_email($email) ? ['guest' => $email, 'first_name' => (string) $order->get_billing_first_name()] : null;
    }

    public function captureVerifiedCustomerOrderEvent(int $orderId): void
    {
        if (!function_exists('wc_get_order')) {
            return;
        }
        $order = wc_get_order($orderId);
        $recipient = $order ? $this->orderRecipient($order, true) : null;
        if (!$recipient) {
            return;
        }
        if (isset($recipient['user'])) {
            $this->recordCustomerOrderForCancellation((int) $recipient['user'], $order);
        }
        $this->enrollRecipientInMatchingEmailSequences('order.placed', $recipient, 'order:' . $orderId, EmailWooCommerceEventAdapters::orderValues($order));
    }

    public function cancelRecoverySequencesAfterPayment(int $orderId): void
    {
        $order = function_exists('wc_get_order') ? wc_get_order($orderId) : null;
        if ($order && $order->get_customer_id()) {
            $this->recordCustomerOrderForCancellation((int) $order->get_customer_id(), $order);
        }
    }

    private function recordCustomerOrderForCancellation(int $userId, mixed $order): void
    {
        update_user_meta($userId, 'agency_email_ordered_at', $this->now());
        $view = get_user_meta($userId, 'agency_email_view', true);
        if (is_array($view) && in_array((int) ($view['product_id'] ?? 0), EmailWooCommerceEventAdapters::orderProductIds($order), true)) {
            $view['converted_at'] = $this->now();
            update_user_meta($userId, 'agency_email_view', $view);
        }
    }

    /** WooCommerce "completed" means shipped/fulfilled for this runtime (fulfillment.shipped). */
    public function captureOrderShippedEvent(int $orderId): void
    {
        $order = function_exists('wc_get_order') ? wc_get_order($orderId) : null;
        $recipient = $order ? $this->orderRecipient($order, false) : null;
        if (!$recipient) {
            return;
        }
        $this->enrollRecipientInMatchingEmailSequences('fulfillment.shipped', $recipient, 'fulfillment:order-' . $orderId, EmailWooCommerceEventAdapters::fulfillmentValues($order));
    }

    public function renderGuestCheckoutMarketingConsent(): void
    {
        if (function_exists('is_user_logged_in') && is_user_logged_in()) {
            return;
        }
        echo '<p class="form-row"><label><input type="checkbox" name="agency_email_marketing_consent" value="yes"> Send me marketing emails. I can unsubscribe at any time.</label></p>';
    }

    /** Guest consent is explicit opt-in at checkout, stored per address (no WordPress user exists). */
    public function captureGuestCheckoutMarketingConsent($order, $data = []): void
    {
        if (!is_object($order) || $order->get_customer_id() || ($_POST['agency_email_marketing_consent'] ?? '') !== 'yes') {
            return;
        }
        $email = strtolower(trim((string) $order->get_billing_email()));
        if (!is_email($email)) {
            return;
        }
        $record = self::guestRecord($email);
        $record['consent'] = 'yes';
        $record['consent_updated_at'] = $this->now();
        update_option(self::guestKey($email), $record, false);
    }

    private static function guestKey(string $email): string
    {
        return 'agency_email_guest_' . hash('sha256', strtolower($email));
    }

    private static function guestRecord(string $email): array
    {
        $record = get_option(self::guestKey($email), []);
        return is_array($record) ? $record : [];
    }

    private function recordAuthenticatedCartActivity(string $scope): void
    {
        $userId = get_current_user_id();
        if (!$userId || !function_exists('WC') || !WC()->cart) {
            return;
        }
        $cart = WC()->cart;
        $quantity = (int) $cart->get_cart_contents_count();
        $snapshot = EmailWooCommerceEventAdapters::cartSnapshot($cart);
        $token = wp_generate_uuid4();
        // One bounded record per customer, overwritten in place; one pending derivation action per customer and scope.
        update_user_meta($userId, 'agency_email_activity', ['token' => $token, 'time' => $this->now(), 'count' => $quantity, 'scope' => $scope, 'products' => $snapshot['products'], 'values' => [
            "$scope.id" => $token, "$scope.line_items_count" => (string) $quantity, "$scope.recovery_url" => wc_get_cart_url(),
            "$scope.total_price" => (string) $cart->get_total('edit'), "$scope.currency" => get_woocommerce_currency(), "$scope.line_items" => $snapshot['line_items'],
        ]]);
        if ($quantity) {
            EmailSequenceJobQueue::scheduleOnce(self::ACTIVITY_JOB, [$userId, $scope], $this->now() + $this->inactivityDelaySeconds());
        }
    }

    public function captureAuthenticatedCartActivity(): void
    {
        $this->recordAuthenticatedCartActivity('cart');
    }

    public function captureAuthenticatedCheckoutActivity(): void
    {
        if (function_exists('is_checkout') && is_checkout() && !is_order_received_page() && !is_wc_endpoint_url()) {
            $this->recordAuthenticatedCartActivity('checkout');
        }
    }

    /** The single pending derivation action: enroll once the latest activity is older than the inactivity delay. */
    public function deriveAbandonmentAfterInactivity(int $userId, string $scope): void
    {
        $now = $this->now();
        $delay = $this->inactivityDelaySeconds();
        if ($scope === 'product') {
            $view = get_user_meta($userId, 'agency_email_view', true);
            if (!is_array($view) || !empty($view['converted_at']) || !empty($view['enrolled'])) {
                return;
            }
            if ((int) $view['time'] + $delay > $now) {
                EmailSequenceJobQueue::scheduleOnce(self::ACTIVITY_JOB, [$userId, 'product'], (int) $view['time'] + $delay);
                return;
            }
            if ($this->productCartedOrOrderedSince($userId, (int) $view['product_id'], (int) $view['time'])) {
                return;
            }
            $view['enrolled'] = true;
            update_user_meta($userId, 'agency_email_view', $view);
            $this->enrollCustomerInMatchingEmailSequences('product.viewed', $userId, 'product:' . $userId . ':' . $view['token'], $view['values'] ?? [], 0, 'view:' . $view['token'], (int) $view['time']);
            return;
        }
        if (!in_array($scope, ['cart', 'checkout'], true)) {
            return;
        }
        $activity = get_user_meta($userId, 'agency_email_activity', true);
        if (!is_array($activity) || ($activity['scope'] ?? '') !== $scope || empty($activity['count']) || !empty($activity['enrolled'])) {
            return;
        }
        if ((int) $activity['time'] + $delay > $now) {
            EmailSequenceJobQueue::scheduleOnce(self::ACTIVITY_JOB, [$userId, $scope], (int) $activity['time'] + $delay);
            return;
        }
        $activity['enrolled'] = true;
        update_user_meta($userId, 'agency_email_activity', $activity);
        $this->enrollCustomerInMatchingEmailSequences($scope . '.abandoned', $userId, $scope . ':' . $userId . ':' . $activity['token'], $activity['values'] ?? [], 0, (string) $activity['token'], (int) $activity['time']);
    }

    private function productCartedOrOrderedSince(int $userId, int $productId, int $since): bool
    {
        $activity = get_user_meta($userId, 'agency_email_activity', true);
        if (is_array($activity) && (int) ($activity['time'] ?? 0) >= $since && in_array($productId, $activity['products'] ?? [], true)) {
            return true;
        }
        $view = get_user_meta($userId, 'agency_email_view', true);
        return is_array($view) && !empty($view['converted_at']) && (int) ($view['product_id'] ?? 0) === $productId;
    }

    // ---- Storefront endpoints -----------------------------------------------------------------------------------

    public function registerStorefrontEndpoints(): void
    {
        // Cookie-authenticated REST: WordPress verifies the wp_rest nonce (X-WP-Nonce) before treating the user as logged in.
        $loggedIn = static fn () => is_user_logged_in();
        register_rest_route('agency-email/v1', '/notify-me', ['methods' => 'POST', 'callback' => [$this, 'handleBackInStockSubscriptionRequest'], 'permission_callback' => $loggedIn, 'args' => ['product_id' => ['type' => 'integer', 'required' => true]]]);
        register_rest_route('agency-email/v1', '/product-view', ['methods' => 'POST', 'callback' => [$this, 'handleProductViewBeacon'], 'permission_callback' => $loggedIn, 'args' => ['product_id' => ['type' => 'integer', 'required' => true]]]);
    }

    /** POST agency-email/v1/notify-me {product_id}: subscribe the signed-in customer to a back-in-stock email. */
    public function handleBackInStockSubscriptionRequest($request): array
    {
        return \Agency\Modules\MarketingData\EmailVerifiedEvents::subscribeToBackInStock(get_current_user_id(), absint($request->get_param('product_id')), $this->now());
    }

    /** Stock status became instock (WooCommerce also flips status when quantity goes from 0 to above 0). */
    public function notifyBackInStockSubscribers($productId, $status = '', $product = null): void
    {
        $productId = (int) $productId;
        if ($status !== 'instock') {
            return;
        }
        $product = is_object($product) ? $product : (function_exists('wc_get_product') ? wc_get_product($productId) : null);
        if (!$product) {
            return;
        }
        foreach (\Agency\Modules\MarketingData\EmailVerifiedEvents::consumeBackInStockSubscriptions($productId) as [$userId, $subscription]) {
            $this->enrollCustomerInMatchingEmailSequences('inventory.back_in_stock', $userId, 'inventory:' . $subscription['id'], EmailWooCommerceEventAdapters::inventoryValues((string) $subscription['id'], $product, self::storeCurrency()));
            // Observers of the tier-neutral action see the event too; this module skips its own source.
            \Agency\Modules\MarketingData\EmailVerifiedEvents::dispatch('inventory.back_in_stock', $userId, 'inventory:' . $subscription['id'], \Agency\Modules\MarketingData\EmailVerifiedEvents::inventoryValues($productId, $product), 'email-automation');
        }
    }

    /** POST agency-email/v1/product-view {product_id}: browse-abandonment beacon for the signed-in customer. */
    public function handleProductViewBeacon($request): array
    {
        return ['recorded' => $this->recordProductViewForCustomer(get_current_user_id(), absint($request->get_param('product_id')))];
    }

    /** A verified customer viewed a product: start the browse-abandonment inactivity timer. */
    public function recordProductViewForCustomer(int $userId, int $productId): bool
    {
        if (!$userId || !$productId || !$this->packageHasTrigger('product.viewed')) {
            return false;
        }
        $product = function_exists('wc_get_product') ? wc_get_product($productId) : null;
        if (!$product) {
            return false;
        }
        $token = wp_generate_uuid4();
        update_user_meta($userId, 'agency_email_view', ['token' => $token, 'time' => $this->now(), 'product_id' => $productId, 'values' => EmailWooCommerceEventAdapters::productViewValues($token, $product, self::storeCurrency())]);
        EmailSequenceJobQueue::scheduleOnce(self::ACTIVITY_JOB, [$userId, 'product'], $this->now() + $this->inactivityDelaySeconds());
        return true;
    }

    // ---- Daily derivation, cleanup and lease reclaim ------------------------------------------------------------

    /** Daily scan for customer.inactive, customer.unengaged and customer.birthday, then bounded cleanup. */
    public function runDailyDerivationAndCleanup(): array
    {
        $now = $this->now();
        $bundle = $this->loadPublishedOrConfiguredEmailPackage();
        $settings = get_email_runtime_settings();
        $counts = ['inactive' => 0, 'unengaged' => 0, 'birthday' => 0];
        $days = ['customer.inactive' => [], 'customer.unengaged' => [], 'customer.birthday' => []];
        foreach ($bundle['workflows'] ?? [] as $w) {
            $event = $w['trigger']['event'];
            if (isset($days[$event]) && ($w['enabled'] ?? true) !== false) {
                $days[$event][] = (int) ($w['trigger']['derivation']['inactive_days'] ?? $w['trigger']['derivation']['unengaged_days'] ?? 0);
            }
        }
        foreach (array_unique($days['customer.inactive']) as $n) {
            $counts['inactive'] += $this->deriveInactiveCustomers($n, $now);
        }
        foreach (array_unique($days['customer.unengaged']) as $n) {
            $counts['unengaged'] += $this->deriveUnengagedCustomers($n, $now, $settings['timezone']);
        }
        if ($days['customer.birthday']) {
            $counts['birthday'] = $this->deriveBirthdays($now, $settings['timezone']);
        }
        $counts['cleaned'] = $this->cleanupRuntimeRecords($now);
        return $counts;
    }

    private function deriveInactiveCustomers(int $days, int $now): int
    {
        if (!function_exists('wc_get_orders') || $days < 30) {
            return 0;
        }
        $statuses = ['completed', 'processing'];
        // A three-day window tolerates a missed daily run; the subject key (customer:lastOrderId) keeps it once.
        $orders = wc_get_orders(['status' => $statuses, 'limit' => 200, 'date_created' => ($now - ($days + 3) * 86400) . '...' . ($now - $days * 86400), 'return' => 'objects']);
        $enrolled = 0;
        $seen = [];
        foreach ($orders as $order) {
            $customerId = (int) $order->get_customer_id();
            if (!$customerId || isset($seen[$customerId])) {
                continue;
            }
            $seen[$customerId] = true;
            $latest = wc_get_orders(['customer_id' => $customerId, 'status' => $statuses, 'limit' => 1, 'orderby' => 'date', 'order' => 'DESC', 'return' => 'objects']);
            $last = $latest[0] ?? null;
            if (!$last || (int) $last->get_id() !== (int) $order->get_id()) {
                continue;
            }
            $created = $last->get_date_created();
            $at = is_object($created) ? (int) $created->getTimestamp() : $now;
            $since = intdiv($now - $at, 86400);
            if ($since < $days) {
                continue;
            }
            $this->enrollCustomerInMatchingEmailSequences('customer.inactive', $customerId, 'customer:' . $customerId . ':' . $last->get_id(), [
                'customer.last_order_at' => gmdate('Y-m-d\TH:i:s\Z', $at), 'customer.days_since_last_order' => (string) $since,
            ], 0, '', null, ['inactive_days' => $days]);
            $enrolled++;
        }
        return $enrolled;
    }

    private function deriveUnengagedCustomers(int $days, int $now, string $timezone): int
    {
        $cutoff = ($now - $days * 86400) * 1000;
        $byCustomer = [];
        for ($page = 0; $page < 10; $page++) {
            $rows = $this->ledger->store->listRecords('email', null, 500, $page * 500);
            foreach ($rows as $row) {
                $m = $row['value'];
                if (($m['legalClass'] ?? '') !== 'commercial' || !ctype_digit((string) ($m['customerId'] ?? '')) || empty($m['sentAt'])) {
                    continue;
                }
                $c = &$byCustomer[(int) $m['customerId']];
                $c['first'] = min($c['first'] ?? PHP_INT_MAX, (int) $m['sentAt']);
                $c['last'] = max($c['last'] ?? 0, (int) $m['sentAt']);
                $c['engaged'] = max($c['engaged'] ?? 0, (int) ($m['lastOpenedAt'] ?? 0), (int) ($m['lastClickedAt'] ?? 0));
                unset($c);
            }
            if (count($rows) < 500) {
                break;
            }
        }
        $enrolled = 0;
        foreach ($byCustomer as $customerId => $c) {
            if ($c['first'] > $cutoff || $c['last'] < $cutoff || $c['engaged'] >= $cutoff) {
                continue;
            }
            $start = intdiv($c['engaged'] ?: $c['first'], 1000);
            $date = (new \DateTimeImmutable('@' . $start))->setTimezone(new \DateTimeZone($timezone))->format('Y-m-d');
            $this->enrollCustomerInMatchingEmailSequences('customer.unengaged', $customerId, 'customer:' . $customerId . ':' . $date, $c['engaged'] ? ['customer.last_engaged_at' => gmdate('Y-m-d\TH:i:s\Z', intdiv($c['engaged'], 1000))] : [], 0, '', null, ['unengaged_days' => $days]);
            $enrolled++;
        }
        return $enrolled;
    }

    private function deriveBirthdays(int $now, string $timezone): int
    {
        if (!function_exists('get_users')) {
            return 0;
        }
        $today = (new \DateTimeImmutable('@' . $now))->setTimezone(new \DateTimeZone($timezone));
        $year = (int) $today->format('Y');
        $days = [$today->format('m-d')];
        if ($today->format('m-d') === '02-28' && !checkdate(2, 29, $year)) {
            $days[] = '02-29';
        }
        $enrolled = 0;
        foreach ($days as $md) {
            foreach (get_users(['meta_key' => 'birth_date', 'meta_value' => '-' . $md, 'meta_compare' => 'LIKE', 'number' => 500, 'fields' => 'ID']) as $userId) {
                $birth = (string) get_user_meta((int) $userId, 'birth_date', true);
                if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $birth, $m) || !checkdate((int) $m[2], (int) $m[3], (int) $m[1]) || "$m[2]-$m[3]" !== $md) {
                    continue;
                }
                $this->enrollCustomerInMatchingEmailSequences('customer.birthday', (int) $userId, 'customer:' . $userId . ':' . $year, ['customer.birth_date' => $birth]);
                $enrolled++;
            }
        }
        return $enrolled;
    }

    /** Option names with a prefix, through $wpdb (bounded). */
    private static function optionNamesWithPrefix(string $prefix, int $limit): array
    {
        global $wpdb;
        if (!is_object($wpdb) || !method_exists($wpdb, 'get_col')) {
            return [];
        }
        $like = method_exists($wpdb, 'esc_like') ? $wpdb->esc_like($prefix) . '%' : $prefix . '%';
        return (array) $wpdb->get_col($wpdb->prepare("SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s ORDER BY option_id LIMIT %d", $like, $limit));
    }

    private static function stepState(mixed $value): array
    {
        return is_array($value) ? $value + ['state' => '', 'at' => 0] : ['state' => (string) $value, 'at' => 0];
    }

    /**
     * Remove superseded runtime records: finished step states older than 31 days (and legacy string states that the
     * pre-v2 code left behind), recovery dedupe keys past their expiry, and expired-job records older than 30 days.
     */
    public function cleanupRuntimeRecords(int $now): int
    {
        $deleted = 0;
        foreach (self::optionNamesWithPrefix('agency_email_step_', 500) as $name) {
            $value = get_option($name, null);
            $state = self::stepState($value);
            $final = in_array($state['state'], ['done', 'skipped', 'expired'], true);
            if ($final && (!is_array($value) || $state['at'] < $now - self::FINAL_STATE_RETENTION_SECONDS)) {
                delete_option($name);
                $deleted++;
            }
        }
        foreach (self::optionNamesWithPrefix('agency_email_enter_', 500) as $name) {
            $value = get_option($name, null);
            if (is_array($value) && !empty($value['expires']) && $value['expires'] < $now) {
                delete_option($name);
                $deleted++;
            }
        }
        return $deleted + $this->queue->deleteExpiredJobsOlderThan(($now - 30 * 86400));
    }

    /** Maintenance: reclaim steps left `pending` past the lease; hold `submitting` ones (ambiguous provider state). */
    public function reclaimStaleProcessingSteps(): int
    {
        $reclaimed = 0;
        foreach (self::optionNamesWithPrefix('agency_email_step_', 2000) as $name) {
            $reclaimed += $this->reclaimStaleProcessingStep($name) ? 1 : 0;
        }
        return $reclaimed;
    }

    public function reclaimStaleProcessingStep(string $key): bool
    {
        $value = get_option($key, null);
        $state = self::stepState($value);
        if (!is_array($value) || $state['at'] >= $this->now() - EmailRuntimeSendPolicy::LEASE_SECONDS || !is_array($value['job'] ?? null)) {
            return false;
        }
        if ($state['state'] === 'pending') {
            return EmailSequenceJobQueue::schedule($value['job'], $this->now());
        }
        if ($state['state'] === 'submitting') {
            if (!empty($value['message'])) {
                $this->ledger->recordEmailSubmissionState((string) $value['message'], 'held');
            }
            update_option($key, ['state' => 'held', 'at' => $this->now(), 'job' => $value['job']], false);
            self::telemetry('held', (string) ($value['message'] ?? hash('sha256', $key)), $value['job'], ['reason' => 'stale_submission']);
            agency_log('email-automation', 'Stale submission held for review', ['workflow' => $value['job']['workflow'] ?? '']);
        }
        return false;
    }

    public function requeueExpiredEmailJob(string $id): bool
    {
        return $this->queue->requeueExpiredJob($id, $this->now());
    }

    public function listExpiredEmailJobs(): array
    {
        return $this->queue->listExpiredJobs();
    }

    // ---- Enrollment and delivery --------------------------------------------------------------------------------

    private function enrollCustomerInMatchingEmailSequences(string $event, int $userId, string $subject, array $values = [], int $delay = 0, string $activity = '', ?int $triggeredAt = null, array $derivation = []): void
    {
        $this->enrollRecipientInMatchingEmailSequences($event, ['user' => $userId], $subject, $values, $delay, $activity, $triggeredAt, $derivation);
    }

    private static function recipientKey(array $recipient): string
    {
        return isset($recipient['guest']) ? 'guest:' . $recipient['guest'] : (string) (int) ($recipient['user'] ?? 0);
    }

    private function enrollRecipientInMatchingEmailSequences(string $event, array $recipient, string $subject, array $values = [], int $delay = 0, string $activity = '', ?int $triggeredAt = null, array $derivation = []): void
    {
        $userId = (int) ($recipient['user'] ?? 0);
        $guest = (string) ($recipient['guest'] ?? '');
        if ((!$userId && !$guest) || ($userId && !get_user_by('id', $userId)) || ($guest && !is_email($guest)) || !preg_match('/^[a-zA-Z0-9:_-]{1,200}$/D', $subject)) {
            return;
        }
        $bundle = $this->loadPublishedOrConfiguredEmailPackage();
        foreach ($bundle['workflows'] ?? [] as $workflow) {
            if (($workflow['enabled'] ?? true) === false || $workflow['trigger']['event'] !== $event) {
                continue;
            }
            foreach ($derivation as $field => $n) {
                if ((int) ($workflow['trigger']['derivation'][$field] ?? 0) !== $n) {
                    continue 2;
                }
            }
            if ($guest && $workflow['legal_class'] === 'commercial' && (self::guestRecord($guest)['consent'] ?? '') !== 'yes') {
                continue;
            }
            $key = 'agency_email_enter_' . hash('sha256', $workflow['workflow_id'] . ':' . self::recipientKey($recipient) . ':' . $subject);
            $dedupe = $activity !== '' ? ['at' => $this->now(), 'expires' => $this->now() + self::RECOVERY_DEDUPE_SECONDS] : 'entered';
            if (!add_option($key, $dedupe, '', false)) {
                continue;
            }
            $job = ['workflow' => $workflow['workflow_id'], 'user' => $userId, 'subject' => $subject, 'step' => $workflow['start_at'], 'version' => $bundle['version'], 'values' => $values, 'triggered_at' => $triggeredAt ?? $this->now(), 'activity' => $activity, 'attempt' => 0];
            if ($guest) {
                $job['guest'] = $guest;
                $job['guest_first_name'] = (string) ($recipient['first_name'] ?? '');
            }
            if (!EmailSequenceJobQueue::schedule($job, $this->now() + $delay)) {
                delete_option($key);
            }
        }
    }

    private function hasCustomerOrderedSince(int $userId, int $since): bool
    {
        if ((int) get_user_meta($userId, 'agency_email_ordered_at', true) >= $since) {
            return true;
        }
        return function_exists('wc_get_orders') && (bool) wc_get_orders(['customer_id' => $userId, 'date_created' => '>=' . $since, 'status' => ['processing', 'completed', 'on-hold'], 'limit' => 1, 'return' => 'ids']);
    }

    /** Activity snapshots (cart/checkout token, product view token) cancel when superseded, emptied or converted. */
    private function activityIsStillCurrent(array $job): bool
    {
        $userId = (int) $job['user'];
        if (str_starts_with((string) $job['activity'], 'view:')) {
            $view = get_user_meta($userId, 'agency_email_view', true);
            return is_array($view) && 'view:' . ($view['token'] ?? '') === $job['activity'] && empty($view['converted_at'])
                && !$this->productCartedOrOrderedSince($userId, (int) ($view['product_id'] ?? 0), (int) ($view['time'] ?? 0));
        }
        $activity = get_user_meta($userId, 'agency_email_activity', true);
        return is_array($activity) && ($activity['token'] ?? '') === $job['activity'] && !empty($activity['count']);
    }

    /** Defer (reschedule) a commercial send due in quiet hours or over the global cap. Returns true when deferred. */
    private function deferForSendPolicy(array $job, array $workflow, array $recipient): bool
    {
        if ($workflow['legal_class'] !== 'commercial') {
            return false;
        }
        $now = $this->now();
        $settings = get_email_runtime_settings();
        $until = EmailRuntimeSendPolicy::quietHoursEnd($now, $settings);
        if ($until === null && !empty($workflow['frequency']['respect_global_cap'])) {
            $until = EmailRuntimeSendPolicy::capDeferralUntil($now, $this->capLog($recipient), $settings);
        }
        if ($until === null) {
            return false;
        }
        $job['deferred'] = ($job['deferred'] ?? 0) + 1;
        if (EmailSequenceJobQueue::schedule($job, $until)) {
            agency_log('email-automation', 'Send deferred by quiet hours or frequency cap', ['workflow' => $job['workflow'], 'until' => $until]);
            return true;
        }
        return false;
    }

    private function capLog(array $recipient): array
    {
        $raw = isset($recipient['guest']) ? (self::guestRecord($recipient['guest'])['cap'] ?? []) : get_user_meta((int) $recipient['user'], 'agency_email_cap_log', true);
        return EmailRuntimeSendPolicy::pruneCapLog($this->now(), $raw, get_email_runtime_settings());
    }

    private function recordCommercialSend(array $recipient): void
    {
        $log = $this->capLog($recipient);
        $log[] = $this->now();
        if (isset($recipient['guest'])) {
            $record = self::guestRecord($recipient['guest']);
            $record['cap'] = $log;
            update_option(self::guestKey($recipient['guest']), $record, false);
        } else {
            update_user_meta((int) $recipient['user'], 'agency_email_cap_log', $log);
        }
    }

    public function processScheduledEmailSequenceStep(array $job): void
    {
        if (!(bool) email_automation_setting('enabled', false) || (bool) agency_setting('email', 'disable_emails', false)) {
            return;
        }
        $now = $this->now();
        $userId = (int) ($job['user'] ?? 0);
        $guest = (string) ($job['guest'] ?? '');
        $user = $userId ? get_user_by('id', $userId) : null;
        $recipient = $guest ? ['guest' => $guest] : ['user' => $userId];
        $email = $guest ?: ($user ? $user->user_email : '');
        if ((!$user && !$guest) || !is_email($email)) {
            return;
        }
        if ($now - (int) ($job['due_at'] ?? 0) > EmailRuntimeSendPolicy::LATE_SECONDS) {
            // Never silently dropped: recorded as expired, visible and re-queueable in Tools → Email Marketing.
            self::telemetry('expired', $this->queue->recordExpiredJob($job, $now), $job, ['late_seconds' => $now - (int) ($job['due_at'] ?? 0)]);
            agency_log('email-automation', 'Late job recorded as expired', ['workflow' => $job['workflow'] ?? '', 'step' => $job['step'] ?? '']);
            return;
        }
        $bundle = $this->resolvePinnedEmailPackage((string) ($job['version'] ?? ''), (string) ($job['workflow'] ?? ''));
        $workflow = null;
        $step = null;
        foreach ($bundle['workflows'] ?? [] as $candidate) {
            if ($candidate['workflow_id'] === $job['workflow']) {
                $workflow = $candidate;
                break;
            }
        }
        if (!$workflow || ($workflow['enabled'] ?? true) === false || (!empty($workflow['max_duration']) && $now - $job['triggered_at'] > EmailWorkflowPackageValidator::parseEmailSequenceDelayInSeconds($workflow['max_duration']))) {
            return;
        }
        foreach ($workflow['steps'] as $candidate) {
            if ($candidate['id'] === $job['step']) {
                $step = $candidate;
                break;
            }
        }
        if (!$step || $step['type'] === 'exit') {
            return;
        }
        if (!empty($job['activity']) && $userId && (!$this->activityIsStillCurrent($job) || $this->hasCustomerOrderedSince($userId, (int) $job['triggered_at']))) {
            return;
        }
        if (!empty($workflow['exit_conditions']) && $userId && $this->hasCustomerOrderedSince($userId, (int) $job['triggered_at'] + 1)) {
            return;
        }
        $guestRecord = $guest ? self::guestRecord($guest) : [];
        $suppressed = $guest ? ($guestRecord['suppressed'] ?? '') === 'yes' : get_user_meta($userId, 'agency_email_suppressed', true) === 'yes';
        $consented = $guest ? ($guestRecord['consent'] ?? '') === 'yes' : get_user_meta($userId, 'agency_email_marketing_consent', true) === 'yes';
        if ($suppressed || ($workflow['legal_class'] === 'commercial' && !$consented)) {
            return;
        }
        $key = 'agency_email_step_' . hash('sha256', $job['workflow'] . ':' . ($guest ? 'guest:' . $guest : $userId) . ':' . $job['subject'] . ':' . $job['step'] . ':' . $job['version']);
        $stored = get_option($key, '');
        $state = self::stepState($stored);
        if ($state['state'] === 'pending' && is_array($stored) && $state['at'] < $now - EmailRuntimeSendPolicy::LEASE_SECONDS) {
            $state['state'] = 'reclaimed';
        }
        if (in_array($state['state'], ['pending', 'submitting', 'done', 'skipped', 'held', 'expired'], true)) {
            return;
        }
        $sentBefore = $state['state'] === 'sent';
        // A durable 'sent' state permits graph advancement after a scheduling error without resending.
        if ($step['type'] === 'send_email' && !$sentBefore && $this->deferForSendPolicy($job, $workflow, $recipient)) {
            return;
        }
        $lease = ['state' => 'pending', 'at' => $now, 'job' => $job];
        if ($state['state'] === 'reclaimed') {
            update_option($key, $lease, false);
        } elseif (!$sentBefore && !add_option($key, $lease, '', false)) {
            return;
        }
        $mark = static fn (string $s, array $extra = []) => update_option($key, ['state' => $s, 'at' => $now, 'job' => $job] + $extra, false);
        $submitting = false;
        try {
            if ($step['type'] === 'send_email' && !$sentBefore) {
                $settings = get_email_runtime_settings();
                $storeUrl = $bundle['delivery']['storeUrl'] ?? home_url('/');
                $values = array_merge($job['values'] ?? [], [
                    'customer.id' => $guest ? 'guest:' . substr(hash('sha256', $guest), 0, 24) : (string) $userId, 'customer.email' => $email,
                    'customer.first_name' => $guest ? (string) ($job['guest_first_name'] ?? '') : ($user->first_name ?: $user->display_name),
                    'store.name' => $bundle['delivery']['storeName'] ?? get_bloginfo('name'), 'store.url' => $storeUrl, 'store.postal_address' => (string) (($bundle['delivery']['postalAddress'] ?? '') ?: email_automation_setting('postal_address', '')),
                    'store.timezone' => $settings['timezone'], 'store.currency' => self::storeCurrency(),
                    'unsubscribe_url' => $guest ? $this->createSignedGuestPreferencesUrl($guest) : $this->createSignedEmailPreferencesUrl($user),
                    'preferences_url' => $bundle['delivery']['preferencesUrl'] ?? ($guest ? $this->createSignedGuestPreferencesUrl($guest) : $this->createSignedEmailPreferencesUrl($user)),
                ]);
                $values = apply_filters('agency_email_automation_variables', $values, $userId, $job['subject'], $step['email_id']);
                foreach ($workflow['variables'] ?? [] as $variable) {
                    if (($values[$variable['path']] ?? '') === '' && isset($variable['fallback'])) {
                        $values[$variable['path']] = $variable['fallback'];
                    }
                    if (!empty($variable['required']) && (!isset($values[$variable['path']]) || $values[$variable['path']] === '' || $values[$variable['path']] === null)) {
                        $mark('skipped', ['reason' => 'missing ' . $variable['path']]);
                        return;
                    }
                }
                if ($workflow['legal_class'] === 'commercial' && (!$values['store.postal_address'] || !str_starts_with((string) $values['unsubscribe_url'], 'https://'))) {
                    $mark('skipped', ['reason' => 'missing commercial footer values']);
                    return;
                }
                $messageId = hash('sha256', $key);
                $template = $bundle['emails'][$step['email_id']];
                $html = EmailRuntimeTemplateRenderer::tagStoreLinks(EmailWorkflowPackageValidator::renderEmailTemplateWithCustomerValues($template['html'], $values, true), (string) $storeUrl, $job['workflow'], $job['step'], $messageId, true);
                $text = EmailRuntimeTemplateRenderer::tagStoreLinks(EmailWorkflowPackageValidator::renderEmailTemplateWithCustomerValues($template['text'], $values, false), (string) $storeUrl, $job['workflow'], $job['step'], $messageId, false);
                $title = EmailWorkflowPackageValidator::renderEmailTemplateWithCustomerValues($template['subject'], $values, false);
                if (preg_match('/[\r\n]/', $title)) {
                    throw new \RuntimeException('Invalid subject');
                }
                // Reload merchant state before submitting mail so a concurrent pause or workflow disable stops this run.
                if (function_exists('wp_cache_delete')) {
                    wp_cache_delete(EmailMarketingWorkspaceRepository::KEY, 'options');
                }
                if (!$this->resolvePinnedEmailPackage((string) $job['version'], (string) $job['workflow'])) {
                    $mark('skipped', ['reason' => 'paused or withdrawn']);
                    return;
                }
                $alt = static function ($mailer) use ($text): void {
                    $mailer->AltBody = $text;
                };
                add_action('phpmailer_init', $alt, 999);
                $headers = ['Content-Type: text/html; charset=UTF-8'];
                $delivery = isset($bundle['delivery']) ? EmailTemplateAndSequenceDraftCompiler::validateEmailSenderAndDeliverySettings($bundle['delivery'], true) : null;
                $from = static fn () => $delivery['fromAddress'];
                $fromName = static fn () => $delivery['fromName'];
                if ($delivery) {
                    add_filter('wp_mail_from', $from, 999);
                    add_filter('wp_mail_from_name', $fromName, 999);
                    $headers[] = 'Reply-To: ' . $delivery['replyTo'];
                }
                $this->ledger->recordEmailSnapshotBeforeSending(['id' => $messageId, 'customerId' => $guest ? 'guest:' . hash('sha256', $guest) : (string) $userId, 'workflowId' => $job['workflow'], 'stepId' => $job['step'], 'templateId' => $step['email_id'], 'revision' => $job['version'], 'legalClass' => $workflow['legal_class'], 'to' => $email, 'subject' => $title, 'html' => $html, 'text' => $text]);
                $retryAfter = null;
                try {
                    $mark('submitting', ['message' => $messageId]);
                    $submitting = true;
                    $result = EmailSequenceJobQueue::submitToHttpProvider(['from' => ($delivery ? $delivery['fromName'] . ' <' . $delivery['fromAddress'] . '>' : get_bloginfo('name') . ' <' . get_option('admin_email') . '>'), 'reply_to' => $delivery['replyTo'] ?? get_option('admin_email'), 'to' => [$email], 'subject' => $title, 'html' => $html, 'text' => $text], $messageId);
                    if ($result === null) {
                        $sent = wp_mail($email, $title, $html, $headers);
                        $providerId = $sent ? 'smtp:' . $messageId : null;
                    } elseif ($result['status'] === 'accepted') {
                        $sent = true;
                        $providerId = $result['id'];
                    } else {
                        $sent = false;
                        $providerId = null;
                        $retryAfter = $result['retry_after'] ?? '';
                    }
                    if ($sent) {
                        $this->ledger->recordProviderAcceptedEmail($messageId, $providerId, $result === null);
                        self::telemetry('sent', $messageId, $job, ['template' => $step['email_id'], 'legal_class' => $workflow['legal_class'], 'provider' => $result === null ? 'smtp' : 'resend', 'attempt' => (int) ($job['attempt'] ?? 0) + 1]);
                    }
                    $submitting = false;
                } finally {
                    remove_action('phpmailer_init', $alt, 999);
                    if ($delivery) {
                        remove_filter('wp_mail_from', $from, 999);
                        remove_filter('wp_mail_from_name', $fromName, 999);
                    }
                }
                if (!$sent) {
                    // SMTP rejection or provider 429/5xx: retry (Retry-After honoured) up to three attempts, then hold.
                    $attempt = (int) ($job['attempt'] ?? 0);
                    if ($attempt < EmailRuntimeSendPolicy::MAX_ATTEMPTS - 1) {
                        $this->ledger->recordEmailSubmissionState($messageId, 'retry_pending');
                        delete_option($key);
                        $retry = $job;
                        $retry['attempt'] = $attempt + 1;
                        EmailSequenceJobQueue::schedule($retry, $now + EmailRuntimeSendPolicy::retryDelaySeconds($retryAfter, $retry['attempt'], $now));
                    } else {
                        $this->ledger->recordEmailSubmissionState($messageId, 'held');
                        $mark('held', ['reason' => 'delivery rejected after ' . EmailRuntimeSendPolicy::MAX_ATTEMPTS . ' attempts']);
                        self::telemetry('held', $messageId, $job, ['reason' => 'delivery_rejected', 'http' => (int) ($result['http'] ?? 0)]);
                    }
                    agency_log('email-automation', 'Delivery rejected', ['workflow' => $job['workflow'], 'attempt' => $attempt + 1]);
                    return;
                }
                if ($workflow['legal_class'] === 'commercial') {
                    $this->recordCommercialSend($recipient);
                }
                $mark('sent');
            }
            $next = $job;
            $next['step'] = $step['next'];
            $next['attempt'] = 0;
            if (EmailSequenceJobQueue::schedule($next, $now + ($step['type'] === 'wait' ? EmailWorkflowPackageValidator::parseEmailSequenceDelayInSeconds($step['duration']) : 0))) {
                $mark('done');
            } else {
                $mark($step['type'] === 'send_email' ? 'sent' : 'held');
                agency_log('email-automation', 'Next step could not be scheduled', ['workflow' => $job['workflow']]);
            }
        } catch (\Throwable $error) {
            // SMTP/HTTP may already have accepted a send when an exception occurs mid-submission. Hold for review.
            if (isset($messageId)) {
                $this->ledger->recordEmailSubmissionState($messageId, 'held');
            }
            $mark('held', ['reason' => $submitting ? 'ambiguous submission' : substr($error->getMessage(), 0, 200)]);
            self::telemetry('held', $messageId ?? hash('sha256', $key), $job, ['reason' => $submitting ? 'ambiguous_submission' : 'error']);
            agency_log('email-automation', 'Step held for review', ['workflow' => $job['workflow'], 'step' => $job['step']]);
        }
    }

    // ---- Preferences and consent --------------------------------------------------------------------------------

    private function createSignedEmailPreferencesUrl(\WP_User $user): string
    {
        $token = hash_hmac('sha256', $user->ID . ':' . $user->user_email, wp_salt('auth'));
        return add_query_arg(['agency_email_preferences' => $user->ID, 'token' => $token], home_url('/'));
    }

    private function createSignedGuestPreferencesUrl(string $email): string
    {
        $hash = hash('sha256', strtolower($email));
        return add_query_arg(['agency_email_guest' => $hash, 'token' => hash_hmac('sha256', 'guest:' . $hash, wp_salt('auth'))], home_url('/'));
    }

    public function handleEmailPreferencesRequest(): void
    {
        if (isset($_GET['agency_email_guest'])) {
            $this->handleGuestEmailPreferencesRequest();
            return;
        }
        if (!isset($_GET['agency_email_preferences'])) {
            return;
        }
        $userId = absint($_GET['agency_email_preferences']);
        $user = get_user_by('id', $userId);
        $actual = sanitize_text_field(wp_unslash($_GET['token'] ?? ''));
        $expected = $user ? hash_hmac('sha256', $user->ID . ':' . $user->user_email, wp_salt('auth')) : '';
        nocache_headers();
        header('Referrer-Policy: no-referrer');
        header('X-Robots-Tag: noindex');
        if (!$user || !$actual || !hash_equals($expected, $actual)) {
            wp_die('Invalid preferences link.', '', ['response' => 403]);
        }
        if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' && ($_POST['action'] ?? '') === 'unsubscribe') {
            update_user_meta($userId, 'agency_email_marketing_consent', 'no');
            self::telemetry('unsubscribed', $userId . ':' . $this->now(), ['user' => $userId], ['source' => 'preferences_link']);
            wp_die('You have unsubscribed from marketing emails.', 'Email preferences', ['response' => 200]);
        }
        // GET only displays confirmation; link scanners cannot unsubscribe a recipient.
        wp_die('<form method="post"><p>Stop marketing emails from ' . esc_html(get_bloginfo('name')) . '?</p><button name="action" value="unsubscribe">Unsubscribe</button></form>', 'Email preferences', ['response' => 200]);
    }

    private function handleGuestEmailPreferencesRequest(): void
    {
        $hash = sanitize_text_field(wp_unslash($_GET['agency_email_guest'] ?? ''));
        $actual = sanitize_text_field(wp_unslash($_GET['token'] ?? ''));
        nocache_headers();
        header('Referrer-Policy: no-referrer');
        header('X-Robots-Tag: noindex');
        if (!preg_match('/^[a-f0-9]{64}$/D', $hash) || !$actual || !hash_equals(hash_hmac('sha256', 'guest:' . $hash, wp_salt('auth')), $actual)) {
            wp_die('Invalid preferences link.', '', ['response' => 403]);
        }
        if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' && ($_POST['action'] ?? '') === 'unsubscribe') {
            $record = get_option('agency_email_guest_' . $hash, []);
            $record = is_array($record) ? $record : [];
            $record['consent'] = 'no';
            $record['consent_updated_at'] = $this->now();
            update_option('agency_email_guest_' . $hash, $record, false);
            if (function_exists('agency_record_agent_event')) {
                // Only the address hash is known here; the ref is derived from it so it never carries the address.
                agency_record_agent_event(['id' => 'email:unsubscribed:guest:' . substr($hash, 0, 24) . ':' . $this->now(), 'agent' => 'email', 'type' => 'unsubscribed', 'customer_ref' => hash('sha256', 'guest-hash:' . $hash), 'attrs' => ['source' => 'preferences_link', 'guest' => true]]);
            }
            wp_die('You have unsubscribed from marketing emails.', 'Email preferences', ['response' => 200]);
        }
        wp_die('<form method="post"><p>Stop marketing emails from ' . esc_html(get_bloginfo('name')) . '?</p><button name="action" value="unsubscribe">Unsubscribe</button></form>', 'Email preferences', ['response' => 200]);
    }

    public function renderEmailMarketingConsentSettings(): void
    {
        $checked = get_user_meta(get_current_user_id(), 'agency_email_marketing_consent', true) === 'yes';
        echo '<p><input type="hidden" name="agency_email_consent_present" value="1"><label><input type="checkbox" name="agency_email_marketing_consent" value="yes" ' . ($checked ? 'checked' : '') . '> Send me marketing emails. I can unsubscribe at any time.</label></p>';
    }

    public function saveCustomerEmailMarketingConsent(int $userId): void
    {
        // WooCommerce verifies its account-details nonce before firing this action.
        if ($userId !== get_current_user_id() || !isset($_POST['agency_email_consent_present'])) {
            return;
        }
        $before = get_user_meta($userId, 'agency_email_marketing_consent', true);
        $value = ($_POST['agency_email_marketing_consent'] ?? '') === 'yes' ? 'yes' : 'no';
        update_user_meta($userId, 'agency_email_marketing_consent', $value);
        update_user_meta($userId, 'agency_email_consent_updated_at', time());
        if ($value === 'no' && $before === 'yes') {
            self::telemetry('unsubscribed', $userId . ':' . time(), ['user' => $userId], ['source' => 'account']);
        }
        if ($value === 'yes' && $before !== 'yes') {
            $this->enrollCustomerInMatchingEmailSequences('customer.subscribed', $userId, 'customer:' . $userId);
        }
    }
}
if (!defined('AGENCY_EMAIL_AUTOMATION_NO_BOOT')) {
    (new EmailAutomationWordPressPlugin())->registerWordPressHooks();
}
