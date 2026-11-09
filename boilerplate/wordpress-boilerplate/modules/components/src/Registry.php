<?php
/**
 * Component manifest registry.
 *
 * Each component lives in components/<id>/ and declares its public contract in
 * component.json. The registry is the single source of truth for PHP rendering,
 * Gutenberg attributes and the editor controls.
 */

declare(strict_types=1);

namespace Agency\Modules\Components;

if (!defined('ABSPATH')) {
    exit;
}

final class Registry
{
    /** @var array<string, array<string, mixed>>|null */
    private static ?array $cache = null;

    /**
     * @return array<string, array<string, mixed>>
     */
    public static function all(): array
    {
        if (self::$cache !== null) {
            return self::$cache;
        }

        $root = defined('AGENCY_COMPONENTS_DIR') ? AGENCY_COMPONENTS_DIR : dirname(__DIR__);
        $directory = $root . '/components';
        $components = [];

        if (!is_dir($directory)) {
            self::$cache = [];

            return self::$cache;
        }

        $entries = glob($directory . '/*/component.json') ?: [];
        sort($entries);

        foreach ($entries as $file) {
            $manifest = self::load($file);
            if ($manifest === null) {
                continue;
            }

            $id = (string) ($manifest['id'] ?? basename(dirname($file)));
            if (!preg_match('/^[a-z][a-z0-9-]*$/', $id)) {
                self::log(sprintf('Component manifest %s has an invalid id "%s".', $file, $id));
                continue;
            }
            if (basename(dirname($file)) !== $id) {
                self::log(sprintf('Component directory and id disagree for "%s".', $id));
                continue;
            }

            $manifest['dir'] = dirname($file);
            $manifest['id'] = $id;
            $manifest['category'] = (string) ($manifest['category'] ?? 'content');
            $manifest['title'] = (string) ($manifest['title'] ?? ucfirst($id));
            $manifest['description'] = (string) ($manifest['description'] ?? '');
            $manifest['icon'] = (string) ($manifest['icon'] ?? 'block-default');
            $manifest['keywords'] = array_values(array_filter(array_map('strval', (array) ($manifest['keywords'] ?? []))));
            $manifest['props'] = self::normalizeEntries((array) ($manifest['props'] ?? []), false);
            $manifest['slots'] = self::normalizeEntries((array) ($manifest['slots'] ?? []), true);
            $manifest['customization'] = array_values((array) ($manifest['customization'] ?? []));
            $manifest['examples'] = array_values((array) ($manifest['examples'] ?? []));
            $manifest['supports'] = (array) ($manifest['supports'] ?? []);

            $components[$id] = $manifest;
        }

        self::$cache = $components;

        return self::$cache;
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function get(string $id): ?array
    {
        return self::all()[$id] ?? null;
    }

    /**
     * @return array<string, mixed>
     */
    public static function defaults(array $manifest): array
    {
        $defaults = [];

        foreach (['props', 'slots'] as $group) {
            foreach ((array) ($manifest[$group] ?? []) as $entry) {
                if (!is_array($entry) || !isset($entry['name'])) {
                    continue;
                }
                $defaults[(string) $entry['name']] = $entry['default'] ?? null;
            }
        }

        return $defaults;
    }

    /**
     * Build the WordPress block attribute schema for a component.
     *
     * @return array<string, array<string, mixed>>
     */
    public static function attributes(array $manifest): array
    {
        $attributes = [];

        foreach (['props', 'slots'] as $group) {
            foreach ((array) ($manifest[$group] ?? []) as $entry) {
                if (!is_array($entry) || !isset($entry['name'])) {
                    continue;
                }
                $name = (string) $entry['name'];
                if (!preg_match('/^[a-z][a-zA-Z0-9_]*$/', $name)) {
                    continue;
                }

                $type = self::wpType((string) ($entry['type'] ?? 'string'));
                $attribute = [
                    'type' => $type,
                    'default' => self::attributeDefault($entry['default'] ?? null, $type),
                ];
                if (!empty($entry['values']) && is_array($entry['values'])) {
                    $attribute['enum'] = array_values(array_map('strval', $entry['values']));
                }
                $attributes[$name] = $attribute;
            }
        }

        // Every block also accepts a JSON object of CSS custom-property
        // overrides. This is the shadcn-style "tune any value" escape hatch and
        // feeds $args['variables'] in render templates.
        if (!isset($attributes['variables'])) {
            $attributes['variables'] = [
                'type' => 'object',
                'default' => [],
            ];
        }

        return $attributes;
    }

    /**
     * Serialisable definition consumed by assets/editor.js.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function catalog(): array
    {
        $catalog = [];

        foreach (self::all() as $manifest) {
            $props = self::editorEntries($manifest['props']);
            $props[] = [
                'name' => 'variables',
                'label' => __('CSS variables', 'agency-components'),
                'type' => 'object',
                'default' => [],
                'control' => 'json',
                'description' => __('Optional JSON object of component CSS custom properties, for example {"--agency-ui-button-radius":"0"}.', 'agency-components'),
            ];

            $catalog[] = [
                'blockName' => 'agency-ui/' . $manifest['id'],
                'id' => $manifest['id'],
                'title' => $manifest['title'],
                'description' => $manifest['description'],
                'icon' => $manifest['icon'],
                'keywords' => $manifest['keywords'],
                'category' => 'agency-ui',
                'attributes' => self::attributes($manifest),
                'props' => $props,
                'slots' => self::editorEntries($manifest['slots']),
                'supports' => self::supports($manifest),
                'example' => $manifest['examples'][0] ?? null,
            ];
        }

        return $catalog;
    }

    /**
     * @return array<string, mixed>
     */
    public static function supports(array $manifest): array
    {
        $defaults = [
            'html' => false,
            'anchor' => true,
            'align' => ['wide', 'full'],
            'spacing' => [
                'margin' => true,
                'padding' => true,
            ],
        ];

        return array_replace_recursive($defaults, (array) ($manifest['supports'] ?? []));
    }

    /**
     * @param array<int, array<string, mixed>> $entries
     * @return array<int, array<string, mixed>>
     */
    private static function editorEntries(array $entries): array
    {
        $result = [];

        foreach ($entries as $entry) {
            if (!is_array($entry) || !isset($entry['name'])) {
                continue;
            }

            $copy = $entry;
            $copy['name'] = (string) $entry['name'];
            $copy['label'] = (string) ($entry['label'] ?? ucfirst(str_replace('_', ' ', $copy['name'])));
            $copy['type'] = (string) ($entry['type'] ?? 'string');
            $copy['control'] = (string) ($entry['control'] ?? '');
            $copy['format'] = (string) ($entry['format'] ?? 'text');
            $result[] = $copy;
        }

        return $result;
    }

    /**
     * @param array<mixed> $entries
     * @return array<int, array<string, mixed>>
     */
    private static function normalizeEntries(array $entries, bool $isSlot): array
    {
        $normalized = [];

        foreach ($entries as $key => $entry) {
            if (!is_array($entry)) {
                continue;
            }
            if (!isset($entry['name']) && is_string($key)) {
                $entry['name'] = $key;
            }
            if (!isset($entry['name'])) {
                continue;
            }

            $entry['name'] = (string) $entry['name'];
            $entry['type'] = (string) ($entry['type'] ?? 'string');
            if (!array_key_exists('default', $entry)) {
                $entry['default'] = $entry['type'] === 'boolean' ? false : ($entry['type'] === 'array' ? [] : '');
            }
            $entry['label'] = (string) ($entry['label'] ?? ucfirst(str_replace('_', ' ', $entry['name'])));
            $entry['format'] = (string) ($entry['format'] ?? ($isSlot ? 'text' : ''));
            $normalized[] = $entry;
        }

        return $normalized;
    }

    /**
     * @return array<string, mixed>|null
     */
    private static function load(string $file): ?array
    {
        $raw = @file_get_contents($file);
        if ($raw === false) {
            self::log(sprintf('Could not read component manifest %s.', $file));

            return null;
        }

        try {
            $decoded = json_decode($raw, true, 64, JSON_THROW_ON_ERROR);
        } catch (\JsonException $exception) {
            self::log(sprintf('Invalid JSON in %s: %s', $file, $exception->getMessage()));

            return null;
        }

        return is_array($decoded) ? $decoded : null;
    }

    private static function wpType(string $type): string
    {
        return match ($type) {
            'boolean' => 'boolean',
            'integer' => 'integer',
            'number' => 'number',
            'array', 'object' => 'array',
            default => 'string',
        };
    }

    private static function attributeDefault(mixed $default, string $type): mixed
    {
        return match ($type) {
            'boolean' => (bool) $default,
            'integer' => (int) $default,
            'number' => (float) $default,
            'array' => is_array($default) ? $default : [],
            default => is_scalar($default) ? (string) $default : '',
        };
    }

    private static function log(string $message): void
    {
        if (function_exists('agency_log')) {
            agency_log('components', $message);
        }
    }
}
