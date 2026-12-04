<?php

declare(strict_types=1);

namespace Agency\Modules\MarketingData;

/**
 * Tier-neutral email customer signals: marketing consent, suppression, the latest signed-in cart/checkout
 * activity and the last order time. Email Agent Premium reads them through this API; the stored user-meta
 * keys and the client setting "email-automation.inactivity_delay_seconds" keep their original names so
 * existing sites keep their data and configuration.
 *
 * The one-time email-automation module captures these signals itself (and enrolls native sequences); on
 * sites without it this class registers the same minimal storefront capture.
 */
final class EmailCustomerSignals
{
    public const CONSENT_META = 'agency_email_marketing_consent';
    public const CONSENT_UPDATED_META = 'agency_email_consent_updated_at';
    public const SUPPRESSED_META = 'agency_email_suppressed';
    public const ACTIVITY_META = 'agency_email_activity';
    public const ORDERED_AT_META = 'agency_email_ordered_at';
    public const BLOCK_CONSENT_FIELD = 'agency/email-marketing-consent';
    /** Settings namespace the delay was first stored under (Agency Agents Setup, blocks config, AGENCY_EMAIL_AUTOMATION_*). */
    public const SETTINGS_MODULE = 'email-automation';

    public static function marketingConsent(int $userId): string
    {
        return (string) get_user_meta($userId, self::CONSENT_META, true);
    }

    public static function consentUpdatedAt(int $userId): int
    {
        return (int) get_user_meta($userId, self::CONSENT_UPDATED_META, true);
    }

    public static function isSuppressed(int $userId): bool
    {
        return get_user_meta($userId, self::SUPPRESSED_META, true) === 'yes';
    }

    /** @return null|array{token:string,time:int,count:int,scope:string} */
    public static function latestActivity(int $userId): ?array
    {
        $activity = get_user_meta($userId, self::ACTIVITY_META, true);
        return is_array($activity) && !empty($activity['token']) ? $activity : null;
    }

    public static function lastOrderedAt(int $userId): int
    {
        return (int) get_user_meta($userId, self::ORDERED_AT_META, true);
    }

    /** Seconds of cart/checkout inactivity before it counts as abandoned (client Setup value first, then config/env). */
    public static function inactivityDelaySeconds(): int
    {
        $value = function_exists('agency_agents_setting')
            ? agency_agents_setting(self::SETTINGS_MODULE, 'inactivity_delay_seconds', null)
            : null;
        $value ??= function_exists('agency_setting') ? agency_setting(self::SETTINGS_MODULE, 'inactivity_delay_seconds', 3600) : 3600;
        return max(1, min(2592000, (int) $value));
    }

    /** Register storefront capture unless an authoring module (email-automation) owns it. Call after modules load. */
    public static function registerStorefrontCaptureUnlessOwned(): void
    {
        if ((string) apply_filters('agency_email_storefront_signal_capture_owner', '') !== '') {
            return;
        }
        add_action('woocommerce_init', [self::class, 'registerBlockCheckoutConsentField']);
        add_action('woocommerce_store_api_checkout_order_processed', [self::class, 'captureCheckoutOrder']);
        add_action('woocommerce_checkout_order_processed', [self::class, 'captureCheckoutOrderId']);
        add_action('woocommerce_cart_updated', static fn () => self::recordSignedInCartActivity('cart'));
        add_action('template_redirect', static function (): void {
            if (function_exists('is_checkout') && is_checkout() && !is_order_received_page() && !is_wc_endpoint_url()) {
                self::recordSignedInCartActivity('checkout');
            }
        });
        add_action('woocommerce_edit_account_form', [self::class, 'renderAccountConsentField']);
        add_action('woocommerce_save_account_details', [self::class, 'saveAccountConsent']);
    }

    public static function registerBlockCheckoutConsentField(): void
    {
        if (function_exists('woocommerce_register_additional_checkout_field')) {
            try {
                woocommerce_register_additional_checkout_field(['id' => self::BLOCK_CONSENT_FIELD, 'label' => 'Send me marketing emails. I can unsubscribe at any time.', 'location' => 'order', 'type' => 'checkbox', 'required' => false]);
            } catch (\Throwable $error) {
                agency_log('marketing-data', 'Block checkout consent field unavailable', ['reason' => $error->getMessage()]);
            }
        }
    }

