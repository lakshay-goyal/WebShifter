<?php
/**
 * Agency Core — foundation block.
 *
 * Provides the health endpoint, a read-only block inspector and small
 * integration hooks. Runtime helpers live in the generated loader.
 */

declare(strict_types=1);

namespace Agency\Core;

if (!defined('ABSPATH')) {
    exit;
}

require_once __DIR__ . '/ClientSettings.php';

final class Plugin
{
    private static ?self $instance = null;

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public function boot(): void
    {
        ClientSettings::boot();
        add_action('rest_api_init', [$this, 'registerRoutes']);
        add_action('admin_menu', [$this, 'registerAdminPage']);
        add_action('init', [$this, 'loadTextdomain']);
        add_action('agency_blocks_loaded', [$this, 'announce']);
    }

    public function loadTextdomain(): void
    {
        load_muplugin_textdomain('agency-core', dirname(plugin_basename(__FILE__)) . '/languages');
    }

    /**
     * @param array<string, mixed> $manifest
     */
    public function announce(array $manifest): void
    {
        do_action('agency_core_ready', $manifest);
    }

    public function registerRoutes(): void
    {
        if ((bool) agency_config('core', 'health_endpoint', true)) {
            register_rest_route('agency/v1', '/health', [
                'methods' => \WP_REST_Server::READABLE,
                'callback' => [$this, 'health'],
                'permission_callback' => '__return_true',
            ]);
        }

        if ((bool) agency_config('core', 'modules_endpoint', false)) {
            register_rest_route('agency/v1', '/modules', [
                'methods' => \WP_REST_Server::READABLE,
                'callback' => [$this, 'modules'],
                'permission_callback' => static fn (): bool => current_user_can('manage_options'),
            ]);
        }
    }

    public function health(): \WP_REST_Response
    {
        $payload = [
            'ok' => true,
            'service' => 'wordpress',
            'generated_at' => agency_manifest()['generated_at'] ?? null,
            'time' => gmdate('c'),
            'environment' => function_exists('wp_get_environment_type') ? wp_get_environment_type() : 'production',
        ];

        /**
         * Filter the liveness payload. Keep this free of secrets.
         *
         * @param array<string, mixed> $payload
         */
        $payload = apply_filters('agency_health_payload', $payload);

        return agency_json($payload);
    }

    public function modules(): \WP_REST_Response
    {
        $manifest = agency_manifest();

        return agency_json([
            'name' => $manifest['name'] ?? '',
            'generated_at' => $manifest['generated_at'] ?? null,
            'modules' => array_values($manifest['modules'] ?? []),
            'disabled' => $manifest['disabled'] ?? [],
        ]);
    }

    public function registerAdminPage(): void
    {
        if (!(bool) agency_config('core', 'admin_panel', true)) {
            return;
        }

        add_management_page(
            __('Agency Blocks', 'agency-core'),
            __('Agency Blocks', 'agency-core'),
            'manage_options',
            'agency-blocks',
            [$this, 'renderAdminPage']
        );
    }

    public function renderAdminPage(): void
    {
        if (!current_user_can('manage_options')) {
            return;
        }

        $manifest = agency_manifest();
        $brand = (string) agency_config('core', 'brand_name', 'Agency');
        $support = (string) agency_config('core', 'support_email', '');

        echo '<div class="wrap">';
        printf('<h1>%s</h1>', esc_html(sprintf(__('%s service blocks', 'agency-core'), $brand)));
        printf(
            '<p>%s <code>%s</code></p>',
            esc_html__('Generated at', 'agency-core'),
            esc_html((string) ($manifest['generated_at'] ?? 'unknown'))
        );

        echo '<table class="widefat striped" style="max-width:960px">';
        echo '<thead><tr>';
        echo '<th>' . esc_html__('Block', 'agency-core') . '</th>';
        echo '<th>' . esc_html__('Version', 'agency-core') . '</th>';
        echo '<th>' . esc_html__('Category', 'agency-core') . '</th>';
        echo '<th>' . esc_html__('Preset', 'agency-core') . '</th>';
        echo '</tr></thead><tbody>';

        foreach (($manifest['modules'] ?? []) as $id => $module) {
            echo '<tr>';
            printf('<td><strong>%s</strong><br><code>%s</code></td>', esc_html((string) ($module['name'] ?? $id)), esc_html((string) $id));
            printf('<td>%s</td>', esc_html((string) ($module['version'] ?? '')));
            printf('<td>%s</td>', esc_html((string) ($module['category'] ?? '')));
            printf('<td>%s</td>', esc_html((string) ($module['preset'] ?? 'default')));
            echo '</tr>';
        }

        echo '</tbody></table>';
        echo '<p style="margin-top:1.5em">' . esc_html__('Service composition is developer-managed. Edit client values under Settings → Client settings, content and design in the Site Editor, and products and checkout in WooCommerce.', 'agency-core') . '</p>';
        if ($support !== '') {
            printf('<p>%s <a href="mailto:%s">%s</a></p>', esc_html__('Support:', 'agency-core'), esc_attr($support), esc_html($support));
        }
        echo '</div>';
    }
}

Plugin::instance()->boot();
