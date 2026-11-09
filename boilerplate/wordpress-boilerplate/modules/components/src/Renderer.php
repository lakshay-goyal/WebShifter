<?php
/**
 * Server-side component renderer.
 *
 * One registry-driven renderer powers both the PHP helper and every dynamic
 * Gutenberg block. Templates receive normalised props, escaped helpers and a
 * ready-made wrapper attribute string.
 */

declare(strict_types=1);

namespace Agency\Modules\Components;

if (!defined('ABSPATH')) {
    exit;
}

final class Renderer
{
    private static int $depth = 0;

    private const MAX_DEPTH = 24;

    /**
     * Render a component to an HTML string.
     *
     * @param array<string, mixed> $args
     * @param array<string, mixed> $context
     */
    public static function render(string $id, array $args = [], array $context = []): string
    {
        if (!Settings::enabled()) {
            return '';
        }

        $manifest = Registry::get($id);
        if ($manifest === null) {
            self::log(sprintf('Unknown component "%s".', $id));

            return '';
        }

        if (self::$depth >= self::MAX_DEPTH) {
            self::log(sprintf('Maximum component nesting reached while rendering "%s".', $id));

            return '';
        }

        $template = (string) ($manifest['dir'] ?? '') . '/render.php';
        if (!is_file($template)) {
            self::log(sprintf('Component "%s" has no render.php.', $id));

            return '';
        }

        Assets::enqueueComponent($id);

        $props = [];
        $slots = [];
        foreach ((array) ($manifest['props'] ?? []) as $entry) {
            if (isset($entry['name'])) {
                $props[(string) $entry['name']] = $entry;
            }
        }
        foreach ((array) ($manifest['slots'] ?? []) as $entry) {
            if (isset($entry['name'])) {
                $slots[(string) $entry['name']] = $entry;
            }
        }

        $defaults = Registry::defaults($manifest);
        $values = array_replace($defaults, $args);

        foreach ($props as $name => $entry) {
            $values[$name] = self::normalize($values[$name] ?? $entry['default'] ?? null, $entry);
        }
        foreach ($slots as $name => $entry) {
            $values[$name] = self::normalize($values[$name] ?? $entry['default'] ?? null, $entry);
        }

        $componentProps = [];
        foreach ($props as $name => $entry) {
            $componentProps[$name] = $values[$name];
        }
        $componentSlots = [];
        foreach ($slots as $name => $entry) {
            $componentSlots[$name] = $values[$name];
        }

        $classes = ['agency-ui', 'agency-ui-' . Support::kebab($id)];
        $extraClass = $values['class'] ?? '';
        if (is_string($extraClass) && trim($extraClass) !== '') {
            foreach (preg_split('/\s+/', trim($extraClass)) ?: [] as $class) {
                $safe = sanitize_html_class($class);
                if ($safe !== '') {
                    $classes[] = $safe;
                }
            }
        }

        $attrs = isset($values['attrs']) && is_array($values['attrs']) ? $values['attrs'] : [];
        if (isset($attrs['class'])) {
            foreach (preg_split('/\s+/', (string) $attrs['class']) ?: [] as $class) {
                $safe = sanitize_html_class($class);
                if ($safe !== '') {
                    $classes[] = $safe;
                }
            }
            unset($attrs['class']);
        }

        $dataAttributes = [];
        foreach ($props as $name => $entry) {
            $value = $values[$name];
            if (is_array($value)) {
                continue;
            }
            if (is_bool($value)) {
                if ($value) {
                    $dataAttributes['data-' . Support::kebab($name)] = 'true';
                }
                continue;
            }
            if ($value === null || $value === '') {
                continue;
            }
            $dataAttributes['data-' . Support::kebab($name)] = (string) $value;
        }
        if (isset($values['data']) && is_array($values['data'])) {
            foreach ($values['data'] as $name => $value) {
                $key = 'data-' . Support::kebab((string) $name);
                if (is_bool($value)) {
                    if ($value) {
                        $dataAttributes[$key] = 'true';
                    }
                } elseif (is_scalar($value) && (string) $value !== '') {
                    $dataAttributes[$key] = (string) $value;
                }
            }
        }

        $style = self::styleVariables($values['variables'] ?? []);

        $extraAttributes = array_merge($dataAttributes, $attrs);
        if ($style !== '') {
            $existingStyle = isset($extraAttributes['style']) ? trim((string) $extraAttributes['style']) : '';
            $extraAttributes['style'] = $existingStyle !== '' ? rtrim($existingStyle, ';') . ';' . $style : $style;
        }
        $extraAttributes['class'] = implode(' ', array_values(array_unique(array_filter($classes))));

        $wrapper_attributes = self::wrapperAttributes($extraAttributes, $context);

        $component = static fn (string $name, array $nested = []): string => self::render($name, $nested);

        // Templates read the same normalised array that the helper closures use.
        // Manifest defaults are authoritative even when the caller supplies only
        // one prop.
        $args = $values;

        $attr = static function (string $name, string $default = '') use ($values): string {
            $value = $values[$name] ?? $default;
            if (is_array($value)) {
                return '';
            }

            return Support::attrValue($value);
        };

        $text = static function (string $name, string $default = '') use ($values, $props, $slots): string {
            $value = $values[$name] ?? $default;
            if (!is_scalar($value)) {
                return '';
            }
            $entry = $slots[$name] ?? $props[$name] ?? [];
            $format = (string) ($entry['format'] ?? 'text');
            $value = (string) $value;

            return match ($format) {
                'html' => wp_kses_post($value),
                'form' => Support::formHtml($value),
                'url' => esc_url($value),
                'attr' => esc_attr($value),
                default => esc_html($value),
            };
        };

        $icon = static fn (string $name, array $iconArgs = []): string => Icons::svg($name, $iconArgs);

        $has = static function (string $name) use ($values): bool {
            return !Support::isBlank($values[$name] ?? null);
        };

        self::$depth++;
        ob_start();
        try {
            include $template;
        } finally {
            $output = (string) ob_get_clean();
            self::$depth--;
        }

        return $output;
    }

