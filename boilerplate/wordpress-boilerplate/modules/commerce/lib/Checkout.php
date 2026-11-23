<?php
/**
 * Checkout state and validation.
 *
 * Order placement stays inside WooCommerce's checkout handler. This service
 * prepares a normalised field map, payment gateway list and review payload so a
 * custom checkout section can be composed without duplicating WooCommerce
 * validation or writing orders by hand.
 */

declare(strict_types=1);

namespace Agency\Modules\Commerce;

if (!defined('ABSPATH')) {
    exit;
}

final class Checkout
{
    /** Woo stores consent on the order; subscription requires a real provider. */
    public static function registerFields(): void
    {
        if (!Settings::bool('checkout_newsletter_opt_in', false) || !function_exists('woocommerce_register_additional_checkout_field')) { return; }
        woocommerce_register_additional_checkout_field([
            'id' => 'agency/marketing-consent',
            'label' => __('Email me product news and offers (optional)', 'agency-commerce'),
            'location' => 'order', 'type' => 'checkbox', 'required' => false,
        ]);
    }

    private static ?object $fallbackCheckout = null;
    public static function available(): bool
    {
        return self::checkout() !== null;
    }

    /**
     * Resolve the live checkout object, or a safe instance when WooCommerce has
     * not attached one yet (for example in WP-CLI or a REST bootstrap).
     */
    private static function checkout(): ?object
    {
        if (!function_exists('WC')) {
            return null;
        }

        $woo = WC();
        if (!is_object($woo)) {
            return null;
        }

        if (isset($woo->checkout) && is_object($woo->checkout)) {
            return $woo->checkout;
        }

        if (!class_exists('\WC_Checkout')) {
            return null;
        }

        return self::$fallbackCheckout ??= new \WC_Checkout();
    }

    /**
     * @return array<string, mixed>
     */
    public static function state(): array
    {
        $cart = Cart::summary();
        $urls = Settings::pageUrls();

        return [
            'available' => self::available(),
            'guest_allowed' => Settings::bool('checkout_guest', true),
            'is_logged_in' => is_user_logged_in(),
            'customer' => Auth::currentUser(),
            'cart' => $cart,
            'fields' => self::fields(),
            'gateways' => self::gateways(),
            'terms' => self::terms(),
            'steps' => self::steps(),
            'shipping_required' => !empty($cart['needs_shipping']),
            'payment_required' => (float) ($cart['total_raw'] ?? 0) > 0,
            'urls' => [
                'checkout' => $urls['checkout'],
                'cart' => $urls['cart'],
                'account' => $urls['account'],
                'terms' => $urls['terms'],
                'shop' => $urls['shop'],
            ],
        ];
    }

    /**
     * Normalise the WooCommerce checkout field map, applying the commerce
     * settings that intentionally change the form.
     *
     * @return array<string, array<string, array<string, mixed>>>
     */
    public static function fields(): array
    {
        $checkout = self::checkout();
        if ($checkout === null || !method_exists($checkout, 'get_checkout_fields')) {
            return [];
        }

        $fields = (array) $checkout->get_checkout_fields();
        $phoneRequired = Settings::bool('checkout_phone_required', false);

        if (isset($fields['billing']['billing_phone']) && is_array($fields['billing']['billing_phone'])) {
            $fields['billing']['billing_phone']['required'] = $phoneRequired;
        }

        if (Settings::bool('checkout_newsletter_opt_in', false)) {
            $fields['order']['agency_newsletter'] = [
                'type' => 'checkbox',
                'label' => __('Email me about new products and offers.', 'agency-commerce'),
                'required' => false,
                'default' => 0,
                'class' => ['form-row-wide'],
                'priority' => 120,
            ];
        }

        $normalized = [];
        foreach ($fields as $group => $groupFields) {
            if (!is_array($groupFields)) {
                continue;
            }

            $normalized[$group] = [];
            foreach ($groupFields as $key => $field) {
                if (!is_array($field)) {
                    continue;
                }
                $normalized[$group][(string) $key] = self::normalizeField((string) $key, $field);
            }

            uasort(
                $normalized[$group],
                static fn (array $a, array $b): int => ((int) ($a['priority'] ?? 0)) <=> ((int) ($b['priority'] ?? 0))
            );
        }

        return $normalized;
    }

