<?php
/**
 * Diagnostics block.
 *
 * Read-only system information, a nonce-gated debug.log tail, optional slow-hook
 * profiling, a capability-gated REST report and Site Health tests.
 */

declare(strict_types=1);

namespace Agency\Modules\Diagnostics;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private const PAGE_SLUG = 'agency-diagnostics';
    private const LOG_NONCE = 'agency_diagnostics_log';
    private const MAX_TAIL_BYTES = 262144;
    private const MAX_LOG_LINE_LENGTH = 1000;

    private ?string $lastHook = null;
    private float $lastHookAt = 0.0;

    /** @var array<string, float> */
    private array $hookTimes = [];

    public function boot(): void
    {
        if (!(bool) agency_config('diagnostics', 'enabled', true)) {
            return;
        }

        if ((bool) agency_config('diagnostics', 'admin_page', true)) {
            add_action('admin_menu', [$this, 'registerPage']);
        }

        add_action('rest_api_init', [$this, 'registerRoutes']);

        if ((bool) agency_config('diagnostics', 'health_checks', true)) {
            add_filter('site_status_tests', [$this, 'registerHealthTests']);
        }

        if (
            (bool) agency_config('diagnostics', 'slow_hooks', false)
            && is_admin()
            && $this->isDiagnosticsRequest()
        ) {
            add_action('all', [$this, 'recordHook'], 0);
        }
    }

    public function registerPage(): void
    {
        add_management_page(
            __('Diagnostics', 'agency-diagnostics'),
            __('Diagnostics', 'agency-diagnostics'),
            'manage_options',
            self::PAGE_SLUG,
            [$this, 'renderPage']
        );
    }

    public function registerRoutes(): void
    {
        register_rest_route('agency/v1', '/diagnostics', [
            'methods' => \WP_REST_Server::READABLE,
            'callback' => [$this, 'restDiagnostics'],
            'permission_callback' => static fn (): bool => current_user_can('manage_options'),
        ]);
    }

    public function renderPage(): void
    {
        if (!current_user_can('manage_options')) {
            wp_die(esc_html__('You do not have permission to view diagnostics.', 'agency-diagnostics'));
        }

        echo '<div class="wrap">';
        echo '<h1>' . esc_html__('Diagnostics', 'agency-diagnostics') . '</h1>';
        echo '<p>' . esc_html__('Read-only operational data for this WordPress installation. Sensitive values are masked.', 'agency-diagnostics') . '</p>';

        if ((bool) agency_config('diagnostics', 'system_info', true)) {
            $this->renderSystemInfo();
        }

        if ((bool) agency_config('diagnostics', 'log_tail', true)) {
            $this->renderLogTail();
        }

        if ((bool) agency_config('diagnostics', 'slow_hooks', false)) {
            $this->renderSlowHooks();
        }

        echo '</div>';
    }

    private function renderSystemInfo(): void
    {
        $info = $this->systemInfo();

        echo '<h2>' . esc_html__('System information', 'agency-diagnostics') . '</h2>';
        echo '<table class="widefat striped" style="max-width:960px"><tbody>';

        $this->row(__('PHP version', 'agency-diagnostics'), (string) $info['php']);
        $this->row(__('WordPress version', 'agency-diagnostics'), (string) $info['wordpress']);
        $this->row(__('Database version', 'agency-diagnostics'), (string) $info['database']);
        $this->row(__('Server software', 'agency-diagnostics'), (string) $info['server']);
        $this->row(__('Environment', 'agency-diagnostics'), (string) $info['environment']);
        $this->row(__('Active theme', 'agency-diagnostics'), (string) $info['theme']);
        $this->row(__('Memory limit', 'agency-diagnostics'), (string) $info['memory_limit']);
        $this->row(
            __('Object cache', 'agency-diagnostics'),
            !empty($info['object_cache']) ? __('External', 'agency-diagnostics') : __('Database', 'agency-diagnostics')
        );
        $this->row(
            __('WP-Cron', 'agency-diagnostics'),
            !empty($info['cron_disabled'])
                ? __('Disabled by DISABLE_WP_CRON', 'agency-diagnostics')
                : ($info['cron_next'] !== null ? sprintf(
                    /* translators: %s: next scheduled cron event time. */
                    __('Enabled; next event %s', 'agency-diagnostics'),
                    (string) $info['cron_next']
                ) : __('Enabled; no events scheduled', 'agency-diagnostics'))
        );
        $this->row(__('Disk space', 'agency-diagnostics'), $this->formatDisk($info));
        $this->row(
            __('Debug log', 'agency-diagnostics'),
            !empty($info['debug_log']['configured'])
                ? (!empty($info['debug_log']['readable']) ? __('Available', 'agency-diagnostics') : __('Configured but not readable', 'agency-diagnostics'))
                : __('Not configured', 'agency-diagnostics')
        );

        echo '</tbody></table>';

        $blocks = is_array($info['blocks'] ?? null) ? $info['blocks'] : [];
        echo '<h2>' . esc_html__('Enabled blocks', 'agency-diagnostics') . '</h2>';
        echo '<table class="widefat striped" style="max-width:960px"><thead><tr>';
        echo '<th>' . esc_html__('Block', 'agency-diagnostics') . '</th>';
        echo '<th>' . esc_html__('Version', 'agency-diagnostics') . '</th>';
        echo '<th>' . esc_html__('Preset', 'agency-diagnostics') . '</th>';
        echo '</tr></thead><tbody>';

        if ($blocks === []) {
            echo '<tr><td colspan="3">' . esc_html__('No block manifest is available.', 'agency-diagnostics') . '</td></tr>';
        } else {
            foreach ($blocks as $block) {
                if (!is_array($block)) {
                    continue;
                }
                echo '<tr>';
                echo '<td><code>' . esc_html((string) ($block['id'] ?? '')) . '</code></td>';
                echo '<td>' . esc_html((string) ($block['version'] ?? '')) . '</td>';
                echo '<td>' . esc_html((string) ($block['preset'] ?? 'default')) . '</td>';
                echo '</tr>';
            }
        }

        echo '</tbody></table>';
    }

    private function renderLogTail(): void
    {
        $nonce = isset($_GET['agency_log_nonce']) && is_string($_GET['agency_log_nonce'])
            ? sanitize_text_field(wp_unslash($_GET['agency_log_nonce']))
            : '';

        if ($nonce === '' || !wp_verify_nonce($nonce, self::LOG_NONCE)) {
            $url = add_query_arg(
                ['page' => self::PAGE_SLUG, 'agency_log' => '1'],
                admin_url('tools.php')
            );
            $url = wp_nonce_url($url, self::LOG_NONCE, 'agency_log_nonce');

            echo '<h2>' . esc_html__('Debug log', 'agency-diagnostics') . '</h2>';
            echo '<p>' . esc_html__('The log tail is protected by a nonce. Use the button below to reveal the last lines.', 'agency-diagnostics') . '</p>';
            printf(
                '<p><a class="button" href="%s">%s</a></p>',
                esc_url($url),
                esc_html__('Show log tail', 'agency-diagnostics')
            );
            return;
        }

        $path = $this->logPath();
        if ($path === '') {
            echo '<h2>' . esc_html__('Debug log', 'agency-diagnostics') . '</h2>';
            echo '<p>' . esc_html__('WP_DEBUG_LOG is not enabled, so no debug.log is available.', 'agency-diagnostics') . '</p>';
            return;
        }

        if (!is_readable($path)) {
            echo '<h2>' . esc_html__('Debug log', 'agency-diagnostics') . '</h2>';
            echo '<p>' . esc_html__('The debug log is configured but not readable by the web server.', 'agency-diagnostics') . '</p>';
            return;
        }

        $lines = $this->tail($path, $this->logLineCount());
        echo '<h2>' . esc_html__('Debug log tail', 'agency-diagnostics') . '</h2>';

        if ($lines === []) {
            echo '<p>' . esc_html__('The debug log is empty.', 'agency-diagnostics') . '</p>';
            return;
        }

        $masked = array_map([$this, 'maskSecrets'], $lines);
        echo '<pre style="max-height:32rem;overflow:auto;background:#111;color:#e5e7eb;padding:1rem;border-radius:6px;font-size:12px;line-height:1.5;white-space:pre-wrap;">';
        echo esc_html(implode("\n", $masked));
        echo '</pre>';
    }

    private function renderSlowHooks(): void
    {
        $hooks = $this->slowHooks();

        echo '<h2>' . esc_html__('Slow hooks (approximate)', 'agency-diagnostics') . '</h2>';
        if ($hooks === []) {
            echo '<p>' . esc_html__('No hook timings were recorded for this request.', 'agency-diagnostics') . '</p>';
            return;
        }

        echo '<p>' . esc_html__('Approximate timings collected while this page loaded. Nested callbacks can make the attribution imprecise.', 'agency-diagnostics') . '</p>';
        echo '<table class="widefat striped" style="max-width:960px"><thead><tr>';
        echo '<th>' . esc_html__('Hook', 'agency-diagnostics') . '</th>';
        echo '<th>' . esc_html__('Time', 'agency-diagnostics') . '</th>';
        echo '</tr></thead><tbody>';

        foreach ($hooks as $hook => $seconds) {
            echo '<tr>';
            echo '<td><code>' . esc_html($hook) . '</code></td>';
            echo '<td>' . esc_html(sprintf('%.1f ms', $seconds * 1000)) . '</td>';
            echo '</tr>';
        }

        echo '</tbody></table>';
    }

    private function row(string $label, string $value): void
    {
        printf(
            '<tr><th scope="row">%s</th><td>%s</td></tr>',
            esc_html($label),
            esc_html($value)
        );
    }

    /**
     * @return array<string, mixed>
     */
    private function systemInfo(): array
    {
        global $wpdb;

        $theme = function_exists('wp_get_theme') ? wp_get_theme() : null;
        $themeName = is_object($theme) ? trim((string) $theme->get('Name') . ' ' . (string) $theme->get('Version')) : '';

        $crons = function_exists('_get_cron_array') ? _get_cron_array() : [];
        $nextCron = is_array($crons) && $crons !== [] ? (int) array_key_first($crons) : 0;

        $free = null;
        $total = null;
        if (function_exists('disk_free_space')) {
            $value = @disk_free_space(ABSPATH);
            $free = is_numeric($value) ? (int) $value : null;
        }
        if (function_exists('disk_total_space')) {
            $value = @disk_total_space(ABSPATH);
            $total = is_numeric($value) ? (int) $value : null;
        }

        $logPath = $this->logPath();

        return [
            'php' => PHP_VERSION,
            'wordpress' => (string) get_bloginfo('version'),
            'database' => isset($wpdb) && is_object($wpdb) && method_exists($wpdb, 'db_version')
                ? (string) $wpdb->db_version()
                : '',
            'server' => isset($_SERVER['SERVER_SOFTWARE'])
                ? sanitize_text_field(wp_unslash((string) $_SERVER['SERVER_SOFTWARE']))
                : '',
            'environment' => function_exists('wp_get_environment_type') ? wp_get_environment_type() : 'production',
            'theme' => $themeName,
            'memory_limit' => (string) ini_get('memory_limit'),
            'disk_free' => $free,
            'disk_total' => $total,
            'object_cache' => function_exists('wp_using_ext_object_cache') && wp_using_ext_object_cache(),
            'cron_disabled' => defined('DISABLE_WP_CRON') && DISABLE_WP_CRON,
            'cron_next' => $nextCron > 0 ? gmdate('c', $nextCron) : null,
            'debug_log' => [
                'configured' => $logPath !== '',
                'readable' => $logPath !== '' && is_readable($logPath),
                'size' => $logPath !== '' && is_readable($logPath) ? (int) filesize($logPath) : 0,
            ],
            'blocks' => $this->blockManifest(),
        ];
    }

    /**
     * @return array<int, array<string, string>>
     */
    private function blockManifest(): array
    {
        if (!function_exists('agency_manifest')) {
            return [];
        }

        $manifest = agency_manifest();
        $modules = is_array($manifest['modules'] ?? null) ? $manifest['modules'] : [];
        $blocks = [];

        foreach ($modules as $id => $module) {
            if (!is_array($module)) {
                continue;
            }
            $blocks[] = [
                'id' => (string) $id,
                'version' => (string) ($module['version'] ?? ''),
                'preset' => (string) ($module['preset'] ?? 'default'),
            ];
        }

        return $blocks;
    }

    private function formatDisk(array $info): string
    {
        $free = $info['disk_free'] ?? null;
        $total = $info['disk_total'] ?? null;
        if (!is_int($free) || !is_int($total) || $total <= 0) {
            return __('Unknown', 'agency-diagnostics');
        }

        if (function_exists('size_format')) {
            return sprintf(
                /* translators: 1: free disk space, 2: total disk space. */
                __('%1$s free of %2$s', 'agency-diagnostics'),
                size_format($free),
                size_format($total)
            );
        }

        return sprintf('%d / %d bytes', $free, $total);
    }

    private function logLineCount(): int
    {
        return max(10, min(1000, (int) agency_config('diagnostics', 'log_lines', 100)));
    }

    private function logPath(): string
    {
        if (!defined('WP_DEBUG_LOG') || !WP_DEBUG_LOG) {
            return '';
        }

        if (is_string(WP_DEBUG_LOG) && WP_DEBUG_LOG !== '') {
            return WP_DEBUG_LOG;
        }

        return WP_CONTENT_DIR . '/debug.log';
    }

    /**
     * @return array<int, string>
     */
    private function tail(string $path, int $limit): array
    {
        if (!is_readable($path)) {
            return [];
        }

        $handle = fopen($path, 'rb');
        if ($handle === false) {
            return [];
        }

        $size = 0;
        if (fseek($handle, 0, SEEK_END) === 0) {
            $size = (int) ftell($handle);
        }
        if ($size <= 0) {
            fclose($handle);
            return [];
        }

        $start = max(0, $size - self::MAX_TAIL_BYTES);
        fseek($handle, $start);
        $data = stream_get_contents($handle);
        fclose($handle);

        if (!is_string($data) || $data === '') {
            return [];
        }

        $lines = preg_split('/\r\n|\r|\n/', $data);
        if (!is_array($lines)) {
            return [];
        }
        if ($start > 0) {
            array_shift($lines);
        }

        $lines = array_values(array_filter($lines, static fn (string $line): bool => $line !== ''));

        return array_slice($lines, -$limit);
    }

    private function maskSecrets(string $line): string
    {
        $line = preg_replace(
            '/((?:authorization|proxy-authorization)["\']?\s*[:=]\s*["\']?)([^\r\n"\'\s,}]+(?:\s+[^\r\n"\',}]+)?)/i',
            '$1[redacted]',
            $line
        ) ?? $line;
        $line = preg_replace('/(Bearer\s+)[A-Za-z0-9._\-]+/i', '$1[redacted]', $line) ?? $line;
        $line = preg_replace(
            '/((?:password|passwd|pwd|secret|token|api[_-]?key)["\']?\s*[:=]\s*["\']?)([^"\'\s,}]+)/i',
            '$1[redacted]',
            $line
        ) ?? $line;

        if (strlen($line) > self::MAX_LOG_LINE_LENGTH) {
            $line = substr($line, 0, self::MAX_LOG_LINE_LENGTH) . '…';
        }

        return $line;
    }

    public function recordHook(string $hook): void
    {
        $now = microtime(true);

        if ($this->lastHook !== null) {
            $delta = $now - $this->lastHookAt;
            if ($delta >= 0) {
                $this->hookTimes[$this->lastHook] = ($this->hookTimes[$this->lastHook] ?? 0.0) + $delta;
            }
        }

        $this->lastHook = $hook;
        $this->lastHookAt = $now;
    }

    /**
     * @return array<string, float>
     */
    private function slowHooks(): array
    {
        if ($this->lastHook !== null) {
            $delta = microtime(true) - $this->lastHookAt;
            if ($delta >= 0) {
                $this->hookTimes[$this->lastHook] = ($this->hookTimes[$this->lastHook] ?? 0.0) + $delta;
            }
            $this->lastHook = null;
        }

        $hooks = $this->hookTimes;
        arsort($hooks);

        return array_slice($hooks, 0, 10, true);
    }

    private function isDiagnosticsRequest(): bool
    {
        return isset($_GET['page'])
            && is_string($_GET['page'])
            && sanitize_key(wp_unslash($_GET['page'])) === self::PAGE_SLUG;
    }

    public function restDiagnostics(): \WP_REST_Response
    {
        $payload = [
            'ok' => true,
            'time' => gmdate('c'),
            'environment' => function_exists('wp_get_environment_type') ? wp_get_environment_type() : 'production',
        ];

        if ((bool) agency_config('diagnostics', 'system_info', true)) {
            $payload['system'] = $this->systemInfo();
        }

        if ((bool) agency_config('diagnostics', 'health_checks', true)) {
            $payload['health'] = [
                'https' => $this->isHttps(),
                'debug_mode' => (defined('WP_DEBUG') && WP_DEBUG),
                'debug_display' => defined('WP_DEBUG_DISPLAY')
                    ? (bool) WP_DEBUG_DISPLAY
                    : (defined('WP_DEBUG') && WP_DEBUG),
                'object_cache' => function_exists('wp_using_ext_object_cache') && wp_using_ext_object_cache(),
                'cron_disabled' => (defined('DISABLE_WP_CRON') && DISABLE_WP_CRON),
            ];
        }

        return agency_json($payload);
    }

    /**
     * @param array<string, mixed> $tests
     * @return array<string, mixed>
     */
    public function registerHealthTests(array $tests): array
    {
        if (!(bool) agency_config('diagnostics', 'health_checks', true)) {
            return $tests;
        }

        if (!isset($tests['direct']) || !is_array($tests['direct'])) {
            $tests['direct'] = [];
        }

        $tests['direct']['agency_https'] = [
            'label' => __('HTTPS is enabled', 'agency-diagnostics'),
            'test' => [$this, 'testHttps'],
        ];
        $tests['direct']['agency_debug_mode'] = [
            'label' => __('Debug mode is appropriate', 'agency-diagnostics'),
            'test' => [$this, 'testDebugMode'],
        ];
        $tests['direct']['agency_object_cache'] = [
            'label' => __('A persistent object cache is available', 'agency-diagnostics'),
            'test' => [$this, 'testObjectCache'],
        ];
        $tests['direct']['agency_cron'] = [
            'label' => __('WP-Cron is healthy', 'agency-diagnostics'),
            'test' => [$this, 'testCron'],
        ];

        return $tests;
    }

    /**
     * @return array<string, mixed>
     */
    public function testHttps(): array
    {
        $good = $this->isHttps();

        return $this->healthResult(
            'agency_https',
            __('HTTPS is enabled', 'agency-diagnostics'),
            $good,
            $good
                ? __('The site is served over HTTPS.', 'agency-diagnostics')
                : __('The site is not using HTTPS. Configure TLS and update the site URL.', 'agency-diagnostics')
        );
    }

    /**
     * @return array<string, mixed>
     */
    public function testDebugMode(): array
    {
        $environment = function_exists('wp_get_environment_type') ? wp_get_environment_type() : 'production';
        $debug = defined('WP_DEBUG') && WP_DEBUG;
        $display = defined('WP_DEBUG_DISPLAY') ? (bool) WP_DEBUG_DISPLAY : $debug;
        $good = (!$debug || $environment !== 'production') && (!$display || $environment !== 'production');

        return $this->healthResult(
            'agency_debug_mode',
            __('Debug mode is appropriate', 'agency-diagnostics'),
            $good,
            $good
                ? __('WP_DEBUG is off or this is not a production environment.', 'agency-diagnostics')
                : __('WP_DEBUG or WP_DEBUG_DISPLAY is enabled in production. Turn them off on the live site.', 'agency-diagnostics'),
            __('Security', 'agency-diagnostics'),
            'blue'
        );
    }

    /**
     * @return array<string, mixed>
     */
    public function testObjectCache(): array
    {
        $good = function_exists('wp_using_ext_object_cache') && wp_using_ext_object_cache();

        return $this->healthResult(
            'agency_object_cache',
            __('A persistent object cache is available', 'agency-diagnostics'),
            $good,
            $good
                ? __('An external object cache is in use.', 'agency-diagnostics')
                : __('No external object cache is active. Consider Redis or Memcached for high-traffic sites.', 'agency-diagnostics'),
            __('Performance', 'agency-diagnostics'),
            'blue'
        );
    }

    /**
     * @return array<string, mixed>
     */
    public function testCron(): array
    {
        $disabled = defined('DISABLE_WP_CRON') && DISABLE_WP_CRON;
        $crons = function_exists('_get_cron_array') ? _get_cron_array() : [];
        $next = is_array($crons) && $crons !== [] ? (int) array_key_first($crons) : 0;
        $overdue = $next > 0 && $next < (time() - HOUR_IN_SECONDS);
        $good = !$disabled && !$overdue;

        $description = $disabled
            ? __('DISABLE_WP_CRON is on. Confirm a real server cron job is calling wp-cron.php.', 'agency-diagnostics')
            : ($next > 0
                ? sprintf(
                    /* translators: %s: next scheduled cron event time. */
                    __('The next scheduled event is %s.', 'agency-diagnostics'),
                    gmdate('c', $next)
                )
                : __('No cron events are scheduled.', 'agency-diagnostics'));

        return $this->healthResult(
            'agency_cron',
            __('WP-Cron is healthy', 'agency-diagnostics'),
            $good,
            $description,
            __('Performance', 'agency-diagnostics'),
            'blue'
        );
    }

    /**
     * @return array<string, mixed>
     */
    private function healthResult(
        string $id,
        string $label,
        bool $good,
        string $description,
        string $badge = 'Security',
        string $color = 'blue'
    ): array {
        return [
            'label' => $label,
            'status' => $good ? 'good' : 'recommended',
            'badge' => [
                'label' => $badge,
                'color' => $color,
            ],
            'description' => '<p>' . esc_html($description) . '</p>',
            'test' => $id,
        ];
    }

    private function isHttps(): bool
    {
        if (is_ssl()) {
            return true;
        }

        return wp_parse_url(home_url('/'), PHP_URL_SCHEME) === 'https';
    }
}

(new Plugin())->boot();
