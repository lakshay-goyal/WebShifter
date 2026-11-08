<?php
/**
 * Maintenance Mode block.
 *
 * Serves a branded maintenance response while keeping wp-admin, WP-CLI, REST,
 * cron, health checks, allowlisted IPs and bypass-cookie holders working.
 */

declare(strict_types=1);

namespace Agency\Modules\Maintenance;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private const COOKIE_NAME = 'agency_maintenance_bypass';

    public function boot(): void
    {
        if (!(bool) agency_config('maintenance', 'enabled', false)) {
            return;
        }

        add_action('template_redirect', [$this, 'maybeMaintenance'], 1);
    }

    public function maybeMaintenance(): void
    {
        if (!(bool) agency_config('maintenance', 'enabled', false)) {
            return;
        }
        if ($this->isExemptRequest() || $this->hasEnded()) {
            return;
        }
        if ($this->acceptBypassToken()) {
            return;
        }
        if ($this->hasBypassCookie()) {
            return;
        }
        if ((bool) agency_config('maintenance', 'allow_admins', true) && current_user_can('manage_options')) {
            return;
        }
        if ($this->isAllowedIp()) {
            return;
        }
        if ((bool) agency_config('maintenance', 'allow_feeds', false) && is_feed()) {
            return;
        }

        $this->render();
    }

    private function isExemptRequest(): bool
    {
        if (is_admin()) {
            return true;
        }
        if ((defined('WP_CLI') && WP_CLI) || (defined('DOING_CRON') && DOING_CRON)) {
            return true;
        }
        if (defined('REST_REQUEST') && REST_REQUEST) {
            return true;
        }
        if (defined('XMLRPC_REQUEST') && XMLRPC_REQUEST) {
            return true;
        }
        if (function_exists('wp_doing_ajax') && wp_doing_ajax()) {
            return true;
        }

        $uri = isset($_SERVER['REQUEST_URI'])
            ? sanitize_text_field(wp_unslash((string) $_SERVER['REQUEST_URI']))
            : '';

        return $uri !== '' && str_contains($uri, '/wp-json/agency/v1/health');
    }

    private function hasEnded(): bool
    {
        $endTime = trim((string) agency_config('maintenance', 'end_time', ''));
        if ($endTime === '') {
            return false;
        }

        $timestamp = strtotime($endTime);
        if ($timestamp === false) {
            return false;
        }

        return time() >= $timestamp;
    }

    private function acceptBypassToken(): bool
    {
        $key = trim((string) agency_config('maintenance', 'bypass_key', ''));
        if ($key === '') {
            return false;
        }

        $matchedArg = '';
        if (array_key_exists($key, $_GET) && is_string($_GET[$key])) {
            $matchedArg = $key;
        } elseif (
            isset($_GET['agency_bypass'])
            && is_string($_GET['agency_bypass'])
            && hash_equals($key, sanitize_text_field(wp_unslash($_GET['agency_bypass'])))
        ) {
            $matchedArg = 'agency_bypass';
        }

        if ($matchedArg === '') {
            return false;
        }

        $path = defined('COOKIEPATH') && COOKIEPATH !== '' ? COOKIEPATH : '/';
        $domain = defined('COOKIE_DOMAIN') && COOKIE_DOMAIN ? (string) COOKIE_DOMAIN : '';

        setcookie(self::COOKIE_NAME, $this->cookieValue($key), [
            'expires' => time() + 12 * HOUR_IN_SECONDS,
            'path' => $path,
            'domain' => $domain,
            'secure' => is_ssl(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);

        agency_log('maintenance', 'Maintenance bypass query key accepted.', [
            'ip' => function_exists('agency_client_ip') ? agency_client_ip() : 'unknown',
        ]);

        wp_safe_redirect(remove_query_arg($matchedArg), 302);
        exit;
    }

    private function hasBypassCookie(): bool
    {
        $key = trim((string) agency_config('maintenance', 'bypass_key', ''));
        if ($key === '' || !isset($_COOKIE[self::COOKIE_NAME]) || !is_string($_COOKIE[self::COOKIE_NAME])) {
            return false;
        }

        $cookie = sanitize_text_field(wp_unslash($_COOKIE[self::COOKIE_NAME]));

        return hash_equals($this->cookieValue($key), $cookie);
    }

    private function cookieValue(string $key): string
    {
        return wp_hash($key);
    }

    private function isAllowedIp(): bool
    {
        $allowed = agency_config('maintenance', 'allowed_ips', []);
        if (!is_array($allowed) || $allowed === []) {
            return false;
        }

        $client = function_exists('agency_client_ip') ? agency_client_ip() : '';
        if ($client === '') {
            return false;
        }

        foreach ($allowed as $ip) {
            if (!is_string($ip)) {
                continue;
            }
            $ip = trim($ip);
            if (filter_var($ip, FILTER_VALIDATE_IP) && $ip === $client) {
                return true;
            }
        }

        return false;
    }

    private function render(): void
    {
        $status = (int) agency_config('maintenance', 'status_code', 503);
        if ($status !== 503 && $status !== 307) {
            $status = 503;
        }

        $title = (string) agency_config('maintenance', 'title', 'Temporarily offline');
        $message = (string) agency_config('maintenance', 'message', '');
        $siteName = (string) get_bloginfo('name');
        $charset = (string) get_bloginfo('charset');
        $language = function_exists('get_language_attributes') ? (string) get_language_attributes() : '';
        if ($language === '') {
            $language = 'lang="en-US"';
        }
        $retry = $this->retryAfter();

        status_header($status);
        nocache_headers();
        header('Retry-After: ' . $retry);
        header('Content-Type: text/html; charset=' . ($charset !== '' ? $charset : 'UTF-8'));

        echo '<!doctype html><html ' . $language . '><head><meta charset="' . esc_attr($charset !== '' ? $charset : 'UTF-8') . '">';
        echo '<meta name="viewport" content="width=device-width, initial-scale=1">';
        echo '<meta name="robots" content="noindex, nofollow">';
        echo '<title>' . esc_html($title) . ' &middot; ' . esc_html($siteName) . '</title>';
        echo '<style>html,body{height:100%}body{margin:0;display:flex;align-items:center;justify-content:center;background:#f5f5f5;color:#1f2933;font:16px/1.6 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}.agency-maintenance{max-width:40rem;margin:2rem;padding:2.5rem;background:#fff;border:1px solid #d9e2ec;border-radius:12px;box-shadow:0 10px 30px rgba(15,23,42,.08)}h1{margin:0 0 1rem;font-size:clamp(1.75rem,4vw,2.5rem);line-height:1.15}p{margin:0 0 1rem}small{color:#52606d}</style>';
        echo '</head><body><main class="agency-maintenance" role="main">';
        echo '<h1>' . esc_html($title) . '</h1>';
        echo wp_kses_post(wpautop($message));
        echo '<p><small>' . esc_html($siteName) . '</small></p>';
        echo '</main></body></html>';
        exit;
    }

    private function retryAfter(): int
    {
        $endTime = trim((string) agency_config('maintenance', 'end_time', ''));
        if ($endTime !== '') {
            $timestamp = strtotime($endTime);
            if ($timestamp !== false && $timestamp > time()) {
                return max(60, min(DAY_IN_SECONDS, $timestamp - time()));
            }
        }

        return HOUR_IN_SECONDS;
    }
}

(new Plugin())->boot();
