<?php
/**
 * Read module settings and turn them into a small, overridable CSS token layer.
 */

declare(strict_types=1);

namespace Agency\Modules\Components;

if (!defined('ABSPATH')) {
    exit;
}

final class Settings
{
    /** @var array<string, mixed>|null */
    private static ?array $presets = null;

    public static function get(string $key, mixed $default = null): mixed
    {
        if (!function_exists('agency_config')) {
            return $default;
        }

        $value = agency_config('components', $key, $default);

        return function_exists('apply_filters')
            ? apply_filters('agency_components_setting', $value, $key, $default)
            : $value;
    }

    public static function enabled(): bool
    {
        return (bool) self::get('enabled', true);
    }

    public static function blocksEnabled(): bool
    {
        return self::enabled() && (bool) self::get('enable_blocks', true);
    }

    public static function category(): string
    {
        $category = sanitize_key((string) self::get('category', 'agency-ui'));

        return $category !== '' ? $category : 'agency-ui';
    }

    /**
     * @return array<string, mixed>
     */
    public static function presets(): array
    {
        if (self::$presets !== null) {
            return self::$presets;
        }

        $root = defined('AGENCY_COMPONENTS_DIR') ? AGENCY_COMPONENTS_DIR : dirname(__DIR__);
        $file = $root . '/tokens/presets.json';
        $raw = is_file($file) ? @file_get_contents($file) : false;
        if ($raw === false) {
            self::$presets = [];

            return self::$presets;
        }

        $decoded = json_decode($raw, true);
        self::$presets = is_array($decoded) ? $decoded : [];

        return self::$presets;
    }

    /**
     * The complete settings-derived token CSS. It is intentionally small: the
     * base defaults live in assets/base.css, while this only emits preset,
     * density, radius, colour and motion overrides.
     */
    public static function css(): string
    {
        $presets = self::presets();
        $themes = (array) ($presets['themes'] ?? []);
        $densities = (array) ($presets['densities'] ?? []);
        $radii = (array) ($presets['radii'] ?? []);
        $modes = (array) ($presets['modes'] ?? []);
        $motion = (array) ($presets['motion'] ?? []);

        $root = [];

        $theme = (string) self::get('theme_preset', 'inherit');
        if ($theme !== 'inherit' && isset($themes[$theme]) && is_array($themes[$theme])) {
            $root = array_merge($root, $themes[$theme]);
        }

        $density = (string) self::get('density', 'comfortable');
        if (isset($densities[$density]) && is_array($densities[$density])) {
            $root = array_merge($root, $densities[$density]);
        }

        $radius = (string) self::get('radius_scale', 'inherit');
        if ($radius !== 'inherit' && isset($radii[$radius]) && is_array($radii[$radius])) {
            $root = array_merge($root, $radii[$radius]);
        }

        $motionSetting = (string) self::get('motion', 'full');
        if (isset($motion[$motionSetting]) && is_array($motion[$motionSetting])) {
            $root = array_merge($root, $motion[$motionSetting]);
        }

        $mode = (string) self::get('color_mode', 'light');
        if ($mode === 'dark' && isset($modes['dark']) && is_array($modes['dark'])) {
            $root = array_merge($root, $modes['dark']);
        }

        $accent = self::colorSetting('accent_color');
        $accentHover = self::colorSetting('accent_hover_color');
        $surface = self::colorSetting('surface_color');
        $text = self::colorSetting('text_color');

        if ($accent !== '') {
            $root['color-action'] = $accent;
            $root['color-action-hover'] = $accentHover !== '' ? $accentHover : $accent;
        }
        if ($surface !== '') {
            $root['color-surface'] = $surface;
        }
        if ($text !== '') {
            $root['color-text'] = $text;
        }

        $font = self::fontSetting('font_family');
        $headingFont = self::fontSetting('heading_font_family');
        if ($font !== '') {
            $root['font-body'] = $font;
        }
        if ($headingFont !== '') {
            $root['font-display'] = $headingFont;
        }

        $blocks = [];
        if ($root !== []) {
            $blocks[] = ':root{' . self::declarations($root) . '}';
        }

        foreach ($themes as $name => $variables) {
            if (is_array($variables)) {
                $blocks[] = '[data-agency-ui-theme="' . esc_attr((string) $name) . '"], .agency-ui-theme-' . sanitize_html_class((string) $name) . '{' . self::declarations($variables) . '}';
            }
        }
        foreach ($densities as $name => $variables) {
            if (is_array($variables)) {
                $blocks[] = '[data-agency-ui-density="' . esc_attr((string) $name) . '"], .agency-ui-density-' . sanitize_html_class((string) $name) . '{' . self::declarations($variables) . '}';
            }
        }
        foreach ($radii as $name => $variables) {
            if (is_array($variables)) {
                $blocks[] = '[data-agency-ui-radius="' . esc_attr((string) $name) . '"], .agency-ui-radius-' . sanitize_html_class((string) $name) . '{' . self::declarations($variables) . '}';
            }
        }
        foreach ($modes as $name => $variables) {
            if (is_array($variables)) {
                $blocks[] = '[data-agency-ui-mode="' . esc_attr((string) $name) . '"], .agency-ui-mode-' . sanitize_html_class((string) $name) . '{' . self::declarations($variables) . '}';
            }
        }
        foreach ($motion as $name => $variables) {
            if (is_array($variables)) {
                $blocks[] = '[data-agency-ui-motion="' . esc_attr((string) $name) . '"], .agency-ui-motion-' . sanitize_html_class((string) $name) . '{' . self::declarations($variables) . '}';
            }
        }

        if ($mode === 'auto' && isset($modes['dark']) && is_array($modes['dark'])) {
            $dark = self::declarations($modes['dark']);
            $blocks[] = '@media (prefers-color-scheme: dark){:root{' . $dark . '}[data-agency-ui-mode="auto"],.agency-ui-mode-auto{' . $dark . '}}';
        }

        return implode("\n", $blocks);
    }

    /**
     * @param array<string, mixed> $variables
     */
    private static function declarations(array $variables): string
    {
        $parts = [];

        foreach ($variables as $key => $value) {
            $name = Support::cssName('--agency-ui-' . Support::kebab((string) $key));
            if ($name === '' || !is_scalar($value)) {
                continue;
            }
            $safe = Support::cssValue($value);
            if ($safe !== '') {
                $parts[] = $name . ':' . $safe;
            }
        }

        return implode(';', $parts);
    }

    private static function colorSetting(string $key): string
    {
        $value = trim((string) self::get($key, ''));
        if ($value === '') {
            return '';
        }

        $safe = Support::cssValue($value);

        return preg_match('/^[#a-zA-Z0-9.,%()\s\/-]+$/', $safe) ? $safe : '';
    }

    private static function fontSetting(string $key): string
    {
        $value = trim((string) self::get($key, ''));
        if ($value === '') {
            return '';
        }

        $safe = Support::cssValue($value);

        return preg_match('/^[#a-zA-Z0-9.,%()\s\'"\/-]+$/', $safe) ? $safe : '';
    }
}
