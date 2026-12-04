<?php
/**
 * Front-End Performance block.
 *
 * Removes low-value front-end assets, throttles Heartbeat, adds resource hints
 * and sets conservative cache headers. Admin and editor screens are preserved.
 */

declare(strict_types=1);

namespace Agency\Modules\Performance;

if (!defined('ABSPATH')) {
    exit;
}

require_once __DIR__ . '/src/cache-policy.php';

final class Plugin
{
    /** True once this request was sent a public Cache-Control header. */
    private bool $publicCacheSent = false;

    public function boot(): void
    {
        if (!(bool) agency_config('performance', 'enabled', true)) {
            return;
        }

        if ((bool) agency_config('performance', 'disable_emojis', true)) {
            $this->disableEmojis();
        }

        if ((bool) agency_config('performance', 'disable_embeds', true)) {
            $this->disableEmbeds();
        }

        if ((bool) agency_config('performance', 'remove_query_strings', false)) {
            add_filter('script_loader_src', [$this, 'stripAssetVersion'], 20);
            add_filter('style_loader_src', [$this, 'stripAssetVersion'], 20);
        }

        if ((bool) agency_config('performance', 'disable_dashicons_frontend', true)) {
            add_action('wp_enqueue_scripts', [$this, 'dequeueDashicons'], 100);
        }

        if ((bool) agency_config('performance', 'disable_jquery_migrate', true)) {
            add_action('wp_default_scripts', [$this, 'removeJqueryMigrate']);
        }

        if ((bool) agency_config('performance', 'disable_heartbeat', false)) {
            add_action('wp_enqueue_scripts', [$this, 'dequeueHeartbeat'], 100);
        }

        add_filter('heartbeat_settings', [$this, 'heartbeatSettings']);
        add_filter('wp_resource_hints', [$this, 'addResourceHints'], 10, 2);

        if ((bool) agency_config('performance', 'cache_headers', true)) {
            add_action('send_headers', [$this, 'sendCacheHeaders'], 20);
            add_action('template_redirect', [$this, 'recheckCacheHeaders'], PHP_INT_MAX);
        }

        if ((bool) agency_config('performance', 'disable_woocommerce_blocks_css', false)) {
            add_action('wp_enqueue_scripts', [$this, 'dequeueWooBlockStyles'], 100);
        }
    }

    private function disableEmojis(): void
    {
        remove_action('wp_head', 'print_emoji_detection_script', 7);
        remove_action('wp_print_styles', 'print_emoji_styles');
        remove_action('admin_print_scripts', 'print_emoji_detection_script');
        remove_action('admin_print_styles', 'print_emoji_styles');
        remove_filter('the_content_feed', 'wp_staticize_emoji');
        remove_filter('comment_text_rss', 'wp_staticize_emoji');
        remove_filter('wp_mail', 'wp_staticize_emoji_for_email');
        add_filter('wp_resource_hints', [$this, 'removeEmojiHint'], 10, 2);
    }

    private function disableEmbeds(): void
    {
        remove_action('wp_head', 'wp_oembed_add_discovery_links');
        remove_action('wp_head', 'wp_oembed_add_host_js');
        remove_filter('oembed_dataparse', 'wp_filter_oembed_result', 10);
        add_filter('embed_oembed_discover', '__return_false');
        add_filter('rest_endpoints', [$this, 'removeGuestOembedEndpoint']);
    }

    /**
     * @param array<string, mixed> $endpoints
     * @return array<string, mixed>
     */
    public function removeGuestOembedEndpoint(array $endpoints): array
    {
        if (!is_user_logged_in()) {
            unset($endpoints['/oembed/1.0/embed']);
        }

        return $endpoints;
    }

    /**
     * @param array<int, string> $urls
     * @return array<int, string>
     */
    public function removeEmojiHint(array $urls, string $relation = ''): array
    {
        foreach ($urls as $index => $url) {
            if (is_string($url) && str_contains($url, 's.w.org/images/core/emoji/')) {
                unset($urls[$index]);
            }
        }

        return array_values($urls);
    }

    /**
     * @param mixed $src
     * @return mixed
     */
    public function stripAssetVersion(mixed $src)
    {
        if (!is_string($src) || $src === '') {
            return $src;
        }
        if (is_admin() || (function_exists('wp_doing_ajax') && wp_doing_ajax())) {
            return $src;
        }

        return (string) remove_query_arg('ver', $src);
    }

    public function dequeueDashicons(): void
    {
        if (is_user_logged_in()) {
            return;
        }

        if (wp_style_is('dashicons', 'enqueued')) {
            wp_dequeue_style('dashicons');
        }
    }

    public function removeJqueryMigrate(\WP_Scripts $scripts): void
    {
        if (is_admin() || (function_exists('wp_doing_ajax') && wp_doing_ajax())) {
            return;
        }

        $scripts->remove('jquery-migrate');

        if (isset($scripts->registered['jquery'])) {
            $scripts->registered['jquery']->deps = array_values(
                array_diff((array) $scripts->registered['jquery']->deps, ['jquery-migrate'])
            );
        }
    }

    public function dequeueHeartbeat(): void
    {
        if (is_admin()) {
            return;
        }

        if (wp_script_is('heartbeat', 'enqueued') || wp_script_is('heartbeat', 'registered')) {
            wp_dequeue_script('heartbeat');
            wp_deregister_script('heartbeat');
        }
    }

