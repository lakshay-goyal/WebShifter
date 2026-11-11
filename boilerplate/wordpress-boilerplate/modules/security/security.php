<?php
/**
 * Security Hardening block.
 *
 * Owns XML-RPC/file-editor hardening, version disclosure, user enumeration
 * protection, login throttling and response security headers.
 */

declare(strict_types=1);

namespace Agency\Modules\Security;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private const LOGIN_TRANSIENT_PREFIX = 'agency_security_login_';

    public function boot(): void
    {
        if (!(bool) agency_config('security', 'enabled', true)) {
            return;
        }

        if ((bool) agency_config('security', 'disable_file_editor', true)) {
            $this->disableFileEditor();
        }

        if ((bool) agency_config('security', 'disable_xmlrpc', true)) {
            add_filter('xmlrpc_enabled', '__return_false');
            add_filter('xmlrpc_methods', [$this, 'removeAllXmlrpcMethods']);
            add_filter('wp_headers', [$this, 'removePingbackHeader']);
        }

        if ((bool) agency_config('security', 'remove_version', true)) {
            remove_action('wp_head', 'wp_generator');
            add_filter('the_generator', '__return_empty_string');
            add_filter('script_loader_src', [$this, 'removeAssetVersion'], 15);
            add_filter('style_loader_src', [$this, 'removeAssetVersion'], 15);
        }

        if ((bool) agency_config('security', 'disable_pingbacks', true)) {
            add_filter('pings_open', '__return_false');
            add_filter('xmlrpc_methods', [$this, 'removePingbackMethods']);
            add_filter('wp_headers', [$this, 'removePingbackHeader']);
        }

        add_action('send_headers', [$this, 'sendSecurityHeaders']);

        if ((bool) agency_config('security', 'force_https', false)) {
            add_action('template_redirect', [$this, 'forceHttps'], 1);
            add_action('admin_init', [$this, 'forceHttps'], 1);
            add_action('login_init', [$this, 'forceHttps'], 1);
        }

        if ((bool) agency_config('security', 'login_limit', true)) {
            add_filter('authenticate', [$this, 'checkLoginLimit'], 5, 3);
            add_action('wp_login_failed', [$this, 'recordLoginFailure']);
            add_action('wp_login', [$this, 'clearLoginFailures'], 10, 2);
        }

        add_action('template_redirect', [$this, 'blockAuthorScan'], 1);
        add_filter('rest_endpoints', [$this, 'restrictRestUsers']);
        add_filter('wp_sitemaps_add_provider', [$this, 'filterSitemapProvider'], 10, 2);
    }

    private function disableFileEditor(): void
    {
        if (!defined('DISALLOW_FILE_EDIT')) {
            define('DISALLOW_FILE_EDIT', true);
        }
    }

    /**
     * @param array<string, mixed> $methods
     * @return array<string, mixed>
     */
    public function removeAllXmlrpcMethods(array $methods): array
    {
        return [];
    }

    /**
     * @param array<string, mixed> $methods
     * @return array<string, mixed>
     */
    public function removePingbackMethods(array $methods): array
    {
        unset($methods['pingback.ping'], $methods['pingback.extensions.getPingbacks']);

        return $methods;
    }

    /**
     * @param array<string, string> $headers
     * @return array<string, string>
     */
    public function removePingbackHeader(array $headers): array
    {
        unset($headers['X-Pingback']);

        return $headers;
    }

    /**
     * @param mixed $src
     * @return mixed
     */
    public function removeAssetVersion(mixed $src)
    {
        if (!is_string($src) || $src === '') {
            return $src;
        }
        if (is_admin() || (function_exists('wp_doing_ajax') && wp_doing_ajax())) {
            return $src;
        }

        // Hide the core version without discarding the theme/plugin version
        // keys that invalidate old storefront CSS and JavaScript after edits.
        global $wp_version;
        $query = wp_parse_url($src, PHP_URL_QUERY);
        if (!is_string($query)) { return $src; }
        parse_str($query, $args);
        return isset($args['ver']) && is_string($args['ver']) && $args['ver'] === $wp_version
            ? (string) remove_query_arg('ver', $src)
            : $src;
    }

    public function sendSecurityHeaders(): void
    {
        if (headers_sent()) {
            return;
        }

        if ((bool) agency_config('security', 'security_headers', true)) {
            header('X-Content-Type-Options: nosniff');
            header('Referrer-Policy: strict-origin-when-cross-origin');
            header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
            header('X-Frame-Options: SAMEORIGIN');

            $hsts = max(0, (int) agency_config('security', 'hsts_max_age', 31536000));
            $forceHttps = (bool) agency_config('security', 'force_https', false);
            if ($hsts > 0 && (is_ssl() || $forceHttps)) {
                header('Strict-Transport-Security: max-age=' . $hsts . '; includeSubDomains');
            }
        }

        $extra = agency_config('security', 'headers', []);
        if (!is_array($extra)) {
            return;
        }

        foreach ($extra as $name => $value) {
            if (!is_string($name) || !preg_match('/^[A-Za-z0-9-]+$/', $name)) {
                continue;
            }
            if (!is_scalar($value)) {
                continue;
            }

            $headerValue = trim(str_replace(["\r", "\n"], '', (string) $value));
            if ($headerValue === '') {
                continue;
            }

            header($name . ': ' . $headerValue);
        }
    }

    public function forceHttps(): void
    {
        if (!(bool) agency_config('security', 'force_https', false) || is_ssl()) {
            return;
        }
        if ((defined('WP_CLI') && WP_CLI) || (defined('DOING_CRON') && DOING_CRON)) {
            return;
        }
        if (defined('REST_REQUEST') && REST_REQUEST) {
            return;
        }
        if (defined('XMLRPC_REQUEST') && XMLRPC_REQUEST) {
            return;
        }
        if (function_exists('wp_doing_ajax') && wp_doing_ajax()) {
            return;
        }

        $parts = wp_parse_url(home_url('/'));
        $host = is_array($parts) && isset($parts['host']) ? (string) $parts['host'] : '';
        if ($host === '') {
            return;
        }

        $port = is_array($parts) && isset($parts['port']) ? ':' . (int) $parts['port'] : '';
        $uri = isset($_SERVER['REQUEST_URI'])
            ? sanitize_text_field(wp_unslash((string) $_SERVER['REQUEST_URI']))
            : '/';
        if ($uri === '' || $uri[0] !== '/') {
            $uri = '/' . ltrim($uri, '/');
        }

        wp_safe_redirect('https://' . $host . $port . $uri, 301, 'Agency Security');
        exit;
    }

    public function blockAuthorScan(): void
    {
        if (!(bool) agency_config('security', 'block_author_scan', true)) {
            return;
        }
        if (is_admin() || (defined('WP_CLI') && WP_CLI) || (defined('DOING_CRON') && DOING_CRON)) {
            return;
        }
        if (defined('REST_REQUEST') && REST_REQUEST) {
            return;
        }
        if (function_exists('wp_doing_ajax') && wp_doing_ajax()) {
            return;
        }
        if (!isset($_GET['author']) || !is_string($_GET['author'])) {
            return;
        }

        $author = sanitize_text_field(wp_unslash($_GET['author']));
        if (!ctype_digit($author)) {
            return;
        }

        status_header(404);
        nocache_headers();
        wp_die(
            esc_html__('The requested author archive is not available.', 'agency-security'),
            esc_html__('Not found', 'agency-security'),
            ['response' => 404]
        );
    }

    /**
     * Remove user endpoints for guests when either user-enumeration setting is on.
     *
     * @param array<string, mixed> $endpoints
     * @return array<string, mixed>
     */
    public function restrictRestUsers(array $endpoints): array
    {
        $restrict = (bool) agency_config('security', 'restrict_rest_users', false)
            || (bool) agency_config('security', 'disable_user_enumeration', true);

        if (!$restrict || is_user_logged_in()) {
            return $endpoints;
        }

        foreach (array_keys($endpoints) as $route) {
            if (is_string($route) && str_starts_with($route, '/wp/v2/users')) {
                unset($endpoints[$route]);
            }
        }

        return $endpoints;
    }

    /**
     * @param mixed $provider
     * @return mixed
     */
    public function filterSitemapProvider(mixed $provider, mixed $name = null)
    {
        if ((bool) agency_config('security', 'disable_user_enumeration', true) && $name === 'users') {
            return false;
        }

        return $provider;
    }

    /**
     * @param mixed $user
     * @return mixed
     */
    public function checkLoginLimit(mixed $user, mixed $username, mixed $password)
    {
        if ($user instanceof \WP_User || $user instanceof \WP_Error) {
            return $user;
        }
        if (!is_string($username) || trim($username) === '') {
            return $user;
        }
        if (!(bool) agency_config('security', 'login_limit', true)) {
            return $user;
        }

        $limit = max(1, (int) agency_config('security', 'login_limit_attempts', 5));
        $data = get_transient($this->loginKey($username));
        $count = is_array($data) && isset($data['count']) ? (int) $data['count'] : 0;

        if ($count >= $limit) {
            agency_log('security', 'Login attempt blocked by the failed-login limiter.', [
                'ip' => function_exists('agency_client_ip') ? agency_client_ip() : 'unknown',
            ]);

            return new \WP_Error(
                'agency_login_limited',
                esc_html__('Too many failed login attempts. Please try again later.', 'agency-security')
            );
        }

        return $user;
    }

    public function recordLoginFailure(mixed $username): void
    {
        if (!is_string($username) || trim($username) === '') {
            return;
        }

        $window = max(60, (int) agency_config('security', 'login_limit_window', 900));
        $key = $this->loginKey($username);
        $data = get_transient($key);

        if (!is_array($data) || !isset($data['count'], $data['expires'])) {
            $data = ['count' => 0, 'expires' => time() + $window];
        }

        $data['count'] = (int) $data['count'] + 1;
        $remaining = max(1, (int) $data['expires'] - time());
        set_transient($key, $data, $remaining);
    }

    public function clearLoginFailures(mixed $userLogin, mixed $user = null): void
    {
        $identifiers = [];
        if (is_string($userLogin) && trim($userLogin) !== '') {
            $identifiers[] = $userLogin;
        }
        if ($user instanceof \WP_User) {
            $identifiers[] = (string) $user->user_login;
            $identifiers[] = (string) $user->user_email;
        }

        foreach (array_unique($identifiers) as $identifier) {
            if ($identifier !== '') {
                delete_transient($this->loginKey($identifier));
            }
        }
    }

    private function loginKey(string $username): string
    {
        $ip = function_exists('agency_client_ip') ? agency_client_ip() : '0.0.0.0';

        return self::LOGIN_TRANSIENT_PREFIX . md5(strtolower(trim($username)) . '|' . $ip);
    }
}

(new Plugin())->boot();