    public static function captureCheckoutOrderId(int $orderId): void
    {
        self::captureCheckoutOrder(function_exists('wc_get_order') ? wc_get_order($orderId) : null);
    }

    /** Signed-in buyers: last order time, and an explicit block-checkout opt-in becomes their consent. */
    public static function captureCheckoutOrder(mixed $order): void
    {
        if (!is_object($order) || !method_exists($order, 'get_customer_id') || !($userId = (int) $order->get_customer_id())) {
            return;
        }
        update_user_meta($userId, self::ORDERED_AT_META, time());
        $value = null;
        foreach (['_wc_other/', '_wc_additional/'] as $prefix) {
            $value = $value ?: $order->get_meta($prefix . self::BLOCK_CONSENT_FIELD, true);
        }
        if (in_array($value, [true, 1, '1', 'yes', 'true'], true)) {
            self::setMarketingConsent($userId, 'yes');
        }
    }

    public static function recordSignedInCartActivity(string $scope): void
    {
        $userId = get_current_user_id();
        if (!$userId || !function_exists('WC') || !WC()->cart) {
            return;
        }
        $products = [];
        foreach (WC()->cart->get_cart() as $item) {
            $products[] = (int) (($item['variation_id'] ?? 0) ?: ($item['product_id'] ?? 0));
        }
        update_user_meta($userId, self::ACTIVITY_META, ['token' => wp_generate_uuid4(), 'time' => time(), 'count' => (int) WC()->cart->get_cart_contents_count(), 'scope' => $scope === 'checkout' ? 'checkout' : 'cart', 'products' => array_values(array_filter($products))]);
    }

    public static function renderAccountConsentField(): void
    {
        $checked = self::marketingConsent(get_current_user_id()) === 'yes';
        echo '<p><input type="hidden" name="agency_email_consent_present" value="1"><label><input type="checkbox" name="agency_email_marketing_consent" value="yes" ' . ($checked ? 'checked' : '') . '> Send me marketing emails. I can unsubscribe at any time.</label></p>';
    }

    public static function saveAccountConsent(int $userId): void
    {
        // WooCommerce verifies its account-details nonce before firing this action.
        if ($userId === get_current_user_id() && isset($_POST['agency_email_consent_present'])) {
            self::setMarketingConsent($userId, ($_POST['agency_email_marketing_consent'] ?? '') === 'yes' ? 'yes' : 'no');
        }
    }

    public static function setMarketingConsent(int $userId, string $value): void
    {
        update_user_meta($userId, self::CONSENT_META, $value === 'yes' ? 'yes' : 'no');
        update_user_meta($userId, self::CONSENT_UPDATED_META, time());
    }

    // ---- Suppression (owner action, bounce/complaint feedback) ------------------------------------------------

    public const GUEST_OPTION_PREFIX = 'agency_email_guest_';
    public const SUPPRESSED_ACTION = 'agency_email_customer_suppressed';
    public const UNSUPPRESSED_ACTION = 'agency_email_customer_unsuppressed';
    public const SUPPRESSION_REASONS = ['owner', 'bounced', 'complained', 'suppressed', 'premium'];

    /** Option holding a guest (no account) recipient's consent, cap log and suppression flag. */
    public static function guestOptionName(string $email): string
    {
        return self::GUEST_OPTION_PREFIX . hash('sha256', strtolower(trim($email)));
    }

    /**
     * A user ID (int or digit string) or an email address. An email that belongs to an account resolves to the
     * account; any other valid email is a guest recipient.
     * @return null|array{user:int}|array{guest:string}
     */
    public static function resolveCustomer(int|string $customer): ?array
    {
        if (is_int($customer) || ctype_digit($customer)) {
            $id = (int) $customer;
            return $id > 0 && get_user_by('id', $id) ? ['user' => $id] : null;
        }
        $email = strtolower(trim($customer));
        if (!is_email($email)) {
            return null;
        }
        $user = get_user_by('email', $email);
        return $user ? ['user' => (int) $user->ID] : ['guest' => $email];
    }

    public static function isCustomerSuppressed(int|string $customer): bool
    {
        $target = self::resolveCustomer($customer);
        if (!$target) {
            return false;
        }
        if (isset($target['user'])) {
            return self::isSuppressed($target['user']);
        }
        $record = get_option(self::guestOptionName($target['guest']), []);
        return is_array($record) && ($record['suppressed'] ?? '') === 'yes';
    }

