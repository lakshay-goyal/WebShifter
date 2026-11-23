<?php
/**
 * Currency formatting and price arithmetic.
 *
 * The formatter is deliberately independent of WooCommerce templates so the
 * same value can be passed to a component slot, a REST payload or a plain text
 * email. It follows the store currency, separators and tax display settings.
 */

declare(strict_types=1);

namespace Agency\Modules\Commerce;

if (!defined('ABSPATH')) {
    exit;
}

final class Money
{
    /**
     * @param array{currency?:string,decimals?:int,decimal_separator?:string,thousand_separator?:string,symbol?:string,position?:string,free_label?:string} $overrides
     */
    public static function format(float $amount, array $overrides = []): string
    {
        $currency = strtoupper((string) ($overrides['currency'] ?? Settings::currency()));
        $decimals = max(0, min(4, (int) ($overrides['decimals'] ?? Settings::int('price_decimals', 2))));
        $decimalSeparator = (string) ($overrides['decimal_separator'] ?? Settings::string('price_decimal_separator', '.'));
        $thousandSeparator = (string) ($overrides['thousand_separator'] ?? Settings::string('price_thousand_separator', ','));
        $freeLabel = trim((string) ($overrides['free_label'] ?? ''));

        if ($amount <= 0 && $freeLabel !== '') {
            return $freeLabel;
        }

        $number = number_format($amount, $decimals, $decimalSeparator, $thousandSeparator);
        $symbol = (string) ($overrides['symbol'] ?? self::symbol($currency));
        $position = (string) ($overrides['position'] ?? self::position());

        $formatted = match ($position) {
            'right' => $symbol . $number,
            'right_space' => $symbol . ' ' . $number,
            'left_space' => $symbol . ' ' . $number,
            default => $symbol . $number,
        };

        /**
         * Filter the final plain-text money string.
         *
         * @param string               $formatted
         * @param float                $amount
         * @param string               $currency
         * @param array<string, mixed> $overrides
         */
        return (string) apply_filters('agency_commerce_money_format', $formatted, $amount, $currency, $overrides);
    }

    public static function raw(float $amount, ?int $decimals = null): string
    {
        $decimals ??= Settings::int('price_decimals', 2);

        return number_format(
            $amount,
            max(0, min(4, $decimals)),
            Settings::string('price_decimal_separator', '.'),
            Settings::string('price_thousand_separator', ',')
        );
    }

    public static function percent(float $regular, float $sale): int
    {
        if ($regular <= 0 || $sale >= $regular) {
            return 0;
        }

        return (int) round((($regular - $sale) / $regular) * 100);
    }

    public static function savings(float $regular, float $sale): float
    {
        return max(0.0, $regular - $sale);
    }

    public static function parse(string $value): float
    {
        $normalized = preg_replace('/[^0-9,.\-]/', '', $value) ?? '';
        if ($normalized === '') {
            return 0.0;
        }

        $lastComma = strrpos($normalized, ',');
        $lastDot = strrpos($normalized, '.');

        if ($lastComma !== false && $lastDot !== false) {
            if ($lastComma > $lastDot) {
                $normalized = str_replace('.', '', $normalized);
                $normalized = str_replace(',', '.', $normalized);
            } else {
                $normalized = str_replace(',', '', $normalized);
            }
        } elseif ($lastComma !== false) {
            $normalized = str_replace(',', '.', $normalized);
        }

        return is_numeric($normalized) ? (float) $normalized : 0.0;
    }

    public static function symbol(string $currency): string
    {
        if (function_exists('get_woocommerce_currency_symbol')) {
            $symbol = get_woocommerce_currency_symbol($currency);
            if (is_string($symbol) && $symbol !== '') {
                // WooCommerce returns HTML entities such as &#36; for some
                // currencies. Decode them because component slots are escaped.
                return html_entity_decode($symbol, ENT_QUOTES | ENT_HTML5, 'UTF-8');
            }
        }

        $map = [
            'USD' => '$',
            'EUR' => '€',
            'GBP' => '£',
            'JPY' => '¥',
            'INR' => '₹',
            'AUD' => 'A$',
            'CAD' => 'C$',
        ];

        return $map[$currency] ?? $currency . ' ';
    }

    public static function position(): string
    {
        $position = function_exists('get_option') ? (string) get_option('woocommerce_currency_pos', 'left') : 'left';

        return in_array($position, ['left', 'right', 'left_space', 'right_space'], true) ? $position : 'left';
    }

    public static function includesTax(): bool
    {
        $mode = Settings::string('price_display_mode', 'auto');
        if ($mode === 'incl') {
            return true;
        }
        if ($mode === 'excl') {
            return false;
        }

        return function_exists('get_option') && get_option('woocommerce_prices_include_tax') === 'yes';
    }

    /**
     * Format a discount flag without inventing a sale. Only a real reduction
     * produces a label.
     */
    public static function discountLabel(float $regular, float $sale, string $template = '{percent}% off'): string
    {
        $percent = self::percent($regular, $sale);
        if ($percent <= 0) {
            return '';
        }

        return Settings::interpolate($template, ['percent' => $percent]);
    }

    public static function compact(float $amount): string
    {
        if ($amount >= 1000000) {
            return self::format($amount / 1000000) . 'M';
        }
        if ($amount >= 1000) {
            return self::format($amount / 1000) . 'K';
        }

        return self::format($amount);
    }
}
