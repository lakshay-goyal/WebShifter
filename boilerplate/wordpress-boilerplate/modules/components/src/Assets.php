<?php
/**
 * Register and enqueue the component token layer, component stylesheets and
 * the shared editor experience.
 */

declare(strict_types=1);

namespace Agency\Modules\Components;

if (!defined('ABSPATH')) {
    exit;
}

final class Assets
{
    private static bool $inlineAdded = false;

    private static bool $editorLocalized = false;

    /** @var array<string, string>|null */
    private static ?array $bundleCache = null;

    public static function boot(): void
    {
        add_action('init', [self::class, 'register'], 5);
        add_action('wp_enqueue_scripts', [self::class, 'enqueueBase']);
        add_action('enqueue_block_assets', [self::class, 'enqueueBase']);
        add_action('enqueue_block_editor_assets', [self::class, 'enqueueEditor']);
    }

    public static function register(): void
    {
        if (!Settings::enabled()) {
            return;
        }

        $version = defined('AGENCY_COMPONENTS_VERSION') ? AGENCY_COMPONENTS_VERSION : '1.0.0';
        $loadStyles = (bool) Settings::get('load_styles', true);

        if ($loadStyles) {
            wp_register_style(
                'agency-ui-base',
                self::url('assets/base.css'),
                [],
                $version . '.' . self::mtime('assets/base.css')
            );

            foreach (Registry::all() as $id => $manifest) {
                $relative = 'components/' . $id . '/style.css';
                if (!is_file(self::path($relative))) {
                    continue;
                }
                wp_register_style(
                    'agency-ui-' . $id,
                    self::url($relative),
                    ['agency-ui-base'],
                    $version . '.' . self::mtime($relative)
                );
            }

            wp_register_style(
                'agency-ui-editor',
                self::url('assets/editor.css'),
                ['agency-ui-base'],
                $version . '.' . self::mtime('assets/editor.css')
            );
        }

        wp_register_script(
            'agency-ui-editor',
            self::url('assets/editor.js'),
            ['wp-blocks', 'wp-element', 'wp-block-editor', 'wp-components', 'wp-i18n', 'wp-server-side-render'],
            $version . '.' . self::mtime('assets/editor.js'),
            true
        );
    }

    public static function enqueueBase(): void
    {
        if (!Settings::enabled() || !(bool) Settings::get('load_styles', true) || !wp_style_is('agency-ui-base', 'registered')) {
            return;
        }

        wp_enqueue_style('agency-ui-base');
        self::addInlineCss();

        if (is_admin() && (string) Settings::get('load_mode', 'per-component') === 'per-component') {
            self::enqueueAllComponents();
        }
    }

    public static function enqueueEditor(): void
    {
        if (!Settings::enabled()) {
            return;
        }

        self::localizeEditor();
        if ((bool) Settings::get('load_styles', true) && wp_style_is('agency-ui-editor', 'registered')) {
            wp_enqueue_style('agency-ui-editor');
        }
        wp_enqueue_script('agency-ui-editor');
        if ((string) Settings::get('load_mode', 'per-component') === 'per-component') {
            self::enqueueAllComponents();
        }
    }

    public static function enqueueComponent(string $id): void
    {
        if (!Settings::enabled() || !(bool) Settings::get('load_styles', true)) {
            return;
        }

        $mode = (string) Settings::get('load_mode', 'per-component');
        if ($mode === 'bundle' || $mode === '') {
            return;
        }

        $handle = 'agency-ui-' . Support::kebab($id);
        if (wp_style_is($handle, 'registered')) {
            wp_enqueue_style($handle);
        }
    }

    public static function enqueueAllComponents(): void
    {
        if (!Settings::enabled() || !(bool) Settings::get('load_styles', true)) {
            return;
        }

        foreach (array_keys(Registry::all()) as $id) {
            $handle = 'agency-ui-' . $id;
            if (wp_style_is($handle, 'registered')) {
                wp_enqueue_style($handle);
            }
        }
    }

    private static function localizeEditor(): void
    {
        if (self::$editorLocalized) {
            return;
        }

        wp_localize_script('agency-ui-editor', 'agencyUiComponents', Registry::catalog());
        wp_localize_script('agency-ui-editor', 'agencyUiIcons', Icons::names());
        wp_localize_script('agency-ui-editor', 'agencyUiEditorConfig', [
            'preview' => (bool) Settings::get('editor_preview', true),
            'category' => Settings::category(),
            'textdomain' => 'agency-components',
        ]);

        self::$editorLocalized = true;
    }

    private static function addInlineCss(): void
    {
        if (self::$inlineAdded) {
            return;
        }

        $css = Settings::css();
        if ((string) Settings::get('load_mode', 'per-component') === 'bundle') {
            $bundle = self::bundleCss();
            if ($bundle !== '') {
                $css .= "\n" . $bundle;
            }
        }

        if ($css !== '') {
            wp_add_inline_style('agency-ui-base', $css);
        }

        self::$inlineAdded = true;
    }

    private static function bundleCss(): string
    {
        if (self::$bundleCache !== null) {
            return self::$bundleCache['css'] ?? '';
        }

        $parts = [];
        foreach (array_keys(Registry::all()) as $id) {
            $relative = 'components/' . $id . '/style.css';
            $file = self::path($relative);
            if (is_file($file) && is_readable($file)) {
                $contents = @file_get_contents($file);
                if (is_string($contents) && trim($contents) !== '') {
                    $parts[] = '/* ' . $id . ' */' . "\n" . $contents;
                }
            }
        }

        self::$bundleCache = ['css' => implode("\n", $parts)];

        return self::$bundleCache['css'];
    }

    private static function path(string $relative): string
    {
        $root = defined('AGENCY_COMPONENTS_DIR') ? AGENCY_COMPONENTS_DIR : dirname(__DIR__);

        return $root . '/' . ltrim($relative, '/');
    }

    private static function url(string $relative): string
    {
        $base = defined('AGENCY_COMPONENTS_URL') ? AGENCY_COMPONENTS_URL : '';
        if ($base === '') {
            return '';
        }

        return rtrim($base, '/') . '/' . ltrim($relative, '/');
    }

    private static function mtime(string $relative): string
    {
        $file = self::path($relative);
        $time = is_file($file) ? filemtime($file) : false;

        return $time !== false ? (string) $time : '0';
    }
}
