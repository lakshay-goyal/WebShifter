<?php
/**
 * CDN & Cache Purging block.
 *
 * Queues purge work in cron so content saves never wait on an edge API. Tokens
 * are read through agency_setting() (AGENCY_CDN_API_TOKEN) and are never logged.
 */

declare(strict_types=1);

namespace Agency\Modules\Cdn;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private const PURGE_HOOK = 'agency_cdn_purge';

    private static ?self $instance = null;

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public function boot(): void
    {
        if (!(bool) agency_config('cdn', 'enabled', false)) {
            return;
        }

        add_action('save_post', [$this, 'onPostSave'], 20, 3);
        add_action('transition_comment_status', [$this, 'onCommentStatus'], 10, 3);
        add_action('upgrader_process_complete', [$this, 'onUpgrade'], 10, 2);
        add_action(self::PURGE_HOOK, [$this, 'processPurge'], 10, 3);

        add_filter('wp_headers', [$this, 'filterHeaders']);
        add_action('send_headers', [$this, 'maybeBypassCache']);
        add_action('admin_notices', [$this, 'maybeRenderCredentialsNotice']);
    }

    public function onPostSave($postId, $post, $update): void
    {
        if (!(bool) agency_config('cdn', 'purge_on_post_save', true)) {
            return;
        }

        if (wp_is_post_revision((int) $postId) || wp_is_post_autosave((int) $postId)) {
            return;
        }

        if (!($post instanceof \WP_Post) || $post->post_status !== 'publish') {
            return;
        }

        $type = get_post_type_object($post->post_type);
        if (!$type || empty($type->public)) {
            return;
        }

        $urls = array_filter([
            get_permalink($post),
            home_url('/'),
            get_post_type_archive_link($post->post_type),
        ]);

        /**
         * @param array<int, string> $urls
         * @param \WP_Post           $post
         */
        $urls = apply_filters('agency_cdn_purge_urls', array_values($urls), $post);
        $tags = apply_filters('agency_cdn_purge_tags', [
            'post-' . $post->ID,
            'post-type-' . $post->post_type,
        ], $post);

        $this->queuePurge(is_array($urls) ? $urls : [], is_array($tags) ? $tags : [], false);
    }

    public function onCommentStatus($newStatus, $oldStatus, $comment): void
    {
        if (!(bool) agency_config('cdn', 'purge_on_comment', false)) {
            return;
        }

        if ($newStatus !== 'approved' || !($comment instanceof \WP_Comment)) {
            return;
        }

        $postId = (int) $comment->comment_post_ID;
        if ($postId <= 0) {
            return;
        }

        $urls = array_filter([
            get_permalink($postId),
            home_url('/'),
        ]);

        $tags = ['post-' . $postId, 'comment-' . (int) $comment->comment_ID];

        $this->queuePurge(array_values($urls), $tags, false);
    }

    public function onUpgrade($upgrader, $hookExtra): void
    {
        if (!(bool) agency_config('cdn', 'purge_on_plugin_update', false)) {
            return;
        }

        if (!is_array($hookExtra)) {
            return;
        }

        $type = isset($hookExtra['type']) ? sanitize_key((string) $hookExtra['type']) : '';
        if (!in_array($type, ['plugin', 'theme', 'core'], true)) {
            return;
        }

        $action = isset($hookExtra['action']) ? sanitize_key((string) $hookExtra['action']) : '';
        if ($action !== '' && $action !== 'update') {
            return;
        }

        $this->queuePurge([], [], true);
    }

    /**
     * @param mixed $urls
     * @param mixed $tags
     * @param mixed $everything
     */
    public function processPurge($urls, $tags, $everything): void
    {
        if (!(bool) agency_config('cdn', 'enabled', false)) {
            return;
        }

        $provider = $this->provider();
        if ($provider === 'none') {
            return;
        }

        $urls = $this->cleanUrls($urls);
        $tags = $this->cleanTags($tags);
        $everything = (bool) $everything;

        if (!$everything && $urls === [] && $tags === []) {
            return;
        }

        if ($provider === 'cloudflare') {
            $this->purgeCloudflare($urls, $tags, $everything);
            return;
        }

        if ($provider === 'fastly') {
            $this->purgeFastly($urls, $tags, $everything);
            return;
        }

        if ($provider === 'custom') {
            $this->purgeCustom($urls, $tags, $everything);
        }
    }

    /**
     * @param array<int, string> $urls
     * @param array<int, string> $tags
     */
    private function purgeCloudflare(array $urls, array $tags, bool $everything): void
    {
        $zone = $this->zoneId();
        $token = $this->apiToken();

        if ($zone === '' || $token === '') {
            agency_log('cdn', 'Cloudflare purge skipped: zone_id or api_token is missing.');
            return;
        }

        if ($everything) {
            $body = ['purge_everything' => true];
        } elseif ($urls !== []) {
            $body = ['files' => $urls];
        } elseif ($tags !== []) {
            // Tag purge requires a Cloudflare plan that supports cache tags.
            $body = ['tags' => $tags];
        } else {
            return;
        }

        $response = wp_remote_post(
            'https://api.cloudflare.com/client/v4/zones/' . rawurlencode($zone) . '/purge_cache',
            [
                'timeout' => $this->timeout(),
                'blocking' => true,
                'headers' => [
                    'Authorization' => 'Bearer ' . $token,
                    'Content-Type' => 'application/json',
                ],
                'body' => wp_json_encode($body),
            ]
        );

        $this->logResponse('cloudflare', $response);
    }

    /**
     * @param array<int, string> $urls
     * @param array<int, string> $tags
     */
    private function purgeFastly(array $urls, array $tags, bool $everything): void
    {
        $token = $this->apiToken();
        if ($token === '') {
            agency_log('cdn', 'Fastly purge skipped: api_token is missing.');
            return;
        }

        $service = $this->zoneId();

        if ($everything) {
            if ($service === '') {
                agency_log('cdn', 'Fastly full purge skipped: zone_id must be the Fastly service ID.');
                return;
            }

            $response = wp_remote_request(
                'https://api.fastly.com/service/' . rawurlencode($service) . '/purge_all',
                [
                    'method' => 'POST',
                    'timeout' => $this->timeout(),
                    'blocking' => true,
                    'headers' => ['Fastly-Key' => $token],
                ]
            );
            $this->logResponse('fastly', $response);
            return;
        }

        if ($tags !== [] && $service !== '') {
            foreach ($tags as $tag) {
                $response = wp_remote_request(
                    'https://api.fastly.com/service/' . rawurlencode($service) . '/purge/' . rawurlencode($tag),
                    [
                        'method' => 'POST',
                        'timeout' => $this->timeout(),
                        'blocking' => true,
                        'headers' => ['Fastly-Key' => $token],
                    ]
                );
                $this->logResponse('fastly', $response);
            }
            return;
        }

        foreach ($urls as $url) {
            $response = wp_remote_request($url, [
                'method' => 'PURGE',
                'timeout' => $this->timeout(),
                'blocking' => true,
                'headers' => ['Fastly-Key' => $token],
            ]);
            $this->logResponse('fastly', $response);
        }
    }

    /**
     * @param array<int, string> $urls
     * @param array<int, string> $tags
     */
    private function purgeCustom(array $urls, array $tags, bool $everything): void
    {
        $endpoint = esc_url_raw((string) agency_config('cdn', 'custom_purge_url', ''));
        if ($endpoint === '') {
            agency_log('cdn', 'Custom purge skipped: custom_purge_url is missing.');
            return;
        }

        $token = $this->apiToken();
        $scheme = strtolower((string) wp_parse_url($endpoint, PHP_URL_SCHEME));
        if ($token !== '' && $scheme !== 'https') {
            agency_log('cdn', 'Custom purge skipped: a bearer token requires an HTTPS endpoint.');
            return;
        }

        $headers = [
            'Content-Type' => 'application/json',
            'User-Agent' => 'AgencyCDN/1.0',
        ];

        if ($token !== '') {
            $headers['Authorization'] = 'Bearer ' . $token;
        }

        $response = wp_remote_post($endpoint, [
            'timeout' => $this->timeout(),
            'blocking' => true,
            'headers' => $headers,
            'body' => wp_json_encode([
                'site' => home_url('/'),
                'urls' => $urls,
                'tags' => $tags,
                'purge_everything' => $everything,
            ]),
        ]);

        $this->logResponse('custom', $response);
    }

    /**
     * @param mixed $response
     */
    private function logResponse(string $provider, $response): void
    {
        if (is_wp_error($response)) {
            agency_log('cdn', sprintf('%s purge request failed.', $provider), [
                'error' => $response->get_error_code(),
            ]);
            return;
        }

        $code = (int) wp_remote_retrieve_response_code($response);
        if ($code < 200 || $code >= 300) {
            agency_log('cdn', sprintf('%s purge returned HTTP %d.', $provider, $code));
        }
    }

    /**
     * @param array<int, string> $urls
     * @param array<int, string> $tags
     */
    private function queuePurge(array $urls, array $tags, bool $everything): void
    {
        if ($this->provider() === 'none') {
            return;
        }

        $urls = $this->cleanUrls($urls);
        $tags = $this->cleanTags($tags);

        if (!$everything && $urls === [] && $tags === []) {
            return;
        }

        $args = [$urls, $tags, $everything];

        if (function_exists('as_schedule_single_action') && function_exists('as_next_scheduled_action')) {
            as_schedule_single_action(time() + 1, self::PURGE_HOOK, $args, 'agency-cdn');
            return;
        }

        wp_schedule_single_event(time() + 1, self::PURGE_HOOK, $args);
    }

    /**
     * @param mixed $urls
     * @return array<int, string>
     */
    private function cleanUrls($urls): array
    {
        if (!is_array($urls)) {
            return [];
        }

        $clean = [];
        foreach ($urls as $url) {
            $url = esc_url_raw((string) $url);
            $scheme = strtolower((string) wp_parse_url($url, PHP_URL_SCHEME));
            if ($url !== '' && in_array($scheme, ['http', 'https'], true)) {
                $clean[] = $url;
            }
        }

        return array_values(array_unique($clean));
    }

    /**
     * @param mixed $tags
     * @return array<int, string>
     */
    private function cleanTags($tags): array
    {
        if (!is_array($tags)) {
            return [];
        }

        $clean = [];
        foreach ($tags as $tag) {
            $tag = preg_replace('/[^A-Za-z0-9._:-]/', '', sanitize_text_field((string) $tag)) ?? '';
            if ($tag !== '') {
                $clean[] = $tag;
            }
        }

        return array_values(array_unique($clean));
    }

    /**
     * @param mixed $headers
     * @return mixed
     */
    public function filterHeaders($headers)
    {
        if (!is_array($headers)) {
            return $headers;
        }

        $extra = agency_config('cdn', 'headers', []);
        if (!is_array($extra)) {
            return $headers;
        }

        $protected = ['content-length', 'transfer-encoding', 'connection', 'set-cookie'];

        foreach ($extra as $name => $value) {
            $name = trim((string) $name);
            if (!preg_match('/^[A-Za-z0-9-]{1,64}$/', $name)) {
                continue;
            }

            if (in_array(strtolower($name), $protected, true)) {
                continue;
            }

            $value = trim(str_replace(["\r", "\n"], '', (string) $value));
            if ($value === '') {
                continue;
            }

            foreach (array_keys($headers) as $existing) {
                if (strcasecmp((string) $existing, $name) === 0) {
                    unset($headers[$existing]);
                }
            }

            $headers[$name] = $value;
        }

        return $headers;
    }

    public function maybeBypassCache(): void
    {
        if (is_admin()) {
            return;
        }

        $cookie = sanitize_key((string) agency_config('cdn', 'cache_bypass_cookie', 'agency_bypass'));
        if ($cookie === '' || !isset($_COOKIE[$cookie])) {
            return;
        }

        if (headers_sent()) {
            return;
        }

        header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
        header('Pragma: no-cache');
        header('X-Agency-Cache-Bypass: 1');
        header('Vary: Cookie', false);
    }

    public function maybeRenderCredentialsNotice(): void
    {
        if (!current_user_can('manage_options')) {
            return;
        }

        $provider = $this->provider();
        $missing = '';

        if ($provider === 'cloudflare' && ($this->zoneId() === '' || $this->apiToken() === '')) {
            $missing = __('Cloudflare zone ID and API token', 'agency-cdn');
        } elseif ($provider === 'fastly' && $this->apiToken() === '') {
            $missing = __('Fastly API key', 'agency-cdn');
        } elseif ($provider === 'custom' && (string) agency_config('cdn', 'custom_purge_url', '') === '') {
            $missing = __('custom purge URL', 'agency-cdn');
        }

        if ($missing === '') {
            return;
        }

        echo '<div class="notice notice-warning"><p>';
        printf(
            /* translators: %s: missing credential description. */
            esc_html__('The CDN block is enabled but %s is missing. Purging will be skipped until it is configured.', 'agency-cdn'),
            esc_html($missing)
        );
        echo '</p></div>';
    }

    private function provider(): string
    {
        $provider = sanitize_key((string) agency_config('cdn', 'provider', 'none'));

        return in_array($provider, ['none', 'cloudflare', 'fastly', 'custom'], true) ? $provider : 'none';
    }

    private function zoneId(): string
    {
        return trim(sanitize_text_field((string) agency_config('cdn', 'zone_id', '')));
    }

    private function apiToken(): string
    {
        return trim((string) agency_setting('cdn', 'api_token', ''));
    }

    private function timeout(): int
    {
        $timeout = (int) apply_filters('agency_cdn_http_timeout', 15);

        return max(5, min(60, $timeout));
    }
}

Plugin::instance()->boot();
