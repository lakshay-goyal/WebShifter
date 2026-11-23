<?php
/**
 * Redirects and 404 Log block.
 *
 * Rules come from agency.config.json. Rules promoted in wp-admin are stored in
 * a capped option and merged with the config rules. Requests in wp-admin, REST
 * and WP-CLI are never redirected.
 */

declare(strict_types=1);

namespace Agency\Modules\Redirects;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private const LOG_OPTION = 'agency_redirects_404_log';

    private const RULES_OPTION = 'agency_redirects_rules';

    private const ADMIN_SLUG = 'agency-redirects';

    private const MAX_STORED_RULES = 500;

    private static ?self $instance = null;

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public function boot(): void
    {
        if (!(bool) agency_config('redirects', 'enabled', true)) {
            return;
        }

        add_action('template_redirect', [$this, 'dispatch'], 1);
        add_action('admin_menu', [$this, 'registerAdminPage']);
        add_action('admin_post_agency_redirects_promote', [$this, 'handlePromote']);
    }

    public function dispatch(): void
    {
        if ($this->isExcludedRequest()) {
            return;
        }

        $path = $this->requestPath();
        $query = $this->queryString();

        foreach ($this->rules() as $rule) {
            $target = $this->match($path, $rule['from'], $rule['to']);
            if ($target === null) {
                continue;
            }

            if ($this->isSamePath($target, $path)) {
                continue;
            }

            if ((bool) agency_config('redirects', 'preserve_query', true) && $query !== '' && !str_contains($target, '?')) {
                $fragment = '';
                $hash = strpos($target, '#');
                if ($hash !== false) {
                    $fragment = substr($target, $hash);
                    $target = substr($target, 0, $hash);
                }
                $target .= '?' . $query . $fragment;
            }

            $this->redirect($target, $rule['status']);
        }

        if (!is_404()) {
            return;
        }

        $this->log404($path, $query);

        $fallback = trim((string) agency_config('redirects', 'redirect_404_to', ''));
        if ($fallback !== '' && !$this->isSamePath($fallback, $path)) {
            $this->redirect($fallback, 302);
        }
    }

    public function registerAdminPage(): void
    {
        add_management_page(
            __('Redirects', 'agency-redirects'),
            __('Redirects', 'agency-redirects'),
            'manage_options',
            self::ADMIN_SLUG,
            [$this, 'renderAdminPage']
        );
    }

    public function renderAdminPage(): void
    {
        if (!current_user_can('manage_options')) {
            return;
        }

        $notice = isset($_GET['agency_redirects_notice']) && is_scalar($_GET['agency_redirects_notice'])
            ? sanitize_key(wp_unslash((string) $_GET['agency_redirects_notice']))
            : '';
        $prefill = isset($_GET['agency_redirect_from']) && is_scalar($_GET['agency_redirect_from'])
            ? sanitize_text_field(wp_unslash((string) $_GET['agency_redirect_from']))
            : '';

        $log = $this->recentLog();
        $ruleCount = count($this->rules());

        echo '<div class="wrap">';
        echo '<h1>' . esc_html__('Redirects and 404 log', 'agency-redirects') . '</h1>';

        if ($notice === 'saved') {
            echo '<div class="notice notice-success is-dismissible"><p>' . esc_html__('Redirect saved.', 'agency-redirects') . '</p></div>';
        } elseif ($notice === 'error') {
            echo '<div class="notice notice-error is-dismissible"><p>' . esc_html__('The redirect was not saved. Check the path and destination.', 'agency-redirects') . '</p></div>';
        }

        printf(
            '<p>%s</p>',
            sprintf(
                /* translators: %d: number of active redirect rules. */
                esc_html__('%d active redirect rule(s), including rules from agency.config.json and rules promoted here.', 'agency-redirects'),
                $ruleCount
            )
        );

        echo '<h2>' . esc_html__('Promote a path to a redirect', 'agency-redirects') . '</h2>';
        echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '" style="max-width:760px">';
        echo '<input type="hidden" name="action" value="agency_redirects_promote" />';
        wp_nonce_field('agency_redirects_promote', 'agency_redirects_nonce');
        echo '<table class="form-table" role="presentation"><tbody>';
        echo '<tr><th scope="row"><label for="agency-redirect-from">' . esc_html__('From path', 'agency-redirects') . '</label></th>';
        echo '<td><input name="from" id="agency-redirect-from" type="text" class="regular-text" required value="' . esc_attr($prefill) . '" placeholder="/old-page" />';
        echo '<p class="description">' . esc_html__('Site-relative path. Prefix with regex: only if you are editing the config file.', 'agency-redirects') . '</p></td></tr>';
        echo '<tr><th scope="row"><label for="agency-redirect-to">' . esc_html__('Destination', 'agency-redirects') . '</label></th>';
        echo '<td><input name="to" id="agency-redirect-to" type="text" class="regular-text" required placeholder="/new-page or https://example.com/new" /></td></tr>';
        echo '<tr><th scope="row"><label for="agency-redirect-status">' . esc_html__('Status', 'agency-redirects') . '</label></th>';
        echo '<td><select name="status" id="agency-redirect-status">';
        foreach ([301, 302, 307, 308] as $status) {
            printf('<option value="%d">%d</option>', $status, $status);
        }
        echo '</select></td></tr>';
        echo '</tbody></table>';
        submit_button(__('Save redirect', 'agency-redirects'));
        echo '</form>';

        echo '<h2>' . esc_html__('Recent 404s', 'agency-redirects') . '</h2>';
        if ($log === []) {
            echo '<p>' . esc_html__('No 404s recorded yet.', 'agency-redirects') . '</p>';
            echo '</div>';

            return;
        }

        echo '<table class="widefat striped" style="max-width:1100px"><thead><tr>';
        echo '<th>' . esc_html__('Time', 'agency-redirects') . '</th>';
        echo '<th>' . esc_html__('Path', 'agency-redirects') . '</th>';
        echo '<th>' . esc_html__('Query', 'agency-redirects') . '</th>';
        echo '<th>' . esc_html__('Referrer', 'agency-redirects') . '</th>';
        echo '<th>' . esc_html__('Action', 'agency-redirects') . '</th>';
        echo '</tr></thead><tbody>';

        foreach (array_reverse($log) as $entry) {
            $entryPath = isset($entry['path']) ? (string) $entry['path'] : '/';
            $entryQuery = isset($entry['query']) ? (string) $entry['query'] : '';
            $entryReferer = isset($entry['referer']) ? (string) $entry['referer'] : '';
            $promoteUrl = add_query_arg(
                [
                    'page' => self::ADMIN_SLUG,
                    'agency_redirect_from' => $entryPath,
                ],
                admin_url('tools.php')
            );

            echo '<tr>';
            printf('<td>%s</td>', esc_html((string) ($entry['time'] ?? '')));
            printf('<td><code>%s</code></td>', esc_html($entryPath));
            printf('<td><code>%s</code></td>', esc_html($entryQuery));
            printf('<td>%s</td>', $entryReferer !== '' ? '<a href="' . esc_url($entryReferer) . '" rel="noreferrer noopener">' . esc_html($entryReferer) . '</a>' : '—');
            printf('<td><a class="button button-small" href="%s">%s</a></td>', esc_url($promoteUrl), esc_html__('Promote', 'agency-redirects'));
            echo '</tr>';
        }

        echo '</tbody></table>';
        echo '<p class="description">' . esc_html__('The log is capped by the max_log_rows setting. Paths are stored without IP addresses.', 'agency-redirects') . '</p>';
        echo '</div>';
    }

    public function handlePromote(): void
    {
        if (!current_user_can('manage_options')) {
            wp_die(
                esc_html__('You do not have permission to manage redirects.', 'agency-redirects'),
                '',
                ['response' => 403]
            );
        }

        check_admin_referer('agency_redirects_promote', 'agency_redirects_nonce');

        $from = isset($_POST['from']) && is_scalar($_POST['from'])
            ? trim(sanitize_text_field(wp_unslash((string) $_POST['from'])))
            : '';
        $to = isset($_POST['to']) && is_scalar($_POST['to'])
            ? trim(sanitize_text_field(wp_unslash((string) $_POST['to'])))
            : '';
        $status = isset($_POST['status']) && is_scalar($_POST['status']) ? (int) $_POST['status'] : 301;
        if (!in_array($status, [301, 302, 307, 308], true)) {
            $status = 301;
        }

        if (str_starts_with($from, 'regex:')) {
            $from = '';
        }
        if ($from !== '' && $from[0] !== '/') {
            $from = '/' . $from;
        }
        if ($to !== '' && $to[0] !== '/' && !preg_match('#^https?://#i', $to)) {
            $to = '/' . $to;
        }

        if ($from === '' || $to === '') {
            wp_safe_redirect(add_query_arg(['page' => self::ADMIN_SLUG, 'agency_redirects_notice' => 'error'], admin_url('tools.php')));
            exit;
        }

        $rules = get_option(self::RULES_OPTION, []);
        if (!is_array($rules)) {
            $rules = [];
        }
        $rules[] = [
            'from' => $from,
            'to' => $to,
            'status' => $status,
            'created' => gmdate('c'),
        ];
        if (count($rules) > self::MAX_STORED_RULES) {
            $rules = array_slice($rules, -self::MAX_STORED_RULES);
        }
        update_option(self::RULES_OPTION, $rules, false);

        wp_safe_redirect(add_query_arg(['page' => self::ADMIN_SLUG, 'agency_redirects_notice' => 'saved'], admin_url('tools.php')));
        exit;
    }

    private function isExcludedRequest(): bool
    {
        if (is_admin() || wp_doing_ajax() || wp_doing_cron()) {
            return true;
        }
        if (defined('REST_REQUEST') && REST_REQUEST) {
            return true;
        }
        if (defined('WP_CLI') && WP_CLI) {
            return true;
        }
        if (isset($GLOBALS['pagenow']) && $GLOBALS['pagenow'] === 'wp-login.php') {
            return true;
        }

        return false;
    }

    /**
     * @return array<int, array{from:string, to:string, status:int}>
     */
    private function rules(): array
    {
        $configured = (array) agency_config('redirects', 'rules', []);
        $stored = get_option(self::RULES_OPTION, []);
        if (!is_array($stored)) {
            $stored = [];
        }

        $rules = [];
        foreach (array_merge($configured, $stored) as $rule) {
            if (!is_array($rule)) {
                continue;
            }

            $from = isset($rule['from']) && is_scalar($rule['from']) ? trim((string) $rule['from']) : '';
            $to = isset($rule['to']) && is_scalar($rule['to']) ? trim((string) $rule['to']) : '';
            $status = isset($rule['status']) ? (int) $rule['status'] : 301;
            if (!in_array($status, [301, 302, 307, 308], true)) {
                $status = 301;
            }

            if ($from === '' || $to === '') {
                continue;
            }

            $rules[] = ['from' => $from, 'to' => $to, 'status' => $status];
        }

        return $rules;
    }

    /**
     * Returns a destination when the rule matches, or null when it does not.
     */
    private function match(string $path, string $from, string $to): ?string
    {
        if (str_starts_with($from, 'regex:')) {
            $pattern = substr($from, 6);
            if ($pattern === '' || @preg_match($pattern, '') === false) {
                agency_log('redirects', 'Invalid regex redirect rule skipped.', ['from' => $from]);

                return null;
            }

            if (@preg_match($pattern, $path) !== 1) {
                return null;
            }

            $replaced = @preg_replace($pattern, $to, $path);

            return is_string($replaced) ? $replaced : null;
        }

        $needle = '/' . ltrim($from, '/');
        $comparePath = $path;
        $compareNeedle = $needle;

        if (!(bool) agency_config('redirects', 'case_sensitive', false)) {
            $comparePath = strtolower($comparePath);
            $compareNeedle = strtolower($compareNeedle);
        }

        $same = $comparePath === $compareNeedle
            || rtrim($comparePath, '/') === rtrim($compareNeedle, '/');

        return $same ? $to : null;
    }

    private function redirect(string $target, int $status): void
    {
        $target = trim($target);
        if ($target === '') {
            return;
        }

        if (!in_array($status, [301, 302, 307, 308], true)) {
            $status = 301;
        }

        if ($target[0] === '/' && !str_starts_with($target, '//')) {
            $target = home_url($target);
        } elseif (!preg_match('#^https?://#i', $target)) {
            $target = home_url('/' . ltrim($target, '/'));
        }

        $target = esc_url_raw($target);
        if ($target === '') {
            return;
        }

        /** Filter the final redirect destination before headers are sent. */
        $target = (string) apply_filters('agency_redirect_target', $target, $status);

        wp_redirect($target, $status, 'Agency Redirects');
        exit;
    }

    private function isSamePath(string $target, string $path): bool
    {
        $targetPath = wp_parse_url($target, PHP_URL_PATH);
        if (!is_string($targetPath) || $targetPath === '') {
            return false;
        }

        $targetPath = rawurldecode($targetPath);
        $compareTarget = $targetPath;
        $comparePath = $path;
        if (!(bool) agency_config('redirects', 'case_sensitive', false)) {
            $compareTarget = strtolower($compareTarget);
            $comparePath = strtolower($comparePath);
        }

        $query = wp_parse_url($target, PHP_URL_QUERY);

        return rtrim($compareTarget, '/') === rtrim($comparePath, '/')
            && ($query === null || $query === '');
    }

    private function requestPath(): string
    {
        $uri = isset($_SERVER['REQUEST_URI']) ? wp_unslash((string) $_SERVER['REQUEST_URI']) : '/';
        $path = wp_parse_url($uri, PHP_URL_PATH);
        if (!is_string($path) || $path === '') {
            $path = '/';
        }

        $path = rawurldecode($path);

        $homePath = wp_parse_url(home_url('/'), PHP_URL_PATH);
        if (is_string($homePath) && $homePath !== '' && $homePath !== '/') {
            $prefix = rtrim($homePath, '/');
            if ($path === $prefix) {
                $path = '/';
            } elseif (str_starts_with($path, $prefix . '/')) {
                $path = substr($path, strlen($prefix));
            }
        }

        if ($path === '' || $path[0] !== '/') {
            $path = '/' . $path;
        }

        return $path;
    }

    private function queryString(): string
    {
        if (!isset($_SERVER['QUERY_STRING'])) {
            return '';
        }

        $query = ltrim(wp_unslash((string) $_SERVER['QUERY_STRING']), '?&');
        $query = preg_replace('/[\r\n]+/', '', $query);

        return is_string($query) ? $query : '';
    }

    private function log404(string $path, string $query): void
    {
        if (!(bool) agency_config('redirects', 'log_404', true)) {
            return;
        }

        $referer = isset($_SERVER['HTTP_REFERER']) ? esc_url_raw(wp_unslash((string) $_SERVER['HTTP_REFERER'])) : '';

        $entry = [
            'time' => gmdate('c'),
            'path' => $this->truncate($path, 300),
            'query' => $this->truncate($query, 300),
            'referer' => $this->truncate($referer, 300),
        ];

        $log = get_option(self::LOG_OPTION, []);
        if (!is_array($log)) {
            $log = [];
        }
        $log[] = $entry;

        $max = max(10, min(5000, (int) agency_config('redirects', 'max_log_rows', 500)));
        if (count($log) > $max) {
            $log = array_slice($log, -$max);
        }

        update_option(self::LOG_OPTION, $log, false);
    }

    /**
     * @return array<int, array<string, string>>
     */
    private function recentLog(): array
    {
        $log = get_option(self::LOG_OPTION, []);
        if (!is_array($log)) {
            return [];
        }

        $max = max(10, min(5000, (int) agency_config('redirects', 'max_log_rows', 500)));
        $log = array_slice($log, -$max);

        return array_values(array_filter($log, 'is_array'));
    }

    private function truncate(string $value, int $length): string
    {
        $value = wp_strip_all_tags($value);

        return function_exists('mb_substr') ? mb_substr($value, 0, $length) : substr($value, 0, $length);
    }
}

Plugin::instance()->boot();