    /**
     * @param array<string, mixed> $entry
     */
    private static function normalize(mixed $value, array $entry): mixed
    {
        $type = (string) ($entry['type'] ?? 'string');

        return match ($type) {
            'boolean' => self::toBoolean($value),
            'integer' => self::toNumber($value, $entry, true),
            'number' => self::toNumber($value, $entry, false),
            'array', 'object' => self::toArray($value),
            default => self::toString($value, $entry),
        };
    }

    private static function toBoolean(mixed $value): bool
    {
        if (is_bool($value)) {
            return $value;
        }
        if (is_string($value)) {
            return in_array(strtolower($value), ['1', 'true', 'yes', 'on'], true);
        }

        return (bool) $value;
    }

    /**
     * @param array<string, mixed> $entry
     */
    private static function toNumber(mixed $value, array $entry, bool $integer): int|float
    {
        if (!is_numeric($value)) {
            $value = $entry['default'] ?? 0;
        }

        $number = $integer ? (int) $value : (float) $value;
        if (isset($entry['min']) && is_numeric($entry['min'])) {
            $number = max((float) $entry['min'], (float) $number);
        }
        if (isset($entry['max']) && is_numeric($entry['max'])) {
            $number = min((float) $entry['max'], (float) $number);
        }

        return $integer ? (int) $number : (float) $number;
    }

    private static function toArray(mixed $value): array
    {
        if (is_array($value)) {
            return $value;
        }
        if (is_string($value)) {
            $decoded = json_decode($value, true);

            return is_array($decoded) ? $decoded : [];
        }

        return [];
    }

    /**
     * @param array<string, mixed> $entry
     */
    private static function toString(mixed $value, array $entry): string
    {
        if (is_array($value) || is_object($value)) {
            return '';
        }
        $value = (string) $value;

        if (!empty($entry['values']) && is_array($entry['values'])) {
            $allowed = array_map('strval', $entry['values']);
            if (!in_array($value, $allowed, true)) {
                $fallback = (string) ($entry['default'] ?? ($allowed[0] ?? ''));

                return in_array($fallback, $allowed, true) ? $fallback : $value;
            }
        }

        return $value;
    }

    /**
     * @param mixed $variables
     */
    private static function styleVariables(mixed $variables): string
    {
        if (!is_array($variables)) {
            return '';
        }

        $declarations = [];
        foreach ($variables as $name => $value) {
            $safeName = Support::cssName($name);
            $safeValue = Support::cssValue($value);
            if ($safeName !== '' && $safeValue !== '') {
                $declarations[] = $safeName . ':' . $safeValue;
            }
        }

        return implode(';', $declarations);
    }

    /**
     * @param array<string, mixed> $attributes
     * @param array<string, mixed> $context
     */
    private static function wrapperAttributes(array $attributes, array $context): string
    {
        if (!empty($context['block']) && function_exists('get_block_wrapper_attributes')) {
            $class = (string) ($attributes['class'] ?? '');
            unset($attributes['class']);

            $scalars = [];
            foreach ($attributes as $name => $value) {
                if (is_scalar($value)) {
                    $scalars[$name] = (string) $value;
                }
            }

            return get_block_wrapper_attributes(array_merge(['class' => $class], $scalars));
        }

        return Support::attributes($attributes);
    }

    private static function log(string $message): void
    {
        if (function_exists('agency_log')) {
            agency_log('components', $message);
        }
    }
}