    /**
     * Stop all automated email to a customer. Fires agency_email_customer_suppressed ($userId or guest email,
     * $reason); the email modules cancel that customer's pending scheduled steps.
     */
    public static function suppress(int|string $customer, string $reason = 'owner'): bool
    {
        $target = self::resolveCustomer($customer);
        if (!$target) {
            return false;
        }
        $reason = in_array($reason, self::SUPPRESSION_REASONS, true) ? $reason : 'owner';
        if (isset($target['user'])) {
            update_user_meta($target['user'], self::SUPPRESSED_META, 'yes');
        } else {
            $name = self::guestOptionName($target['guest']);
            $record = get_option($name, []);
            $record = is_array($record) ? $record : [];
            update_option($name, ['suppressed' => 'yes', 'suppressed_reason' => $reason, 'suppressed_at' => time()] + $record, false);
        }
        do_action(self::SUPPRESSED_ACTION, $target['user'] ?? $target['guest'], $reason);
        return true;
    }

    /** Remove the local suppression. Marketing email still needs the customer's own opt-in. */
    public static function unsuppress(int|string $customer): bool
    {
        $target = self::resolveCustomer($customer);
        if (!$target) {
            return false;
        }
        if (isset($target['user'])) {
            delete_user_meta($target['user'], self::SUPPRESSED_META);
        } else {
            $name = self::guestOptionName($target['guest']);
            $record = get_option($name, []);
            if (is_array($record) && isset($record['suppressed'])) {
                unset($record['suppressed'], $record['suppressed_reason'], $record['suppressed_at']);
                update_option($name, $record, false);
            }
        }
        do_action(self::UNSUPPRESSED_ACTION, $target['user'] ?? $target['guest']);
        return true;
    }

    public static function currentUserCanManageSuppression(int $userId): bool
    {
        return current_user_can('edit_user', $userId) && (current_user_can('manage_options') || current_user_can('manage_agency_marketing'));
    }

    /** "Email suppression" control on Users → Edit user (and the owner's own profile). */
    public static function registerOwnerSuppressionControls(): void
    {
        add_action('show_user_profile', [self::class, 'renderUserProfileSuppressionControl']);
        add_action('edit_user_profile', [self::class, 'renderUserProfileSuppressionControl']);
        add_action('personal_options_update', [self::class, 'saveUserProfileSuppressionControl']);
        add_action('edit_user_profile_update', [self::class, 'saveUserProfileSuppressionControl']);
    }

    public static function renderUserProfileSuppressionControl(mixed $user): void
    {
        $userId = (int) ($user->ID ?? 0);
        if (!$userId || !self::currentUserCanManageSuppression($userId)) {
            return;
        }
        echo '<h2>' . esc_html('Automated email') . '</h2><table class="form-table" role="presentation"><tr><th scope="row">' . esc_html('Email suppression') . '</th><td>';
        wp_nonce_field('agency_email_suppression_' . $userId, 'agency_email_suppression_nonce');
        echo '<input type="hidden" name="agency_email_suppression_present" value="1"><label><input type="checkbox" name="agency_email_suppressed" value="yes" ' . (self::isSuppressed($userId) ? 'checked' : '') . '> '
            . esc_html('Do not send this customer any automated email (marketing or sequence steps). Pending scheduled steps are cancelled.') . '</label>'
            . '<p class="description">' . esc_html('Unchecking removes the local suppression only. Marketing email still needs the customer’s own opt-in.') . '</p></td></tr></table>';
    }

    public static function saveUserProfileSuppressionControl(int $userId): void
    {
        if (!isset($_POST['agency_email_suppression_present']) || !self::currentUserCanManageSuppression($userId)) {
            return;
        }
        $nonce = sanitize_text_field(wp_unslash((string) ($_POST['agency_email_suppression_nonce'] ?? '')));
        if (!wp_verify_nonce($nonce, 'agency_email_suppression_' . $userId)) {
            return;
        }
        $wanted = ($_POST['agency_email_suppressed'] ?? '') === 'yes';
        if ($wanted && !self::isSuppressed($userId)) {
            self::suppress($userId, 'owner');
        } elseif (!$wanted && self::isSuppressed($userId)) {
            self::unsuppress($userId);
        }
    }
}