    /**
     * @param array<string, mixed> $field
     * @return array<string, mixed>
     */
    private static function normalizeField(string $key, array $field): array
    {
        $options = [];
        if (isset($field['options']) && is_array($field['options'])) {
            foreach ($field['options'] as $value => $label) {
                $options[] = ['value' => (string) $value, 'label' => (string) $label];
            }
        }

        $type = (string) ($field['type'] ?? 'text');

        if ($type === 'country' && $options === [] && function_exists('WC') && is_object(WC()) && isset(WC()->countries)) {
            foreach ((array) WC()->countries->get_countries() as $code => $name) {
                $options[] = ['value' => (string) $code, 'label' => (string) $name];
            }
        }

        if ($type === 'state' && $options === [] && function_exists('WC') && is_object(WC()) && isset(WC()->countries)) {
            $country = function_exists('WC') && isset(WC()->customer) && method_exists(WC()->customer, 'get_billing_country')
                ? (string) WC()->customer->get_billing_country()
                : '';
            foreach ((array) WC()->countries->get_states($country) as $code => $name) {
                $options[] = ['value' => (string) $code, 'label' => (string) $name];
            }
        }

        $value = $field['default'] ?? ($field['value'] ?? '');

        return [
            'key' => $key,
            'label' => (string) ($field['label'] ?? $key),
            'placeholder' => (string) ($field['placeholder'] ?? ''),
            'type' => $type,
            'required' => (bool) ($field['required'] ?? false),
            'class' => array_values(array_map('strval', (array) ($field['class'] ?? []))),
            'autocomplete' => (string) ($field['autocomplete'] ?? ''),
            'options' => $options,
            'value' => is_scalar($value) ? (string) $value : '',
            'priority' => (int) ($field['priority'] ?? 0),
            'description' => (string) ($field['description'] ?? ''),
            'maxlength' => isset($field['maxlength']) ? (int) $field['maxlength'] : 0,
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function gateways(): array
    {
        if (!function_exists('WC') || !is_object(WC()) || !method_exists(WC(), 'payment_gateways')) {
            return [];
        }

        $gateways = WC()->payment_gateways();
        if (!is_object($gateways) || !method_exists($gateways, 'get_available_payment_gateways')) {
            return [];
        }

        $items = [];
        foreach ((array) $gateways->get_available_payment_gateways() as $id => $gateway) {
            if (!is_object($gateway)) {
                continue;
            }
            $items[] = [
                'id' => (string) $id,
                'title' => method_exists($gateway, 'get_title') ? (string) $gateway->get_title() : (string) $id,
                'description' => method_exists($gateway, 'get_description') ? (string) $gateway->get_description() : '',
                'icon' => method_exists($gateway, 'get_icon') ? (string) $gateway->get_icon() : '',
                'order' => method_exists($gateway, 'get_order') ? (int) $gateway->get_order() : 0,
            ];
        }

        usort($items, static fn (array $a, array $b): int => $a['order'] <=> $b['order']);

        return $items;
    }

    /**
     * @return array{required:bool,url:string,label:string}
     */
    public static function terms(): array
    {
        $required = function_exists('wc_terms_and_conditions_checkbox_enabled')
            ? (bool) wc_terms_and_conditions_checkbox_enabled()
            : false;

        return [
            'required' => $required,
            'url' => Settings::termsUrl(),
            'label' => __('I agree to the terms and conditions.', 'agency-commerce'),
        ];
    }

    /**
     * @return array<int, array{key:string,label:string}>
     */
    public static function steps(): array
    {
        $steps = [
            ['key' => 'contact', 'label' => __('Contact', 'agency-commerce')],
            ['key' => 'shipping', 'label' => __('Delivery', 'agency-commerce')],
            ['key' => 'payment', 'label' => __('Payment', 'agency-commerce')],
            ['key' => 'review', 'label' => __('Review', 'agency-commerce')],
        ];

        return (array) apply_filters('agency_commerce_checkout_steps', $steps);
    }

    /**
     * Validate the posted checkout keys that this service owns. WooCommerce
     * still performs the authoritative validation and order creation.
     *
     * @param array<string, mixed> $data
     * @return array{valid:bool,errors:array<string,string>}
     */
    public static function validate(array $data): array
    {
        $errors = [];
        $email = (string) ($data['billing_email'] ?? '');
        if (!Validation::email($email)) {
            $errors['billing_email'] = __('Enter a valid email address.', 'agency-commerce');
        }

        $required = ['billing_first_name', 'billing_last_name', 'billing_address_1', 'billing_city', 'billing_postcode', 'billing_country'];
        foreach ($required as $key) {
            if (trim((string) ($data[$key] ?? '')) === '') {
                $errors[$key] = __('This field is required.', 'agency-commerce');
            }
        }

        if (Settings::bool('checkout_phone_required', false) && trim((string) ($data['billing_phone'] ?? '')) === '') {
            $errors['billing_phone'] = __('Enter a phone number.', 'agency-commerce');
        }

        $cart = Cart::summary();
        if (!empty($cart['needs_shipping'])) {
            $shippingRequired = ['shipping_first_name', 'shipping_last_name', 'shipping_address_1', 'shipping_city', 'shipping_postcode', 'shipping_country'];
            foreach ($shippingRequired as $key) {
                if (trim((string) ($data[$key] ?? '')) === '') {
                    $errors[$key] = __('This field is required.', 'agency-commerce');
                }
            }
        }

        $terms = self::terms();
        if ($terms['required'] && empty($data['terms'])) {
            $errors['terms'] = __('Accept the terms to continue.', 'agency-commerce');
        }

        if (!Settings::bool('checkout_guest', true) && !is_user_logged_in()) {
            $errors['account'] = __('Sign in to complete checkout.', 'agency-commerce');
        }

        return [
            'valid' => $errors === [],
            'errors' => $errors,
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function orderReceived(int $orderId): ?array
    {
        return Orders::find($orderId, true);
    }
}
