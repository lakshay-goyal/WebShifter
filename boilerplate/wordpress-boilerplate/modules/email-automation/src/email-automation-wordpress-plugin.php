<?php

declare(strict_types=1);

namespace Agency\Modules\EmailAutomation;

if (!defined('ABSPATH')) {
    exit;
}
require_once __DIR__ . '/email-workflow-package-validation.php';
require_once __DIR__ . '/email-template-and-sequence-dashboard.php';
require_once __DIR__ . '/../../marketing-data/src/email-message-history-ledger.php';

/** Register authenticated WordPress/WooCommerce event sources, consent settings and scheduled email delivery. */
final class EmailAutomationWordPressPlugin
{

    public function __construct(private readonly \Agency\Modules\MarketingData\EmailMessageHistoryLedger $ledger = new \Agency\Modules\MarketingData\EmailMessageHistoryLedger())
    {
    }

    private const JOB = 'agency_email_automation_step_v1';

    private ?array $package = null;


    public function registerWordPressHooks(): void
    {
        (new EmailMarketingDashboardController())->registerWordPressHooks();
        if (!(bool) agency_config('email-automation', 'enabled', false)) {
            return;
        }
        add_action('wp_login', [$this, 'enrollVerifiedCustomerAfterLogin'], 10, 2);
        add_action('woocommerce_checkout_order_processed', [$this, 'captureVerifiedCustomerOrderEvent']);
        add_action('woocommerce_store_api_checkout_order_processed', [$this, 'captureWooCommerceStoreApiOrderEvent']);
        add_action('woocommerce_payment_complete', [$this, 'cancelRecoverySequencesAfterPayment']);
        add_action('woocommerce_cart_updated', [$this, 'captureAuthenticatedCartActivity']);
        add_action('template_redirect', [$this, 'captureAuthenticatedCheckoutActivity']);
        add_action('template_redirect', [$this, 'handleEmailPreferencesRequest']);
        add_action('woocommerce_edit_account_form', [$this, 'renderEmailMarketingConsentSettings']);
        add_action('woocommerce_save_account_details', [$this, 'saveCustomerEmailMarketingConsent']);
        add_action('agency_email_automation_event', [$this, 'enrollVerifiedCustomerFromCustomEvent'], 10, 4);
        add_action(self::JOB, [$this, 'processScheduledEmailSequenceStep']);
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
                EmailTemplateAndSequenceDraftCompiler::validateEmailSenderAndDeliverySettings($bundle['delivery'] ?? [], true);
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
            return $this->package = $bundle;
        } catch (\Throwable $error) {
            agency_log('email-automation', 'Package rejected', ['reason' => $error->getMessage()]);
            return $this->package = [];
        }
    }


    public function enrollVerifiedCustomerAfterLogin(string $login, \WP_User $user): void
    {
        $this->enrollCustomerInMatchingEmailSequences('customer.login', $user->ID, 'customer:' . $user->ID);
        // This event means first authenticated use of this integration, not the account creation time.
    }

    public function enrollVerifiedCustomerFromCustomEvent(string $event, int $userId, string $subject, array $values = []): void
    {
        if (!$userId || get_current_user_id() !== $userId || !in_array($event, ['customer.created', 'customer.subscribed', 'order.placed'], true)) {
            return;
        }
        $this->enrollCustomerInMatchingEmailSequences($event, $userId, $subject, $values);
    }

    public function captureWooCommerceStoreApiOrderEvent($order): void
    {
        $this->captureVerifiedCustomerOrderEvent((int) $order->get_id());
    }

    public function captureVerifiedCustomerOrderEvent(int $orderId): void
    {
        if (!function_exists('wc_get_order')) {
            return;
        }
        $order = wc_get_order($orderId);
        $userId = get_current_user_id();
        if (!$order || !$userId || (int) $order->get_customer_id() !== $userId) {
            return;
        }
        update_user_meta($userId, 'agency_email_ordered_at', time());
        $this->enrollCustomerInMatchingEmailSequences('order.placed', $userId, 'order:' . $orderId, [
            'order.id' => (string) $orderId, 'order.number' => (string) $order->get_order_number(),
            'order.status_url' => $order->get_view_order_url(), 'order.total_price' => (string) $order->get_total(), 'order.currency' => $order->get_currency(),
        ]);
    }

    public function cancelRecoverySequencesAfterPayment(int $orderId): void
    {
        $order = function_exists('wc_get_order') ? wc_get_order($orderId) : null;
        if ($order && $order->get_customer_id()) {
            update_user_meta((int) $order->get_customer_id(), 'agency_email_ordered_at', time());
        }
    }

    private function recordAuthenticatedCartActivity(string $scope): void
    {
        $userId = get_current_user_id();
        if (!$userId || !function_exists('WC') || !WC()->cart) {
            return;
        }
        $token = wp_generate_uuid4();
        $quantity = (int) WC()->cart->get_cart_contents_count();
        update_user_meta($userId, 'agency_email_activity', ['token' => $token, 'time' => time(), 'count' => $quantity, 'scope' => $scope]);
        if (!$quantity) {
            return;
        }
        $this->enrollCustomerInMatchingEmailSequences($scope . '.abandoned', $userId, $scope . ':' . $userId . ':' . $token, [
            "$scope.id" => $token, "$scope.line_items_count" => (string) $quantity, "$scope.recovery_url" => wc_get_cart_url(),
            "$scope.total_price" => (string) WC()->cart->get_total('edit'), "$scope.currency" => get_woocommerce_currency(),
        ], max(1, min(2592000, (int) ($this->loadPublishedOrConfiguredEmailPackage()['delivery']['inactivitySeconds'] ?? agency_setting('email-automation', 'inactivity_delay_seconds', 3600)))), $token);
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


    private function enrollCustomerInMatchingEmailSequences(string $event, int $userId, string $subject, array $values = [], int $delay = 0, string $activity = ''): void
    {
        if (!$userId || !get_user_by('id', $userId) || !preg_match('/^[a-zA-Z0-9:_-]{1,200}$/', $subject)) {
            return;
        }
        $bundle = $this->loadPublishedOrConfiguredEmailPackage();
        foreach ($bundle['workflows'] ?? [] as $workflow) {
            if (($workflow['enabled'] ?? true) === false) {
                continue;
            }
            if ($workflow['trigger']['event'] !== $event) {
                continue;
            }
            $key = 'agency_email_enter_' . hash('sha256', $workflow['workflow_id'] . ':' . $userId . ':' . $subject);
            if (!add_option($key, 'entered', '', false)) {
                continue;
            }
            $job = ['workflow' => $workflow['workflow_id'], 'user' => $userId, 'subject' => $subject, 'step' => $workflow['start_at'], 'version' => $bundle['version'], 'values' => $values, 'triggered_at' => time(), 'activity' => $activity, 'attempt' => 0];
            if (!$this->scheduleEmailSequenceStep($job, time() + $delay)) {
                delete_option($key);
            }
        }
    }

    private function scheduleEmailSequenceStep(array $job, int $when): bool
    {
        $job['due_at'] = $when;
        if (function_exists('as_schedule_single_action')) {
            if (function_exists('as_has_scheduled_action') && as_has_scheduled_action(self::JOB, [$job], 'agency-email-automation')) {
                return true;
            }
            return (bool) as_schedule_single_action($when, self::JOB, [$job], 'agency-email-automation', true);
        }
        if (wp_next_scheduled(self::JOB, [$job])) {
            return true;
        }
        return wp_schedule_single_event($when, self::JOB, [$job]) === true;
    }

    public function processScheduledEmailSequenceStep(array $job): void
    {
        if (!(bool) agency_config('email-automation', 'enabled', false) || (bool) agency_setting('email', 'disable_emails', false)) {
            return;
        }
        $bundle = $this->loadPublishedOrConfiguredEmailPackage();
        $userId = (int) ($job['user'] ?? 0);
        $user = get_user_by('id', $userId);
        if (!$user || !is_email($user->user_email) || ($bundle['version'] ?? '') !== ($job['version'] ?? '') || time() - ($job['due_at'] ?? 0) > 21600) {
            return;
        }
        $workflow = null;
        $step = null;
        foreach ($bundle['workflows'] as $candidate) {
            if ($candidate['workflow_id'] === $job['workflow']) {
                $workflow = $candidate;
                break;
            }
        }
        if (!$workflow || ($workflow['enabled'] ?? true) === false || (!empty($workflow['max_duration']) && time() - $job['triggered_at'] > EmailWorkflowPackageValidator::parseEmailSequenceDelayInSeconds($workflow['max_duration']))) {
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
        if (!empty($job['activity'])) {
            $activity = get_user_meta($userId, 'agency_email_activity', true);
            if (!is_array($activity) || ($activity['token'] ?? '') !== $job['activity'] || empty($activity['count']) || (int) get_user_meta($userId, 'agency_email_ordered_at', true) >= $job['triggered_at']) {
                return;
            }
            if (function_exists('wc_get_orders') && wc_get_orders(['customer_id' => $userId, 'date_created' => '>=' . $job['triggered_at'], 'status' => ['processing', 'completed', 'on-hold'], 'limit' => 1, 'return' => 'ids'])) {
                return;
            }
        }
        if (get_user_meta($userId, 'agency_email_suppressed', true) === 'yes' || ($workflow['legal_class'] === 'commercial' && get_user_meta($userId, 'agency_email_marketing_consent', true) !== 'yes')) {
            return;
        }
        $key = 'agency_email_step_' . hash('sha256', $job['workflow'] . ':' . $userId . ':' . $job['subject'] . ':' . $job['step'] . ':' . $job['version']);
        $state = get_option($key, '');
        if ($state === 'pending' || $state === 'done') {
            return;
        }
        // A durable 'sent' state permits graph advancement after a scheduling error without resending.
        if ($state !== 'sent' && !add_option($key, 'pending', '', false)) {
            return;
        }
        try {
            if ($step['type'] === 'send_email' && $state !== 'sent') {
                $values = array_merge($job['values'], [
                    'customer.id' => (string) $userId, 'customer.email' => $user->user_email, 'customer.first_name' => $user->first_name ?: $user->display_name,
                    'store.name' => $bundle['delivery']['storeName'] ?? get_bloginfo('name'), 'store.url' => $bundle['delivery']['storeUrl'] ?? home_url('/'), 'store.postal_address' => (string) ($bundle['delivery']['postalAddress'] ?? agency_setting('email-automation', 'postal_address', '')),
                    'unsubscribe_url' => $this->createSignedEmailPreferencesUrl($user), 'preferences_url' => $bundle['delivery']['preferencesUrl'] ?? $this->createSignedEmailPreferencesUrl($user),
                ]);
                $values = apply_filters('agency_email_automation_variables', $values, $userId, $job['subject'], $step['email_id']);
                foreach ($workflow['variables'] ?? [] as $variable) {
                    if (empty($values[$variable['path']]) && isset($variable['fallback'])) {
                        $values[$variable['path']] = $variable['fallback'];
                    }
                    if (!empty($variable['required']) && (!isset($values[$variable['path']]) || $values[$variable['path']] === '')) {
                        update_option($key, 'skipped', false);
                        return;
                    }
                }
                if ($workflow['legal_class'] === 'commercial' && (!$values['store.postal_address'] || !str_starts_with($values['unsubscribe_url'], 'https://'))) {
                    update_option($key, 'skipped', false);
                    return;
                }
                $email = $bundle['emails'][$step['email_id']];
                $html = EmailWorkflowPackageValidator::renderEmailTemplateWithCustomerValues($email['html'], $values, true);
                $text = EmailWorkflowPackageValidator::renderEmailTemplateWithCustomerValues($email['text'], $values, false);
                $title = EmailWorkflowPackageValidator::renderEmailTemplateWithCustomerValues($email['subject'], $values, false);
                if (preg_match('/[\r\n]/', $title)) {
                    throw new \RuntimeException('Invalid subject');
                }
                // Reload merchant state before submitting mail so a concurrent publish/pause stops this version.
                if (function_exists('wp_cache_delete')) {
                    wp_cache_delete(EmailMarketingWorkspaceRepository::KEY, 'options');
                }
                $currentPackage = $this->loadPublishedOrConfiguredEmailPackage();
                if (($currentPackage['version'] ?? '') !== $job['version']) {
                    update_option($key, 'skipped', false);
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
                $messageId = hash('sha256', $key);
                $this->ledger->recordEmailSnapshotBeforeSending(['id' => $messageId,'customerId' => (string)$userId,'workflowId' => $job['workflow'],'stepId' => $job['step'],'templateId' => $step['email_id'],'revision' => $job['version'],'legalClass' => $workflow['legal_class'],'to' => $user->user_email,'subject' => $title,'html' => $html,'text' => $text]);
                try {
                    $providerId = $this->ledger->sendProviderMessage(['from' => ($delivery ? $delivery['fromName'].' <'.$delivery['fromAddress'].'>' : get_bloginfo('name').' <'.get_option('admin_email').'>'),'reply_to' => $delivery['replyTo'] ?? get_option('admin_email'),'to' => [$user->user_email],'subject' => $title,'html' => $html,'text' => $text], $messageId);
                    $sent = $providerId !== null ? true : wp_mail($user->user_email, $title, $html, $headers);
                    if ($sent) {
                        $this->ledger->recordProviderAcceptedEmail($messageId, $providerId ?? ('smtp:'.$messageId), $providerId === null);
                    }
                } finally {
                    remove_action('phpmailer_init', $alt, 999);
                    if ($delivery) {
                        remove_filter('wp_mail_from', $from, 999);
                        remove_filter('wp_mail_from_name', $fromName, 999);
                    }
                }
                if (!$sent) {
                    $this->ledger->recordEmailSubmissionState($messageId, $job['attempt'] < 2 ? 'retry_pending' : 'submission_failed');
                    delete_option($key);
                    if ($job['attempt'] < 2) {
                        $job['attempt']++;
                        $this->scheduleEmailSequenceStep($job, time() + 60 * (2 ** ($job['attempt'] - 1)));
                    }
                    agency_log('email-automation', 'Delivery rejected', ['workflow' => $job['workflow'], 'attempt' => $job['attempt']]);
                    return;
                }
                update_option($key, 'sent', false);
            }
            $next = $job;
            $next['step'] = $step['next'];
            $next['attempt'] = 0;
            if ($this->scheduleEmailSequenceStep($next, time() + ($step['type'] === 'wait' ? EmailWorkflowPackageValidator::parseEmailSequenceDelayInSeconds($step['duration']) : 0))) {
                update_option($key, 'done', false);
            } else {
                update_option($key, $step['type'] === 'send_email' ? 'sent' : 'held', false);
                agency_log('email-automation', 'Next step could not be scheduled', ['workflow' => $job['workflow']]);
            }
        } catch (\Throwable $error) {
            // SMTP may already have accepted a send when an exception occurs. Hold for review.
            if (isset($messageId)) {
                $this->ledger->recordEmailSubmissionState($messageId, 'held');
            }
            update_option($key, 'held', false);
            agency_log('email-automation', 'Step held for review', ['workflow' => $job['workflow'], 'step' => $job['step']]);
        }
    }


    private function createSignedEmailPreferencesUrl(\WP_User $user): string
    {
        $token = hash_hmac('sha256', $user->ID . ':' . $user->user_email, wp_salt('auth'));
        return add_query_arg(['agency_email_preferences' => $user->ID, 'token' => $token], home_url('/'));
    }

    public function handleEmailPreferencesRequest(): void
    {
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
            wp_die('You have unsubscribed from marketing emails.', 'Email preferences', ['response' => 200]);
        }
        // GET only displays confirmation; link scanners cannot unsubscribe a recipient.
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
        if ($value === 'yes' && $before !== 'yes') {
            $this->enrollCustomerInMatchingEmailSequences('customer.subscribed', $userId, 'customer:' . $userId);
        }
    }
}
(new EmailAutomationWordPressPlugin())->registerWordPressHooks();
