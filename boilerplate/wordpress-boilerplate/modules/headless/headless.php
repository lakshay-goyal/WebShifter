<?php
/**
 * Headless delivery block.
 *
 * Owns exact-origin CORS, read-only menu/block delivery routes, preview links,
 * cache tags, signed revalidation and optional front-end disabling.
 */

declare(strict_types=1);

namespace Agency\Headless;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private static ?self $instance = null;

    /**
     * Posts already revalidated during this request.
     *
     * @var array<int, bool>
     */
    private array $revalidated = [];

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    /**
     * Public storefront origin for product links (feeds), or '' when headless
     * is off or storefront_base_url is unset or invalid.
     */
    public static function storefrontBaseUrl(): string
    {
        if (!(bool) agency_config('headless', 'enabled', false)) {
            return '';
        }

        return self::normalizeStorefrontBaseUrl(agency_setting('headless', 'storefront_base_url', ''));
    }

    /**
     * Accept only an https:// origin with no credentials, path, query or
     * fragment. Returns scheme://host[:port], or '' for anything else.
     */
    public static function normalizeStorefrontBaseUrl(mixed $value): string
    {
        $text = is_string($value) ? trim($value) : '';

        if ($text === '' || preg_match('/[\s\x00-\x1f\x7f]/', $text) === 1) {
            return '';
        }

        $parts = parse_url($text);

        if (
            !is_array($parts)
            || strtolower((string) ($parts['scheme'] ?? '')) !== 'https'
            || empty($parts['host'])
            || isset($parts['user']) || isset($parts['pass'])
            || isset($parts['query']) || isset($parts['fragment'])
            || str_contains($text, '?') || str_contains($text, '#')
            || !in_array($parts['path'] ?? '', ['', '/'], true)
        ) {
            return '';
        }

        $host = strtolower((string) $parts['host']);
        $port = isset($parts['port']) && (int) $parts['port'] !== 443 ? ':' . (int) $parts['port'] : '';

        return 'https://' . $host . $port;
    }

    public function boot(): void
    {
        if (!(bool) agency_config('headless', 'enabled', false)) {
            return;
        }

        add_action('init', [$this, 'init']);
    }

    public function init(): void
    {
        add_filter('rest_pre_serve_request', [$this, 'sendCorsHeaders'], 20, 4);
        add_action('rest_api_init', [$this, 'registerRoutes']);
        add_action('send_headers', [$this, 'sendCacheTagHeader']);
        add_filter('preview_post_link', [$this, 'filterPreviewLink'], 10, 2);

        if ((bool) agency_config('headless', 'revalidate_on_save', true)) {
            add_action('save_post', [$this, 'onSavePost'], 10, 3);
            add_action('transition_post_status', [$this, 'onTransitionPostStatus'], 10, 3);
        }

        if ((bool) agency_config('headless', 'disable_frontend', false)) {
            add_action('template_redirect', [$this, 'guardFrontend']);
        }
    }

    public function registerRoutes(): void
    {
        if ((bool) agency_config('headless', 'expose_menus', true)) {
            register_rest_route('agency/v1', '/menus', [
                'methods' => \WP_REST_Server::READABLE,
                'callback' => [$this, 'menus'],
                'permission_callback' => '__return_true',
            ]);
        }

        if ((bool) agency_config('headless', 'expose_blocks', true)) {
            register_rest_route('agency/v1', '/blocks', [
                'methods' => \WP_REST_Server::READABLE,
                'callback' => [$this, 'blocks'],
                'permission_callback' => [$this, 'canReadBlocks'],
                'args' => [
                    'post_id' => [
                        'type' => 'integer',
                        'required' => true,
                        'sanitize_callback' => 'absint',
                        'validate_callback' => static fn ($value): bool => is_numeric($value) && (int) $value > 0,
                    ],
                ],
            ]);
        }
    }

    /**
     * Replace core's permissive CORS headers with an exact-origin allowlist.
     */
    public function sendCorsHeaders(mixed $served, mixed $result, mixed $request, mixed $server): mixed
    {
        if (!$request instanceof \WP_REST_Request || headers_sent()) {
            return $served;
        }

        $origin = $this->requestOrigin();
        $preflight = strtoupper($request->get_method()) === 'OPTIONS';

        $this->removeCorsHeaders();

        if ($origin === '' || !$this->isAllowedOrigin($origin)) {
            if ($preflight && $origin !== '') {
                status_header(403);
                header('Content-Length: 0');

                return true;
            }

            return $served;
        }

        header('Access-Control-Allow-Origin: ' . $origin);
        header('Vary: Origin', false);
        header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
        header('Access-Control-Allow-Headers: ' . $this->corsAllowedHeaders());
        header('Access-Control-Expose-Headers: X-Agency-Cache-Tags, X-WP-Total, X-WP-TotalPages');
        header('Access-Control-Max-Age: 600');

        if ((bool) agency_config('headless', 'allow_credentials', false)) {
            header('Access-Control-Allow-Credentials: true');
        }

        if ($preflight) {
            status_header(204);
            header('Content-Length: 0');

            return true;
        }

        return $served;
    }

    public function menus(): \WP_REST_Response
    {
        return agency_json($this->menuPayload());
    }

    public function blocks(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $postId = is_scalar($request->get_param('post_id')) ? absint($request->get_param('post_id')) : 0;
        $post = get_post($postId);

        if (!$post instanceof \WP_Post) {
            return new \WP_Error('agency_headless_not_found', 'Post not found.', ['status' => 404]);
        }

        $allowed = $this->allowedBlockNames($post);
        $blocks = [];

        foreach ($this->flattenBlocks(parse_blocks((string) $post->post_content)) as $block) {
            if (in_array($block['name'], $allowed, true)) {
                $blocks[] = $block;
            }
        }

        return agency_json([
            'post_id' => (int) $post->ID,
            'post_type' => (string) $post->post_type,
            'slug' => (string) $post->post_name,
            'allowed_blocks' => $allowed,
            'blocks' => $blocks,
        ]);
    }

    public function canReadBlocks(\WP_REST_Request $request): bool|\WP_Error
    {
        $postId = is_scalar($request->get_param('post_id')) ? absint($request->get_param('post_id')) : 0;

        if ($postId <= 0) {
            return new \WP_Error('agency_headless_post_id', 'A valid post_id is required.', ['status' => 400]);
        }

        $post = get_post($postId);

        if (!$post instanceof \WP_Post) {
            return new \WP_Error('agency_headless_not_found', 'Post not found.', ['status' => 404]);
        }

        $public = function_exists('is_post_publicly_viewable')
            ? is_post_publicly_viewable($post)
            : ($post->post_status === 'publish' && is_post_type_viewable($post->post_type));

        if (!$public && !current_user_can('edit_post', (int) $post->ID)) {
            return new \WP_Error('agency_headless_forbidden', 'That post is not public.', ['status' => 403]);
        }

        if (post_password_required($post) && !current_user_can('edit_post', (int) $post->ID)) {
            return new \WP_Error('agency_headless_password_required', 'This post requires its password.', ['status' => 403]);
        }

        return true;
    }

    public function filterPreviewLink(string $link, mixed $post): string
    {
        if (!$post instanceof \WP_Post) {
            return $link;
        }

        if (!(bool) agency_config('headless', 'enable_preview', true)) {
            return $link;
        }

        $preview = trim((string) agency_config('headless', 'preview_url', ''));

        if ($preview === '') {
            return $link;
        }

        $url = add_query_arg([
            'id' => (int) $post->ID,
            'slug' => (string) $post->post_name,
            'type' => (string) $post->post_type,
            'preview' => 'true',
        ], $preview);

        return (string) apply_filters('agency_headless_preview_link', $url, $post, $link);
    }

    public function onSavePost(int $postId, mixed $post = null, mixed $update = null): void
    {
        $this->maybeRevalidate($postId);
    }

    public function onTransitionPostStatus(string $newStatus, string $oldStatus, mixed $post = null): void
    {
        if (!$post instanceof \WP_Post) {
            return;
        }

        if ($newStatus !== 'publish' || $oldStatus === 'publish') {
            return;
        }

        $this->maybeRevalidate((int) $post->ID);
    }

    public function sendCacheTagHeader(): void
    {
        if (!(bool) agency_config('headless', 'cache_tags', true)) {
            return;
        }

        if (headers_sent() || is_admin() || !function_exists('is_singular') || !is_singular()) {
            return;
        }

        $postId = get_queried_object_id();
        $post = $postId > 0 ? get_post($postId) : null;

        if (!$post instanceof \WP_Post) {
            return;
        }

        $tags = $this->cacheTagsForPost($post);

        if ($tags !== []) {
            header('X-Agency-Cache-Tags: ' . implode(', ', $tags));
        }
    }

    public function guardFrontend(): void
    {
        if (is_admin() || wp_doing_ajax() || wp_doing_cron()) {
            return;
        }

        if (defined('REST_REQUEST') && REST_REQUEST) {
            return;
        }

        if (defined('WP_CLI') && WP_CLI) {
            return;
        }

        if (is_user_logged_in() && current_user_can('edit_posts')) {
            return;
        }

        $preview = trim((string) agency_config('headless', 'preview_url', ''));

        if ($preview !== '') {
            $target = (string) apply_filters(
                'agency_headless_frontend_redirect',
                add_query_arg(['headless' => '1'], $preview),
                $preview
            );

            if ($target !== '') {
                wp_redirect(esc_url_raw($target), 302);
                exit;
            }
        }

        global $wp_query;

        if ($wp_query instanceof \WP_Query) {
            $wp_query->set_404();
        }

        status_header(404);
        nocache_headers();
    }

    /**
     * @return array<string, mixed>
     */
    private function menuPayload(): array
    {
        $blockMenus = $this->blockMenus();

        if ($blockMenus !== []) {
            return [
                'source' => 'wp_navigation',
                'menus' => $blockMenus,
            ];
        }

        return [
            'source' => 'classic',
            'menus' => $this->classicMenus(),
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function blockMenus(): array
    {
        if (!function_exists('wp_is_block_theme') || !wp_is_block_theme()) {
            return [];
        }

        if (!post_type_exists('wp_navigation')) {
            return [];
        }

        $posts = get_posts([
            'post_type' => 'wp_navigation',
            'post_status' => 'publish',
            'numberposts' => 100,
            'orderby' => 'title',
            'order' => 'ASC',
        ]);

        $menus = [];

        foreach ($posts as $post) {
            if (!$post instanceof \WP_Post) {
                continue;
            }

            $menus[] = [
                'id' => (int) $post->ID,
                'title' => wp_strip_all_tags(get_the_title($post)),
                'slug' => (string) $post->post_name,
                'modified' => (string) get_post_modified_time('c', true, $post),
                'content' => (string) $post->post_content,
                'html' => function_exists('do_blocks') ? do_blocks((string) $post->post_content) : '',
            ];
        }

        return $menus;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function classicMenus(): array
    {
        $locations = function_exists('wp_get_nav_menu_locations') ? (array) wp_get_nav_menu_locations() : [];
        $menus = [];

        foreach ($locations as $location => $termId) {
            $termId = (int) $termId;

            if ($termId <= 0) {
                continue;
            }

            $menu = wp_get_nav_menu_object($termId);

            if (!$menu instanceof \WP_Term) {
                continue;
            }

            $items = wp_get_nav_menu_items($termId);
            $mapped = [];

            foreach (is_array($items) ? $items : [] as $item) {
                if (!$item instanceof \WP_Post) {
                    continue;
                }

                $mapped[] = [
                    'id' => (int) $item->ID,
                    'title' => wp_strip_all_tags((string) $item->title),
                    'url' => (string) $item->url,
                    'parent' => (int) $item->menu_item_parent,
                    'order' => (int) $item->menu_order,
                    'target' => (string) $item->target,
                    'description' => wp_strip_all_tags((string) $item->description),
                    'classes' => array_values(array_filter((array) $item->classes, 'is_string')),
                    'type' => (string) $item->type,
                    'object_id' => (int) $item->object_id,
                ];
            }

            $menus[] = [
                'location' => (string) $location,
                'id' => $termId,
                'name' => wp_strip_all_tags((string) $menu->name),
                'slug' => (string) $menu->slug,
                'items' => $mapped,
            ];
        }

        return $menus;
    }

    /**
     * @return array<int, string>
     */
    private function allowedBlockNames(\WP_Post $post): array
    {
        $allowed = null;

        if (function_exists('get_allowed_block_types') && class_exists('\WP_Block_Editor_Context')) {
            $context = new \WP_Block_Editor_Context(['post' => $post]);
            $candidate = get_allowed_block_types($context);

            if (is_array($candidate)) {
                $allowed = $candidate;
            }
        }

        if (!is_array($allowed)) {
            $registry = \WP_Block_Type_Registry::get_instance();
            $allowed = array_keys($registry->get_all_registered());
        }

        $allowed = (array) apply_filters('agency_headless_allowed_blocks', $allowed, $post);
        $names = [];

        foreach ($allowed as $name) {
            if (is_string($name) && $name !== '') {
                $names[] = $name;
            }
        }

        return array_values(array_unique($names));
    }

    /**
     * @param array<int, mixed> $blocks
     * @return array<int, array{name: string, attributes: mixed}>
     */
    private function flattenBlocks(array $blocks): array
    {
        $flat = [];

        foreach ($blocks as $block) {
            if (!is_array($block)) {
                continue;
            }

            $name = isset($block['blockName']) ? (string) $block['blockName'] : '';

            if ($name !== '') {
                $attributes = isset($block['attrs']) && is_array($block['attrs']) ? $block['attrs'] : [];

                $flat[] = [
                    'name' => $name,
                    'attributes' => $attributes === [] ? new \stdClass() : $attributes,
                ];
            }

            if (isset($block['innerBlocks']) && is_array($block['innerBlocks']) && $block['innerBlocks'] !== []) {
                $flat = array_merge($flat, $this->flattenBlocks($block['innerBlocks']));
            }
        }

        return $flat;
    }

    private function maybeRevalidate(int $postId): void
    {
        if (!(bool) agency_config('headless', 'revalidate_on_save', true)) {
            return;
        }

        $url = trim((string) agency_config('headless', 'revalidate_url', ''));

        if ($url === '') {
            return;
        }

        $secret = trim((string) agency_setting('headless', 'revalidate_secret', ''));

        if ($secret === '') {
            agency_log('headless', 'Revalidation skipped because revalidate_secret is empty');
            return;
        }

        if ($postId <= 0 || isset($this->revalidated[$postId])) {
            return;
        }

        if (wp_is_post_revision($postId) || wp_is_post_autosave($postId)) {
            return;
        }

        if (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) {
            return;
        }

        $post = get_post($postId);

        if (!$post instanceof \WP_Post || $post->post_status !== 'publish') {
            return;
        }

        if (!is_post_type_viewable($post->post_type)) {
            return;
        }

        $this->revalidated[$postId] = true;

        $tags = $this->cacheTagsForPost($post);
        $paths = $this->pathsForPost($post);
        $encoded = wp_json_encode([
            'tags' => $tags,
            'paths' => $paths,
            'id' => (int) $post->ID,
            'slug' => (string) $post->post_name,
            'type' => (string) $post->post_type,
        ]);

        if (!is_string($encoded) || $encoded === '') {
            agency_log('headless', 'Revalidation payload could not be encoded', [
                'id' => (int) $post->ID,
            ]);

            return;
        }

        $body = $encoded;
        $timestamp = (string) time();
        $signature = hash_hmac('sha256', $timestamp . '.' . $body, $secret);

        $response = wp_remote_post($url, [
            'timeout' => 2,
            'blocking' => false,
            'headers' => [
                'Content-Type' => 'application/json',
                'X-Agency-Signature' => 'sha256=' . $signature,
                'X-Agency-Timestamp' => $timestamp,
                'User-Agent' => 'AgencyHeadless/1.0',
            ],
            'body' => $body,
            'data_format' => 'body',
        ]);

        if (is_wp_error($response)) {
            agency_log('headless', 'Revalidation request could not be queued', [
                'id' => (int) $post->ID,
                'error' => $response->get_error_message(),
            ]);

            return;
        }

        agency_log('headless', 'Revalidation queued', [
            'id' => (int) $post->ID,
            'tags' => count($tags),
        ]);
    }

    /**
     * @return array<int, string>
     */
    private function cacheTagsForPost(\WP_Post $post): array
    {
        if (!(bool) agency_config('headless', 'cache_tags', true)) {
            return [];
        }

        $tags = [
            'post-' . (int) $post->ID,
            'type-' . (string) $post->post_type,
            'slug-' . (string) $post->post_name,
            'site',
        ];

        $tags = (array) apply_filters('agency_headless_cache_tags', $tags, $post);

        return array_values(array_unique(array_filter(array_map(
            static fn ($tag): string => is_string($tag) ? $tag : '',
            $tags
        ))));
    }

    /**
     * @return array<int, string>
     */
    private function pathsForPost(\WP_Post $post): array
    {
        $paths = [];
        $permalink = get_permalink($post);

        if (is_string($permalink) && $permalink !== '') {
            $path = wp_parse_url($permalink, PHP_URL_PATH);

            if (is_string($path) && $path !== '') {
                $paths[] = $path;
            }
        }

        if ($paths === []) {
            $paths[] = '/';
        }

        $paths = (array) apply_filters('agency_headless_revalidate_paths', $paths, $post);

        return array_values(array_unique(array_filter(array_map(
            static fn ($path): string => is_string($path) ? $path : '',
            $paths
        ))));
    }

    private function removeCorsHeaders(): void
    {
        if (headers_sent()) {
            return;
        }

        foreach ([
            'Access-Control-Allow-Origin',
            'Access-Control-Allow-Methods',
            'Access-Control-Allow-Headers',
            'Access-Control-Allow-Credentials',
            'Access-Control-Expose-Headers',
            'Access-Control-Max-Age',
        ] as $header) {
            header_remove($header);
        }
    }

    private function requestOrigin(): string
    {
        $origin = function_exists('get_http_origin') ? get_http_origin() : false;

        if (!is_string($origin) || $origin === '') {
            $origin = isset($_SERVER['HTTP_ORIGIN'])
                ? wp_unslash((string) $_SERVER['HTTP_ORIGIN'])
                : '';
        }

        return $this->normalizeOrigin((string) $origin);
    }

    private function isAllowedOrigin(string $origin): bool
    {
        return in_array($origin, $this->allowedOrigins(), true);
    }

    /**
     * @return array<int, string>
     */
    private function allowedOrigins(): array
    {
        $configured = (array) agency_config('headless', 'allowed_origins', ['http://localhost:3000']);
        $origins = [];

        foreach ($configured as $origin) {
            if (!is_string($origin)) {
                continue;
            }

            $normalized = $this->normalizeOrigin($origin);

            if ($normalized !== '') {
                $origins[] = $normalized;
            }
        }

        $origins = (array) apply_filters('agency_headless_allowed_origins', array_values(array_unique($origins)));

        return array_values(array_unique(array_filter(array_map(
            fn ($origin): string => is_string($origin) ? $this->normalizeOrigin($origin) : '',
            $origins
        ))));
    }

    private function normalizeOrigin(string $origin): string
    {
        $origin = trim($origin);

        if ($origin === '' || $origin === 'null' || $origin === '*') {
            return '';
        }

        $parts = wp_parse_url($origin);

        if (!is_array($parts) || empty($parts['scheme']) || empty($parts['host'])) {
            return '';
        }

        $scheme = strtolower((string) $parts['scheme']);

        if (!in_array($scheme, ['http', 'https'], true)) {
            return '';
        }

        if (isset($parts['path']) && $parts['path'] !== '' && $parts['path'] !== '/') {
            return '';
        }

        $host = strtolower((string) $parts['host']);

        if (str_contains($host, ':') && !str_starts_with($host, '[')) {
            $host = '[' . $host . ']';
        }

        $port = isset($parts['port']) ? ':' . (int) $parts['port'] : '';

        return $scheme . '://' . $host . $port;
    }

    private function corsAllowedHeaders(): string
    {
        $headers = ['Authorization', 'Content-Type', 'X-WP-Nonce', 'X-Agency-Client'];
        $requested = isset($_SERVER['HTTP_ACCESS_CONTROL_REQUEST_HEADERS'])
            ? (string) wp_unslash($_SERVER['HTTP_ACCESS_CONTROL_REQUEST_HEADERS'])
            : '';

        if ($requested !== '') {
            foreach (explode(',', $requested) as $header) {
                $header = trim($header);

                if ($header !== '' && preg_match('/^[A-Za-z0-9-]+$/', $header) === 1 && count($headers) < 24) {
                    $headers[] = $header;
                }
            }
        }

        $headers = (array) apply_filters('agency_headless_cors_headers', $headers);

        $headers = array_values(array_unique(array_filter(array_map(
            static fn ($header): string => is_string($header) ? trim($header) : '',
            $headers
        ))));

        return implode(', ', $headers);
    }
}

Plugin::instance()->boot();
