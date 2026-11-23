<?php
/**
 * AI Abilities block.
 *
 * Registers typed, permissioned abilities with the WordPress Abilities API and
 * mirrors the same read-only surface on agency/v1/ai/* for older WordPress.
 */

declare(strict_types=1);

namespace Agency\AiAbilities;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private static ?self $instance = null;

    private bool $abilitiesRegistered = false;

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public function boot(): void
    {
        if (!(bool) agency_config('ai-abilities', 'enabled', true)) {
            return;
        }

        add_action('wp_abilities_api_categories_init', [$this, 'registerCategories']);
        add_action('wp_abilities_api_init', [$this, 'registerAbilities']);
        add_action('init', [$this, 'init']);
    }

    public function init(): void
    {
        add_action('rest_api_init', [$this, 'registerRoutes']);
        add_action('admin_notices', [$this, 'maybeAdminNotice']);
    }

    /**
     * Categories must be registered on the dedicated categories action. The
     * Abilities registry rejects categories registered later.
     */
    public function registerCategories(): void
    {
        if (!function_exists('wp_register_ability_category')) {
            return;
        }

        $category = wp_register_ability_category('agency', [
            'label' => 'Agency',
            'description' => 'Read-only site, content and search abilities exposed by the Agency boilerplate.',
        ]);

        if (is_wp_error($category)) {
            agency_log('ai-abilities', 'Ability category was not registered', [
                'error' => $category->get_error_message(),
            ]);
        }
    }

    public function registerAbilities(): void
    {
        if ($this->abilitiesRegistered) {
            return;
        }

        if (!function_exists('wp_register_ability')) {
            return;
        }

        $this->abilitiesRegistered = true;

        if ((bool) agency_config('ai-abilities', 'expose_site_info', true)) {
            $this->registerAbility(
                'agency/site-info',
                'Site information',
                'Read the site name, description, URL, locale, theme and published content counts.',
                ['type' => 'object', 'additionalProperties' => false],
                [
                    'type' => 'object',
                    'properties' => [
                        'name' => ['type' => 'string'],
                        'description' => ['type' => 'string'],
                        'url' => ['type' => 'string', 'format' => 'uri'],
                        'locale' => ['type' => 'string'],
                        'timezone' => ['type' => 'string'],
                        'theme' => [
                            'type' => 'object',
                            'properties' => [
                                'name' => ['type' => 'string'],
                                'stylesheet' => ['type' => 'string'],
                            ],
                            'required' => ['name', 'stylesheet'],
                            'additionalProperties' => false,
                        ],
                        'woocommerce' => ['type' => 'boolean'],
                        'counts' => ['type' => 'object', 'additionalProperties' => ['type' => 'integer']],
                    ],
                    'required' => ['name', 'description', 'url', 'locale', 'timezone', 'theme', 'woocommerce', 'counts'],
                    'additionalProperties' => false,
                ],
                [$this, 'abilitySiteInfo'],
                true
            );
        }

        if ((bool) agency_config('ai-abilities', 'expose_content_summary', true)) {
            $this->registerAbility(
                'agency/content-summary',
                'Content summary',
                'Read the title, excerpt, word count and publication status of one post.',
                [
                    'type' => 'object',
                    'properties' => [
                        'post_id' => ['type' => 'integer', 'minimum' => 1],
                    ],
                    'required' => ['post_id'],
                    'additionalProperties' => false,
                ],
                [
                    'type' => 'object',
                    'properties' => [
                        'id' => ['type' => 'integer'],
                        'type' => ['type' => 'string'],
                        'title' => ['type' => 'string'],
                        'excerpt' => ['type' => 'string'],
                        'word_count' => ['type' => 'integer'],
                        'status' => ['type' => 'string'],
                        'modified' => ['type' => 'string'],
                    ],
                    'required' => ['id', 'type', 'title', 'excerpt', 'word_count', 'status', 'modified'],
                    'additionalProperties' => false,
                ],
                [$this, 'abilityContentSummary'],
                true
            );
        }

        if ((bool) agency_config('ai-abilities', 'expose_search', true)) {
            $this->registerAbility(
                'agency/search-content',
                'Search content',
                'Search published content and return ids, titles, URLs and excerpts.',
                [
                    'type' => 'object',
                    'properties' => [
                        'query' => ['type' => 'string', 'minLength' => 1],
                        'post_type' => ['type' => 'string'],
                        'limit' => ['type' => 'integer', 'minimum' => 1, 'maximum' => 50],
                    ],
                    'required' => ['query'],
                    'additionalProperties' => false,
                ],
                [
                    'type' => 'object',
                    'properties' => [
                        'query' => ['type' => 'string'],
                        'count' => ['type' => 'integer'],
                        'items' => [
                            'type' => 'array',
                            'items' => [
                                'type' => 'object',
                                'properties' => [
                                    'id' => ['type' => 'integer'],
                                    'title' => ['type' => 'string'],
                                    'url' => ['type' => 'string'],
                                    'excerpt' => ['type' => 'string'],
                                ],
                                'required' => ['id', 'title', 'url', 'excerpt'],
                                'additionalProperties' => false,
                            ],
                        ],
                    ],
                    'required' => ['query', 'count', 'items'],
                    'additionalProperties' => false,
                ],
                [$this, 'abilitySearchContent'],
                true
            );
        }

        if ((bool) agency_config('ai-abilities', 'expose_post_reader', true)) {
            $this->registerAbility(
                'agency/read-post',
                'Read post',
                'Read one post with sanitized content and values from an explicit post-meta allowlist.',
                [
                    'type' => 'object',
                    'properties' => [
                        'post_id' => ['type' => 'integer', 'minimum' => 1],
                    ],
                    'required' => ['post_id'],
                    'additionalProperties' => false,
                ],
                [
                    'type' => 'object',
                    'properties' => [
                        'id' => ['type' => 'integer'],
                        'type' => ['type' => 'string'],
                        'title' => ['type' => 'string'],
                        'content' => ['type' => 'string'],
                        'excerpt' => ['type' => 'string'],
                        'status' => ['type' => 'string'],
                        'url' => ['type' => 'string'],
                        'meta' => ['type' => 'object', 'additionalProperties' => ['type' => 'string']],
                    ],
                    'required' => ['id', 'type', 'title', 'content', 'excerpt', 'status', 'url', 'meta'],
                    'additionalProperties' => false,
                ],
                [$this, 'abilityReadPost'],
                true
            );
        }

        if ((bool) agency_config('ai-abilities', 'allow_write', false)) {
            $this->registerAbility(
                'agency/create-draft',
                'Create draft',
                'Create a draft post. Publishing is never permitted through this ability.',
                [
                    'type' => 'object',
                    'properties' => [
                        'title' => ['type' => 'string', 'minLength' => 1],
                        'content' => ['type' => 'string'],
                        'excerpt' => ['type' => 'string'],
                        'post_type' => ['type' => 'string'],
                    ],
                    'required' => ['title'],
                    'additionalProperties' => false,
                ],
                [
                    'type' => 'object',
                    'properties' => [
                        'id' => ['type' => 'integer'],
                        'status' => ['type' => 'string'],
                        'type' => ['type' => 'string'],
                        'edit_url' => ['type' => 'string'],
                    ],
                    'required' => ['id', 'status', 'type', 'edit_url'],
                    'additionalProperties' => false,
                ],
                [$this, 'abilityCreateDraft'],
                false
            );
        }

        do_action('agency_ai_abilities_registered', $this);
    }

    /**
     * @param array<string, mixed> $inputSchema
     * @param array<string, mixed> $outputSchema
     */
    private function registerAbility(
        string $name,
        string $label,
        string $description,
        array $inputSchema,
        array $outputSchema,
        callable $execute,
        bool $readonly
    ): void {
        $args = [
            'label' => $label,
            'description' => $description,
            'input_schema' => $inputSchema,
            'output_schema' => $outputSchema,
            'execute_callback' => $execute,
            'permission_callback' => [$this, 'abilityPermission'],
            'meta' => [
                'annotations' => [
                    'readonly' => $readonly,
                    'destructive' => false,
                    'idempotent' => $readonly,
                ],
            ],
        ];

        if (function_exists('wp_register_ability_category')) {
            $args['category'] = 'agency';
        }

        $result = wp_register_ability($name, $args);

        if (is_wp_error($result)) {
            agency_log('ai-abilities', 'Ability was not registered', [
                'ability' => $name,
                'error' => $result->get_error_message(),
            ]);
        }
    }

    public function registerRoutes(): void
    {
        $read = \WP_REST_Server::READABLE;
        $auth = [$this, 'canAccess'];

        if ((bool) agency_config('ai-abilities', 'expose_site_info', true)) {
            register_rest_route('agency/v1', '/ai/site-info', [
                'methods' => $read,
                'callback' => [$this, 'restSiteInfo'],
                'permission_callback' => $auth,
            ]);
        }

        if ((bool) agency_config('ai-abilities', 'expose_content_summary', true)) {
            register_rest_route('agency/v1', '/ai/content-summary', [
                'methods' => $read,
                'callback' => [$this, 'restContentSummary'],
                'permission_callback' => $auth,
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

        if ((bool) agency_config('ai-abilities', 'expose_search', true)) {
            register_rest_route('agency/v1', '/ai/search', [
                'methods' => $read,
                'callback' => [$this, 'restSearchContent'],
                'permission_callback' => $auth,
                'args' => [
                    'query' => [
                        'type' => 'string',
                        'required' => true,
                        'sanitize_callback' => 'sanitize_text_field',
                    ],
                    'post_type' => [
                        'type' => 'string',
                        'required' => false,
                        'sanitize_callback' => 'sanitize_key',
                    ],
                    'limit' => [
                        'type' => 'integer',
                        'required' => false,
                        'sanitize_callback' => 'absint',
                    ],
                ],
            ]);
        }

        if ((bool) agency_config('ai-abilities', 'expose_post_reader', true)) {
            register_rest_route('agency/v1', '/ai/post', [
                'methods' => $read,
                'callback' => [$this, 'restReadPost'],
                'permission_callback' => $auth,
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

        if ((bool) agency_config('ai-abilities', 'allow_write', false)) {
            register_rest_route('agency/v1', '/ai/drafts', [
                'methods' => \WP_REST_Server::CREATABLE,
                'callback' => [$this, 'restCreateDraft'],
                'permission_callback' => [$this, 'canWrite'],
                'args' => [
                    'title' => [
                        'type' => 'string',
                        'required' => true,
                        'sanitize_callback' => 'sanitize_text_field',
                    ],
                    'content' => [
                        'type' => 'string',
                        'required' => false,
                        'sanitize_callback' => 'wp_kses_post',
                    ],
                    'excerpt' => [
                        'type' => 'string',
                        'required' => false,
                        'sanitize_callback' => 'sanitize_text_field',
                    ],
                    'post_type' => [
                        'type' => 'string',
                        'required' => false,
                        'sanitize_callback' => 'sanitize_key',
                    ],
                ],
            ]);
        }
    }

    public function maybeAdminNotice(): void
    {
        if (function_exists('wp_register_ability')) {
            return;
        }

        if (!current_user_can('manage_options')) {
            return;
        }

        echo '<div class="notice notice-warning"><p>';
        echo esc_html__(
            'The WordPress Abilities API (wp_register_ability) is unavailable on this site. AI abilities will not appear to MCP clients, but the guarded agency/v1/ai/* REST fallback is active.',
            'agency-ai-abilities'
        );
        echo '</p></div>';
    }

    public function abilityPermission(array $input = []): bool
    {
        return $this->userCan();
    }

    public function canAccess(): bool|\WP_Error
    {
        if (!is_user_logged_in()) {
            return new \WP_Error('agency_ai_auth', 'Authentication is required.', ['status' => 401]);
        }

        if (!$this->userCan()) {
            return new \WP_Error('agency_ai_forbidden', 'Your account does not have the required capability.', ['status' => 403]);
        }

        return true;
    }

    public function canWrite(): bool|\WP_Error
    {
        if (!(bool) agency_config('ai-abilities', 'allow_write', false)) {
            return new \WP_Error('agency_ai_write_disabled', 'Draft creation is disabled.', ['status' => 403]);
        }

        $access = $this->canAccess();

        if (is_wp_error($access)) {
            return $access;
        }

        if (!current_user_can('edit_posts')) {
            return new \WP_Error('agency_ai_write_forbidden', 'Your account cannot create drafts.', ['status' => 403]);
        }

        return true;
    }

    public function abilitySiteInfo(array $input = []): array|\WP_Error
    {
        $limited = $this->rateLimited('site-info');

        if ($limited instanceof \WP_Error) {
            return $limited;
        }

        return $this->siteInfo();
    }

    public function abilityContentSummary(array $input = []): array|\WP_Error
    {
        $limited = $this->rateLimited('content-summary');

        if ($limited instanceof \WP_Error) {
            return $limited;
        }

        return $this->contentSummary($this->inputInt($input, 'post_id'));
    }

    public function abilitySearchContent(array $input = []): array|\WP_Error
    {
        $limited = $this->rateLimited('search-content');

        if ($limited instanceof \WP_Error) {
            return $limited;
        }

        return $this->searchContent(
            $this->inputString($input, 'query'),
            $this->inputString($input, 'post_type'),
            $this->inputInt($input, 'limit')
        );
    }

    public function abilityReadPost(array $input = []): array|\WP_Error
    {
        $limited = $this->rateLimited('read-post');

        if ($limited instanceof \WP_Error) {
            return $limited;
        }

        return $this->readPost($this->inputInt($input, 'post_id'));
    }

    public function abilityCreateDraft(array $input = []): array|\WP_Error
    {
        $limited = $this->rateLimited('create-draft');

        if ($limited instanceof \WP_Error) {
            return $limited;
        }

        return $this->createDraft($input);
    }

    public function restSiteInfo(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $limited = $this->rateLimited('site-info');

        if ($limited instanceof \WP_Error) {
            return $limited;
        }

        return agency_json($this->siteInfo());
    }

    public function restContentSummary(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $limited = $this->rateLimited('content-summary');

        if ($limited instanceof \WP_Error) {
            return $limited;
        }

        $result = $this->contentSummary($this->requestInt($request, 'post_id'));

        return is_wp_error($result) ? $result : agency_json($result);
    }

    public function restSearchContent(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $limited = $this->rateLimited('search-content');

        if ($limited instanceof \WP_Error) {
            return $limited;
        }

        $result = $this->searchContent(
            $this->requestString($request, 'query'),
            $this->requestString($request, 'post_type'),
            $this->requestInt($request, 'limit')
        );

        return is_wp_error($result) ? $result : agency_json($result);
    }

    public function restReadPost(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $limited = $this->rateLimited('read-post');

        if ($limited instanceof \WP_Error) {
            return $limited;
        }

        $result = $this->readPost($this->requestInt($request, 'post_id'));

        return is_wp_error($result) ? $result : agency_json($result);
    }

    public function restCreateDraft(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $limited = $this->rateLimited('create-draft');

        if ($limited instanceof \WP_Error) {
            return $limited;
        }

        $result = $this->createDraft([
            'title' => $this->requestString($request, 'title'),
            'content' => $this->requestString($request, 'content'),
            'excerpt' => $this->requestString($request, 'excerpt'),
            'post_type' => $this->requestString($request, 'post_type'),
        ]);

        return is_wp_error($result) ? $result : agency_json($result, 201);
    }

    /**
     * @return array<string, mixed>
     */
    private function siteInfo(): array
    {
        $counts = [];

        foreach (get_post_types(['public' => true], 'names') as $type) {
            $count = wp_count_posts($type);
            $counts[$type] = isset($count->publish) ? (int) $count->publish : 0;
        }

        $theme = wp_get_theme();

        return [
            'name' => (string) get_bloginfo('name'),
            'description' => (string) get_bloginfo('description'),
            'url' => (string) home_url('/'),
            'locale' => (string) get_locale(),
            'timezone' => (string) wp_timezone_string(),
            'theme' => [
                'name' => (string) $theme->get('Name'),
                'stylesheet' => (string) $theme->get_stylesheet(),
            ],
            'woocommerce' => class_exists('WooCommerce'),
            'counts' => $counts,
        ];
    }

    /**
     * @return array<string, mixed>|\WP_Error
     */
    private function contentSummary(int $postId): array|\WP_Error
    {
        $post = $this->readablePost($postId);

        if (is_wp_error($post)) {
            return $post;
        }

        $content = wp_strip_all_tags(strip_shortcodes((string) $post->post_content));

        return [
            'id' => (int) $post->ID,
            'type' => (string) $post->post_type,
            'title' => wp_strip_all_tags(get_the_title($post)),
            'excerpt' => $this->excerpt($post),
            'word_count' => $this->wordCount($content),
            'status' => (string) $post->post_status,
            'modified' => (string) get_post_modified_time('c', true, $post),
        ];
    }

    /**
     * @return array<string, mixed>|\WP_Error
     */
    private function searchContent(string $query, string $postType, int $limit): array|\WP_Error
    {
        $query = trim(sanitize_text_field($query));

        if ($query === '') {
            return new \WP_Error('agency_ai_query', 'A non-empty search query is required.', ['status' => 400]);
        }

        $publicTypes = get_post_types(['public' => true], 'names');
        $postType = sanitize_key($postType);

        if ($postType !== '' && $postType !== 'any') {
            if (!isset($publicTypes[$postType])) {
                return new \WP_Error('agency_ai_post_type', 'That post type is not publicly searchable.', ['status' => 400]);
            }

            $publicTypes = [$postType];
        }

        $max = max(1, (int) agency_config('ai-abilities', 'max_results', 10));
        $limit = $limit > 0 ? min($limit, $max) : $max;

        $search = new \WP_Query([
            's' => $query,
            'post_type' => array_values($publicTypes),
            'post_status' => 'publish',
            'posts_per_page' => $limit,
            'ignore_sticky_posts' => true,
            'no_found_rows' => true,
            'has_password' => false,
            'orderby' => 'relevance',
            'order' => 'DESC',
        ]);

        $items = [];

        foreach ($search->posts as $post) {
            if (!$post instanceof \WP_Post) {
                continue;
            }

            $items[] = [
                'id' => (int) $post->ID,
                'title' => wp_strip_all_tags(get_the_title($post)),
                'url' => (string) get_permalink($post),
                'excerpt' => $this->excerpt($post),
            ];
        }

        return [
            'query' => $query,
            'count' => count($items),
            'items' => $items,
        ];
    }

    /**
     * @return array<string, mixed>|\WP_Error
     */
    private function readPost(int $postId): array|\WP_Error
    {
        $post = $this->readablePost($postId);

        if (is_wp_error($post)) {
            return $post;
        }

        $meta = [];
        $allowlist = apply_filters('agency_ai_meta_allowlist', [], $post);

        foreach ((array) $allowlist as $key) {
            if (!is_string($key) || $key === '') {
                continue;
            }

            $value = get_post_meta((int) $post->ID, $key, true);

            if (is_scalar($value)) {
                $meta[$key] = is_bool($value) ? ($value ? '1' : '0') : (string) $value;
            }
        }

        return [
            'id' => (int) $post->ID,
            'type' => (string) $post->post_type,
            'title' => wp_strip_all_tags(get_the_title($post)),
            'content' => wp_strip_all_tags(strip_shortcodes((string) $post->post_content)),
            'excerpt' => $this->excerpt($post),
            'status' => (string) $post->post_status,
            'url' => (string) get_permalink($post),
            'meta' => (object) $meta,
        ];
    }

    /**
     * @param array<string, mixed> $input
     * @return array<string, mixed>|\WP_Error
     */
    private function createDraft(array $input): array|\WP_Error
    {
        $title = trim(sanitize_text_field($this->scalarString($input['title'] ?? '')));

        if ($title === '') {
            return new \WP_Error('agency_ai_title', 'A title is required.', ['status' => 400]);
        }

        $postType = sanitize_key($this->scalarString($input['post_type'] ?? 'post'));

        if ($postType === '') {
            $postType = 'post';
        }

        if (!post_type_exists($postType) || !is_post_type_viewable($postType)) {
            return new \WP_Error('agency_ai_post_type', 'That post type is not available.', ['status' => 400]);
        }

        $object = get_post_type_object($postType);

        if (!$object instanceof \WP_Post_Type) {
            return new \WP_Error('agency_ai_post_type', 'That post type is not available.', ['status' => 400]);
        }

        if (!current_user_can((string) $object->cap->edit_posts)) {
            return new \WP_Error('agency_ai_write_forbidden', 'Your account cannot create drafts for this post type.', ['status' => 403]);
        }

        $id = wp_insert_post([
            'post_title' => $title,
            'post_content' => wp_kses_post($this->scalarString($input['content'] ?? '')),
            'post_excerpt' => sanitize_text_field($this->scalarString($input['excerpt'] ?? '')),
            'post_type' => $postType,
            'post_status' => 'draft',
            'post_author' => get_current_user_id(),
        ], true);

        if (is_wp_error($id)) {
            return $id;
        }

        $editUrl = get_edit_post_link((int) $id, 'raw');

        return [
            'id' => (int) $id,
            'status' => 'draft',
            'type' => $postType,
            'edit_url' => is_string($editUrl) ? $editUrl : '',
        ];
    }

    private function readablePost(int $postId): \WP_Post|\WP_Error
    {
        $post = get_post($postId);

        if (!$post instanceof \WP_Post) {
            return new \WP_Error('agency_ai_not_found', 'Post not found.', ['status' => 404]);
        }

        $public = function_exists('is_post_publicly_viewable')
            ? is_post_publicly_viewable($post)
            : ($post->post_status === 'publish' && is_post_type_viewable($post->post_type));

        if (!$public && !current_user_can('read_post', (int) $post->ID)) {
            return new \WP_Error('agency_ai_forbidden', 'You cannot read that post.', ['status' => 403]);
        }

        if (post_password_required($post) && !current_user_can('edit_post', (int) $post->ID)) {
            return new \WP_Error('agency_ai_password_required', 'This post requires its password.', ['status' => 403]);
        }

        return $post;
    }

    private function excerpt(\WP_Post $post): string
    {
        $excerpt = trim((string) $post->post_excerpt);

        if ($excerpt === '') {
            $excerpt = wp_trim_words(wp_strip_all_tags(strip_shortcodes((string) $post->post_content)), 40, '…');
        }

        return wp_strip_all_tags($excerpt);
    }

    private function wordCount(string $text): int
    {
        $text = trim($text);

        if ($text === '') {
            return 0;
        }

        $words = preg_split('/\s+/u', $text, -1, PREG_SPLIT_NO_EMPTY);

        return is_array($words) ? count($words) : 0;
    }

    private function userCan(): bool
    {
        $capability = trim((string) agency_config('ai-abilities', 'required_capability', 'edit_posts'));

        if ($capability === '') {
            $capability = 'edit_posts';
        }

        return is_user_logged_in() && current_user_can($capability);
    }

    private function rateLimited(string $ability): ?\WP_Error
    {
        $limit = max(1, (int) agency_config('ai-abilities', 'rate_limit', 30));
        $window = max(10, (int) agency_config('ai-abilities', 'rate_window', 60));

        if (agency_rate_limit('ai-abilities:' . $ability, $limit, $window)) {
            return null;
        }

        return new \WP_Error(
            'agency_ai_rate_limited',
            'Rate limit exceeded. Try again later.',
            ['status' => 429]
        );
    }

    /**
     * @param array<string, mixed> $input
     */
    private function inputInt(array $input, string $key): int
    {
        $value = $input[$key] ?? 0;

        return is_scalar($value) ? absint($value) : 0;
    }

    /**
     * @param array<string, mixed> $input
     */
    private function inputString(array $input, string $key): string
    {
        return $this->scalarString($input[$key] ?? '');
    }

    private function requestInt(\WP_REST_Request $request, string $key): int
    {
        $value = $request->get_param($key);

        return is_scalar($value) ? absint($value) : 0;
    }

    private function requestString(\WP_REST_Request $request, string $key): string
    {
        return $this->scalarString($request->get_param($key));
    }

    private function scalarString(mixed $value): string
    {
        return is_scalar($value) ? (string) $value : '';
    }
}

Plugin::instance()->boot();
