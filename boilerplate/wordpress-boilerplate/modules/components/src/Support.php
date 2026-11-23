<?php
/**
 * Shared safety and formatting helpers for the component package.
 */

declare(strict_types=1);

namespace Agency\Modules\Components;

if (!defined('ABSPATH')) {
    exit;
}

final class Support
{
    /**
     * Convert a camelCase or snake_case key to a kebab-case attribute fragment.
     */
    public static function kebab(string $value): string
    {
        $value = preg_replace('/(?<!^)[A-Z]/', '-$0', $value) ?? $value;
        $value = str_replace(['_', ' '], '-', $value);
        $value = strtolower($value);
        $value = preg_replace('/[^a-z0-9-]+/', '-', $value) ?? $value;

        return trim($value, '-');
    }

    /**
     * True for values that should be treated as empty in render templates.
     */
    public static function isBlank(mixed $value): bool
    {
        if ($value === null) {
            return true;
        }
        if (is_string($value)) {
            return trim($value) === '';
        }
        if (is_array($value)) {
            return $value === [];
        }

        return false;
    }

    /**
     * Escape a CSS custom-property value while keeping colours, var() and
     * color-mix() expressions usable. Semicolons, braces and angle brackets are
     * rejected so a value cannot break out of the declaration block.
     */
    public static function cssValue(mixed $value): string
    {
        if (!is_scalar($value)) {
            return '';
        }

        $value = (string) $value;
        $value = wp_strip_all_tags($value);
        $value = str_ireplace(['expression(', 'javascript:', '@import', '</style'], '', $value);
        $value = str_replace([';', '{', '}', '<', '>'], '', $value);

        return trim($value);
    }

    /**
     * Escape a CSS custom-property name. Only `--token-name` is allowed.
     */
    public static function cssName(mixed $value): string
    {
        if (!is_string($value)) {
            return '';
        }

        $value = trim($value);

        return preg_match('/^--[a-z0-9][a-z0-9-]*$/i', $value) ? $value : '';
    }

    /**
     * Sanitise a value that will be used inside an HTML attribute.
     */
    public static function attrValue(mixed $value): string
    {
        if (is_bool($value)) {
            return $value ? 'true' : 'false';
        }
        if (is_scalar($value)) {
            return esc_attr((string) $value);
        }
        if (is_array($value)) {
            return esc_attr((string) wp_json_encode($value));
        }

        return '';
    }

    /**
     * Build an HTML attribute string from a map.
     *
     * @param array<string, mixed> $attributes
     */
    public static function attributes(array $attributes): string
    {
        $parts = [];

        foreach ($attributes as $name => $value) {
            if (!is_string($name) || $value === null || $value === false) {
                continue;
            }

            $name = strtolower($name);
            if (!preg_match('/^[a-z][a-z0-9:_-]*$/', $name)) {
                continue;
            }
            if (str_starts_with($name, 'on') || $name === 'srcdoc') {
                continue;
            }

            if ($value === true) {
                $parts[] = $name;
                continue;
            }

            if (in_array($name, ['href', 'src', 'action', 'formaction', 'poster'], true)) {
                $parts[] = $name . '="' . esc_url((string) $value) . '"';
                continue;
            }

            $parts[] = $name . '="' . self::attrValue($value) . '"';
        }

        return implode(' ', $parts);
    }

    /**
     * Parse a JSON textarea value from the editor into a PHP array.
     */
    public static function jsonArray(mixed $value): array
    {
        if (is_array($value)) {
            return $value;
        }
        if (!is_string($value) || trim($value) === '') {
            return [];
        }

        $decoded = json_decode($value, true);

        return is_array($decoded) ? $decoded : [];
    }

    /**
     * Sanitise trusted form-control markup used by the field wrapper.
     *
     * The field component needs to accept an inner input/select/textarea so it
     * can wrap any control. wp_kses_post does not allow form controls, so this
     * adds a narrow allow-list for those elements while still stripping
     * scripts, event handlers and unknown tags.
     */
    public static function formHtml(string $value): string
    {
        $allowed = function_exists('wp_kses_allowed_html') ? wp_kses_allowed_html('post') : [];
        if (!is_array($allowed)) {
            $allowed = [];
        }

        $global = [
            'id' => true,
            'class' => true,
            'title' => true,
            'role' => true,
            'tabindex' => true,
            'hidden' => true,
            'aria-label' => true,
            'aria-labelledby' => true,
            'aria-describedby' => true,
            'aria-invalid' => true,
            'aria-required' => true,
            'aria-disabled' => true,
            'aria-controls' => true,
            'aria-expanded' => true,
            'aria-valuemin' => true,
            'aria-valuemax' => true,
            'aria-valuenow' => true,
            'aria-valuetext' => true,
            'data-*' => true,
        ];

        $allowed['form'] = $global + ['action' => true, 'method' => true, 'novalidate' => true];
        $allowed['fieldset'] = $global + ['disabled' => true];
        $allowed['legend'] = $global;
        $allowed['label'] = $global + ['for' => true];
        $allowed['input'] = $global + [
            'type' => true,
            'name' => true,
            'value' => true,
            'placeholder' => true,
            'required' => true,
            'disabled' => true,
            'readonly' => true,
            'checked' => true,
            'min' => true,
            'max' => true,
            'step' => true,
            'minlength' => true,
            'maxlength' => true,
            'pattern' => true,
            'inputmode' => true,
            'autocomplete' => true,
            'accept' => true,
            'multiple' => true,
            'list' => true,
            'size' => true,
            'form' => true,
        ];
        $allowed['select'] = $global + [
            'name' => true,
            'multiple' => true,
            'required' => true,
            'disabled' => true,
            'size' => true,
            'form' => true,
        ];
        $allowed['option'] = $global + ['value' => true, 'selected' => true, 'disabled' => true, 'label' => true];
        $allowed['optgroup'] = $global + ['label' => true, 'disabled' => true];
        $allowed['textarea'] = $global + [
            'name' => true,
            'rows' => true,
            'cols' => true,
            'placeholder' => true,
            'required' => true,
            'disabled' => true,
            'readonly' => true,
            'minlength' => true,
            'maxlength' => true,
            'form' => true,
        ];
        $allowed['button'] = $global + [
            'type' => true,
            'name' => true,
            'value' => true,
            'disabled' => true,
            'form' => true,
        ];
        $allowed['datalist'] = $global;

        return wp_kses($value, $allowed);
    }
}
