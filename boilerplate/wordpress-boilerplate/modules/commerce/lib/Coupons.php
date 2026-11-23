<?php
/**
 * Coupon validation and application.
 *
 * The service reads coupons through WC_Coupon and delegates the cart mutation
 * to the Cart service. It never writes coupon data.
 */

declare(strict_types=1);

namespace Agency\Modules\Commerce;

if (!defined('ABSPATH')) {
    exit;
}

final class Coupons
{
    /**
     * @return array<string, mixed>|\WP_Error
     */
    public static function validate(string $code): array|\WP_Error
    {
        if (!Settings::bool('coupons_enabled', true)) {
            return Permission::error('agency_coupons_disabled', __('Coupons are not available on this store.', 'agency-commerce'), 403);
        }

        $code = sanitize_text_field($code);
        if ($code === '') {
            return Permission::error('agency_coupon_missing', __('Enter a coupon code.', 'agency-commerce'), 400);
        }

        if (!class_exists('\WC_Coupon')) {
            return Permission::error('agency_coupon_unavailable', __('Coupons are not available right now.', 'agency-commerce'), 503);
        }

        $coupon = new \WC_Coupon($code);
        if (!$coupon->get_id()) {
            return Permission::error('agency_coupon_unknown', __('That coupon code is not valid.', 'agency-commerce'), 404);
        }

        $expires = $coupon->get_date_expires();
        if ($expires instanceof \WC_DateTime && $expires->getTimestamp() > 0 && $expires->getTimestamp() < time()) {
            return Permission::error('agency_coupon_expired', __('That coupon has expired.', 'agency-commerce'), 409);
        }

        $usageLimit = (int) $coupon->get_usage_limit();
        if ($usageLimit > 0 && (int) $coupon->get_usage_count() >= $usageLimit) {
            return Permission::error('agency_coupon_exhausted', __('That coupon has reached its usage limit.', 'agency-commerce'), 409);
        }

        return self::normalize($coupon);
    }

    /**
     * @return array<string, mixed>|\WP_Error
     */
    public static function apply(string $code): array|\WP_Error
    {
        $valid = self::validate($code);
        if (is_wp_error($valid)) {
            return $valid;
        }

        return Cart::applyCoupon($code);
    }

    /**
     * @return array<string, mixed>|\WP_Error
     */
    public static function remove(string $code): array|\WP_Error
    {
        return Cart::removeCoupon($code);
    }

    /**
     * @return array<string, mixed>
     */
    public static function normalize(\WC_Coupon $coupon): array
    {
        $minimum = (float) $coupon->get_minimum_amount();
        $maximum = (float) $coupon->get_maximum_amount();
        $expires = $coupon->get_date_expires();

        return [
            'code' => (string) $coupon->get_code(),
            'type' => (string) $coupon->get_discount_type(),
            'amount' => (float) $coupon->get_amount(),
            'description' => (string) $coupon->get_description(),
            'minimum_amount' => $minimum,
            'minimum_formatted' => $minimum > 0 ? Money::format($minimum) : '',
            'maximum_amount' => $maximum,
            'maximum_formatted' => $maximum > 0 ? Money::format($maximum) : '',
            'expires' => $expires instanceof \WC_DateTime ? $expires->date_i18n('Y-m-d') : '',
            'free_shipping' => (bool) $coupon->get_free_shipping(),
            'individual_use' => (bool) $coupon->get_individual_use(),
            'usage_limit' => (int) $coupon->get_usage_limit(),
            'usage_count' => (int) $coupon->get_usage_count(),
        ];
    }
}