    /**
     * @param array<string, mixed> $settings
     * @return array<string, mixed>
     */
    public function heartbeatSettings(array $settings): array
    {
        $interval = (int) agency_config('performance', 'heartbeat_interval', 60);
        $settings['interval'] = max(15, $interval);

        return $settings;
    }

    /**
     * @param array<int, string> $urls
     * @return array<int, string>
     */
    public function addResourceHints(array $urls, string $relation = ''): array
    {
        if ($relation !== 'preconnect' && $relation !== 'dns-prefetch') {
            return $urls;
        }

        $configured = agency_config('performance', 'add_preconnect', []);
        if (!is_array($configured)) {
            return $urls;
        }

        foreach ($configured as $entry) {
            $href = is_array($entry) && isset($entry['href']) ? $entry['href'] : $entry;
            if (!is_string($href)) {
                continue;
            }

            $href = esc_url_raw(trim($href), ['http', 'https']);
            if ($href !== '' && !in_array($href, $urls, true)) {
                $urls[] = $href;
            }
        }

        return array_values($urls);
    }

    public function sendCacheHeaders(): void
    {
        if (headers_sent()) {
            return;
        }
        if (!(bool) agency_config('performance', 'cache_headers', true)) {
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
        if (defined('DONOTCACHEPAGE') && DONOTCACHEPAGE) {
            return;
        }

        $context = $this->cacheContext();
        $this->applyCacheDecision(CachePolicy::decide($context), $context);
    }

    /**
     * Runs after every template_redirect handler. If something set a cookie
     * after the cache headers went out (for example recently-viewed tracking),
     * a shared cache must not keep that response.
     */
    public function recheckCacheHeaders(): void
    {
        if (headers_sent() || !$this->publicCacheSent) {
            return;
        }
        if (CachePolicy::setsCookie(headers_list())) {
            $this->applyCacheDecision(CachePolicy::NO_STORE);
        }
    }

    /** @param array<string, mixed> $context */
    private function applyCacheDecision(?string $value, array $context = []): void
    {
        if ($value === null) {
            return;
        }

        /** Filters the Cache-Control value chosen for an anonymous front-end request. */
        $value = (string) apply_filters('agency_performance_cache_control', $value, $context);
        if (!CachePolicy::isPublic($value)) {
            $this->publicCacheSent = false;
            $this->sendNoStore();
            return;
        }

        header('Cache-Control: ' . $value);
        $vary = CachePolicy::varyHeader(headers_list());
        if ($vary !== null) {
            header('Vary: ' . $vary);
        }
        $this->publicCacheSent = true;
    }

    /** @return array<string, mixed> */
    private function cacheContext(): array
    {
        $method = isset($_SERVER['REQUEST_METHOD'])
            ? strtoupper(sanitize_text_field(wp_unslash((string) $_SERVER['REQUEST_METHOD'])))
            : 'GET';
        $search = is_search();
        // The storefront search form asks for post_type=product; other modules may widen the query var.
        $postType = $search && isset($_GET['post_type']) && is_string($_GET['post_type'])
            ? sanitize_key(wp_unslash($_GET['post_type']))
            : ($search ? get_query_var('post_type') : '');

        return [
            'method' => $method,
            'cookies' => is_array($_COOKIE) ? $_COOKIE : [],
            'query' => is_array($_GET) ? $_GET : [],
            'authorization' => $this->hasAuthorizationHeader(),
            'response_headers' => headers_list(),
            'logged_in' => is_user_logged_in(),
            'private_page' => $this->isCommercePrivatePage(),
            'password_required' => function_exists('post_password_required') && is_singular() && post_password_required(),
            'uncacheable' => is_preview()
                || is_404()
                || is_feed()
                || is_trackback()
                || (function_exists('is_customize_preview') && is_customize_preview()),
            'search' => $search,
            'product_search' => $search && ($postType === 'product' || $postType === ['product']),
            'html_document' => is_front_page() || is_home() || is_singular() || is_archive() || $search,
        ];
    }

    /** Apache hides Authorization from $_SERVER unless rewritten, so also ask the SAPI. */
    private function hasAuthorizationHeader(): bool
    {
        if (!empty($_SERVER['HTTP_AUTHORIZATION']) || !empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION']) || !empty($_SERVER['PHP_AUTH_USER'])) {
            return true;
        }
        if (function_exists('getallheaders')) {
            foreach ((array) getallheaders() as $name => $value) {
                if (strcasecmp((string) $name, 'Authorization') === 0 && (string) $value !== '') {
                    return true;
                }
            }
        }

        return false;
    }

    private function isCommercePrivatePage(): bool
    {
        if (function_exists('is_cart') && is_cart()) {
            return true;
        }
        if (function_exists('is_checkout') && is_checkout()) {
            return true;
        }
        if (function_exists('is_account_page') && is_account_page()) {
            return true;
        }

        return function_exists('is_wc_endpoint_url') && is_wc_endpoint_url();
    }

    private function sendNoStore(): void
    {
        header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
        header('Pragma: no-cache');
        header('Expires: Wed, 11 Jan 1984 05:00:00 GMT');
    }

    public function dequeueWooBlockStyles(): void
    {
        if (is_admin() || $this->isCommercePrivatePage()) {
            return;
        }

        $styles = wp_styles();
        if (!$styles instanceof \WP_Styles) {
            return;
        }

        foreach ((array) $styles->queue as $handle) {
            if (is_string($handle) && str_starts_with($handle, 'wc-block')) {
                wp_dequeue_style($handle);
            }
        }
    }
}

(new Plugin())->boot();
