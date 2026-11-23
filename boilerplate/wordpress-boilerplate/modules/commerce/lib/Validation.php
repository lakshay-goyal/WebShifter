<?php
/** Small reusable form validators; Woo validates checkout and payments itself. */
declare(strict_types=1);
namespace Agency\Modules\Commerce;
if (!defined('ABSPATH')) { exit; }

final class Validation
{
    public static function email(string $value): bool
    {
        return strlen(trim($value)) <= 254 && (bool) is_email(trim($value));
    }

    /** Rules: required, email, minLength, maxLength. Returns field => messages. */
    public static function form(array $values, array $schema): array
    {
        $errors = [];
        foreach ($schema as $key => $rules) {
            $value = is_scalar($values[$key] ?? null) ? trim((string) $values[$key]) : '';
            if (!empty($rules['required']) && $value === '') { $errors[$key][] = __('This field is required.', 'agency-commerce'); }
            if ($value === '') { continue; }
            if (!empty($rules['email']) && !self::email($value)) { $errors[$key][] = __('Enter a valid email address.', 'agency-commerce'); }
            $length = function_exists('mb_strlen') ? mb_strlen($value) : strlen($value);
            if (isset($rules['minLength']) && $length < $rules['minLength']) { $errors[$key][] = sprintf(__('Use at least %d characters.', 'agency-commerce'), $rules['minLength']); }
            if (isset($rules['maxLength']) && $length > $rules['maxLength']) { $errors[$key][] = sprintf(__('Use at most %d characters.', 'agency-commerce'), $rules['maxLength']); }
        }
        return $errors;
    }
}
