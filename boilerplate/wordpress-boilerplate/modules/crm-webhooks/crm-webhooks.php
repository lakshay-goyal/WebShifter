<?php
/**
 * CRM Webhooks block.
 *
 * Emits small, versioned JSON events to subscribed endpoints. Delivery happens
 * in cron/Action Scheduler, is signed with HMAC-SHA256 and is recorded in a
 * private log post type. Secrets are never logged or included in scheduled args.
 */

declare(strict_types=1);

namespace Agency\Modules\CrmWebhooks;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private const LOG_TYPE = 'agency_webhook_log';
    private const DELIVERY_HOOK = 'agency_crm_webhooks_deliver';
    private const PRUNE_HOOK = 'agency_crm_webhooks_prune';

    private const DEFAULT_EVENTS = [
        'order.created',
        'order.status_changed',
        'user.registered',
        'form.submitted',
        'post.published',
    ];

    private static ?self $instance = null;

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public function boot(): void
    {
        if (!(bool) agency_config('crm-webhooks', 'enabled', false)) {
            return;
        }

        add_action('init', [$this, 'registerLogType']);
        add_action('init', [$this, 'maybeSchedulePrune']);
        add_action('rest_api_init', [$this, 'registerRoutes']);
        add_action(self::DELIVERY_HOOK, [$this, 'deliver'], 10, 6);
        add_action(self::PRUNE_HOOK, [$this, 'prune']);

        add_action('woocommerce_new_order', [$this, 'onOrderCreated'], 10, 2);
        add_action('woocommerce_order_status_changed', [$this, 'onOrderStatusChanged'], 10, 4);
        add_action('user_register', [$this, 'onUserRegistered']);
        add_action('agency_form_submitted', [$this, 'onFormSubmitted'], 10, 3);
        add_action('transition_post_status', [$this, 'onPostPublished'], 10, 3);
    }

    public function registerLogType(): void
    {
        register_post_type(self::LOG_TYPE, [
            'labels' => [
                'name' => __('Webhook deliveries', 'agency-crm-webhooks'),
                'singular_name' => __('Webhook delivery', 'agency-crm-webhooks'),
            ],
            'public' => false,
            'publicly_queryable' => false,
            'exclude_from_search' => true,
            'show_ui' => false,
            'show_in_rest' => false,
            'query_var' => false,
            'rewrite' => false,
            'supports' => ['title'],
            'capability_type' => 'post',
            'capabilities' => [
                'create_posts' => 'do_not_allow',
            ],
            'map_meta_cap' => true,
            'delete_with_user' => false,
        ]);
    }

    public function maybeSchedulePrune(): void
    {
        if (!wp_next_scheduled(self::PRUNE_HOOK)) {
            wp_schedule_event(time() + HOUR_IN_SECONDS, 'daily', self::PRUNE_HOOK);
        }
    }

    public function registerRoutes(): void
    {
        register_rest_route('agency/v1', '/webhooks/test', [
            'methods' => \WP_REST_Server::CREATABLE,
            'callback' => [$this, 'handleTest'],
            'permission_callback' => static fn (): bool => current_user_can('manage_options'),
            'args' => [
                'event' => [
                    'type' => 'string',
                    'required' => false,
                    'sanitize_callback' => static fn ($value): string => sanitize_text_field((string) $value),
                ],
                'endpoint' => [
                    'type' => 'string',
                    'required' => false,
                    'sanitize_callback' => 'esc_url_raw',
                ],
            ],
        ]);
    }

    public function handleTest(\WP_REST_Request $request): \WP_REST_Response
    {
        $event = trim((string) ($request->get_param('event') ?: 'test.ping'));
        if (!preg_match('/^[a-z0-9._-]{1,80}$/', $event)) {
            return agency_json(['ok' => false, 'error' => 'invalid_event'], 400);
        }

        $isTest = $event === 'test.ping';
        if (!$isTest && !in_array($event, $this->allowedEvents(), true)) {
            return agency_json([
                'ok' => false,
                'error' => 'unsupported_event',
                'events' => $this->allowedEvents(),
            ], 400);
        }

        $onlyUrl = (string) ($request->get_param('endpoint') ?: '');
        if ($onlyUrl !== '' && !$this->isValidHttpUrl($onlyUrl)) {
            return agency_json(['ok' => false, 'error' => 'invalid_endpoint'], 400);
        }

        $queued = $this->emit($event, [
            'test' => true,
            'requested_by' => get_current_user_id(),
            'site' => home_url('/'),
            'sent_at' => gmdate('c'),
        ], $onlyUrl !== '' ? $onlyUrl : null, $isTest);

        return agency_json([
            'ok' => true,
            'event' => $event,
            'queued' => $queued,
            'delivery' => 'scheduled',
            'message' => $queued > 0
                ? __('Delivery queued. Check the private webhook log for the result.', 'agency-crm-webhooks')
                : __('No matching endpoint was found.', 'agency-crm-webhooks'),
        ], 202);
    }

    public function onOrderCreated($orderId, $order = null): void
    {
        if (!function_exists('wc_get_order')) {
            return;
        }

        $order = $order instanceof \WC_Order ? $order : wc_get_order((int) $orderId);
        if (!($order instanceof \WC_Order)) {
            return;
        }

        $this->emit('order.created', $this->orderPayload($order));
    }

    public function onOrderStatusChanged($orderId, $from = '', $to = '', $order = null): void
    {
        if (!function_exists('wc_get_order')) {
            return;
        }

        $order = $order instanceof \WC_Order ? $order : wc_get_order((int) $orderId);
        if (!($order instanceof \WC_Order)) {
            return;
        }

        $payload = $this->orderPayload($order);
        $payload['from'] = sanitize_key((string) $from);
        $payload['to'] = sanitize_key((string) $to);

        $this->emit('order.status_changed', $payload);
    }

    public function onUserRegistered($userId): void
    {
        $user = get_userdata((int) $userId);
        if (!($user instanceof \WP_User)) {
            return;
        }

        $payload = [
            'id' => (int) $user->ID,
            'login' => (string) $user->user_login,
            'email' => sanitize_email((string) $user->user_email),
            'display_name' => (string) $user->display_name,
            'roles' => array_values(array_map('sanitize_key', (array) $user->roles)),
            'registered_at' => (string) $user->user_registered,
        ];

        $payload = apply_filters('agency_crm_webhooks_user_payload', $payload, $user);
        $this->emit('user.registered', is_array($payload) ? $payload : []);
    }

    /**
     * Accepts agency_form_submitted($submissionId, $data), ($formId, $fields),
     * ($submissionId, $formId, $fields) and a single payload array. Array keys
     * id/form/form_id/fields are recognised when present.
     */
    public function onFormSubmitted($submission = null, $data = null, $extra = null): void
    {
        $payload = [
            'submission_id' => null,
            'form' => null,
            'fields' => [],
            'submitted_at' => gmdate('c'),
        ];

        if (is_array($submission)) {
            if (isset($submission['fields']) && is_array($submission['fields'])) {
                $payload['fields'] = $this->scrubData($submission['fields']);
                if (isset($submission['form_id'])) {
                    $payload['form'] = sanitize_text_field((string) $submission['form_id']);
                } elseif (isset($submission['form'])) {
                    $payload['form'] = sanitize_text_field((string) $submission['form']);
                }
                if (isset($submission['submission_id'])) {
                    $payload['submission_id'] = (int) $submission['submission_id'];
                } elseif (isset($submission['id'])) {
                    $payload['submission_id'] = (int) $submission['id'];
                }
            } else {
                $payload['fields'] = $this->scrubData($submission);
            }
        } elseif (is_scalar($submission)) {
            $payload['submission_id'] = (int) $submission;
        }

        if (is_array($data)) {
            if (isset($data['form_id'])) {
                $payload['form'] = sanitize_text_field((string) $data['form_id']);
            } elseif (isset($data['form'])) {
                $payload['form'] = sanitize_text_field((string) $data['form']);
            }

            $fields = isset($data['fields']) && is_array($data['fields']) ? $data['fields'] : $data;
            $payload['fields'] = array_merge($payload['fields'], $this->scrubData($fields));
        } elseif (is_scalar($data) && (string) $data !== '') {
            $payload['form'] = sanitize_text_field((string) $data);
        }

        if (is_array($extra)) {
            $payload['fields'] = array_merge($payload['fields'], $this->scrubData($extra));
        }

        $payload = apply_filters('agency_crm_webhooks_form_payload', $payload, $submission, $data, $extra);
        $this->emit('form.submitted', is_array($payload) ? $payload : []);
    }

    public function onPostPublished($newStatus, $oldStatus, $post): void
    {
        if ($newStatus !== 'publish' || $oldStatus === 'publish' || !($post instanceof \WP_Post)) {
            return;
        }

        if (wp_is_post_revision($post->ID) || wp_is_post_autosave($post->ID)) {
            return;
        }

        $excluded = [
            'attachment',
            'revision',
            'nav_menu_item',
            'customize_changeset',
            'oembed_cache',
            'user_request',
            'wp_block',
            'wp_template',
            'wp_template_part',
            'wp_navigation',
            self::LOG_TYPE,
        ];

        if (in_array($post->post_type, $excluded, true)) {
            return;
        }

        $type = get_post_type_object($post->post_type);
        if (!$type || empty($type->public)) {
            return;
        }

        $payload = [
            'id' => (int) $post->ID,
            'title' => (string) get_the_title($post),
            'url' => (string) get_permalink($post),
            'type' => (string) $post->post_type,
            'author_id' => (int) $post->post_author,
            'published_at' => (string) get_post_time('c', true, $post),
        ];

        $payload = apply_filters('agency_crm_webhooks_post_payload', $payload, $post);
        $this->emit('post.published', is_array($payload) ? $payload : []);
    }

    /**
     * @param array<string, mixed> $data
     * @return int Number of scheduled deliveries.
     */
    private function emit(string $event, array $data, ?string $onlyUrl = null, bool $isTest = false): int
    {
        if (!(bool) agency_config('crm-webhooks', 'enabled', false)) {
            return 0;
        }

        if (!$isTest && !in_array($event, $this->allowedEvents(), true)) {
            return 0;
        }

        $data = apply_filters('agency_crm_webhooks_data', $data, $event);
        $data = is_array($data) ? $data : [];

        $endpoints = $this->getEndpoints();
        if ($onlyUrl !== null) {
            $endpoints = array_values(array_filter(
                $endpoints,
                static fn (array $endpoint): bool => $endpoint['url'] === $onlyUrl
            ));
        }

        if ($endpoints === []) {
            return 0;
        }

        $eventId = wp_generate_uuid4();
        $timestamp = time();
        $queued = 0;

        foreach ($endpoints as $endpoint) {
            if (!$isTest && !in_array($event, $endpoint['events'], true)) {
                continue;
            }

            if ($endpoint['secret'] === '') {
                agency_log('crm-webhooks', 'Skipped delivery because the endpoint has no secret.', [
                    'event' => $event,
                    'endpoint' => $this->redactUrl($endpoint['url']),
                ]);
                continue;
            }

            $this->scheduleDelivery(
                $this->endpointKey($endpoint),
                $event,
                $eventId,
                $timestamp,
                $data,
                1,
                0
            );
            $queued++;
        }

        return $queued;
    }

    private function scheduleDelivery(
        string $endpointKey,
        string $event,
        string $eventId,
        int $timestamp,
        array $data,
        int $attempt,
        int $delay
    ): void {
        $args = [$endpointKey, $event, $eventId, $timestamp, $data, $attempt];
        $when = time() + max(0, $delay);

        if (function_exists('as_schedule_single_action') && function_exists('as_next_scheduled_action')) {
            as_schedule_single_action($when, self::DELIVERY_HOOK, $args, 'agency-crm-webhooks');
            return;
        }

        wp_schedule_single_event($when, self::DELIVERY_HOOK, $args);
    }

    /**
     * Runs in cron/AS, never in the triggering request.
     *
     * @param mixed $endpointKey
     * @param mixed $event
     * @param mixed $eventId
     * @param mixed $timestamp
     * @param mixed $data
     * @param mixed $attempt
     */
    public function deliver($endpointKey, $event, $eventId, $timestamp, $data, $attempt = 1): void
    {
        if (!(bool) agency_config('crm-webhooks', 'enabled', false)) {
            return;
        }

        $endpointKey = (string) $endpointKey;
        $event = sanitize_text_field((string) $event);
        $eventId = sanitize_text_field((string) $eventId);
        $timestamp = (int) $timestamp;
        $attempt = max(1, (int) $attempt);
        $data = is_array($data) ? $data : [];

        $endpoint = $this->findEndpoint($endpointKey);
        if ($endpoint === null) {
            agency_log('crm-webhooks', 'Dropped delivery because the endpoint no longer exists.', [
                'event' => $event,
                'delivery_id' => $eventId,
            ]);
            return;
        }

        if ($endpoint['secret'] === '') {
            $this->logDelivery($endpointKey, $endpoint['url'], $event, $eventId, 'skipped', 0, $attempt);
            return;
        }

        // Keep the occurrence time in the body but sign a fresh delivery time so
        // receivers with a timestamp tolerance still accept delayed retries.
        $deliveryTimestamp = time();
        $payload = [
            'id' => $eventId,
            'event' => $event,
            'occurred_at' => gmdate('c', $timestamp),
            'timestamp' => $deliveryTimestamp,
            'site' => home_url('/'),
            'data' => $data,
        ];

        $body = wp_json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        if (!is_string($body)) {
            $this->logDelivery($endpointKey, $endpoint['url'], $event, $eventId, 'failed', 0, $attempt);
            agency_log('crm-webhooks', 'Could not encode webhook payload.', [
                'event' => $event,
                'delivery_id' => $eventId,
            ]);
            return;
        }

        $signingHeader = $this->signingHeader();
        $headers = [
            'Content-Type' => 'application/json; charset=utf-8',
            'User-Agent' => $this->userAgent(),
            'X-Agency-Event' => $event,
            'X-Agency-Delivery' => $eventId,
            'X-Agency-Timestamp' => (string) $deliveryTimestamp,
        ];

        $protected = [
            'host',
            'content-length',
            'content-type',
            'user-agent',
            'x-agency-event',
            'x-agency-delivery',
            'x-agency-timestamp',
            strtolower($signingHeader),
        ];

        foreach ($endpoint['headers'] as $name => $value) {
            if (in_array(strtolower($name), $protected, true)) {
                continue;
            }
            $headers[$name] = $value;
        }

        $signature = hash_hmac('sha256', $deliveryTimestamp . '.' . $body, $endpoint['secret']);
        $headers[$signingHeader] = 'sha256=' . $signature;

        $timeout = max(1, min(60, (int) agency_config('crm-webhooks', 'timeout', 10)));
        $response = wp_remote_post($endpoint['url'], [
            'timeout' => $timeout,
            'redirection' => 3,
            'blocking' => true,
            'headers' => $headers,
            'body' => $body,
        ]);

        if (is_wp_error($response)) {
            $this->handleFailure($endpoint, $endpointKey, $event, $eventId, $attempt, 0, $timestamp, $data);
            agency_log('crm-webhooks', 'Webhook request failed.', [
                'event' => $event,
                'endpoint' => $this->redactUrl($endpoint['url']),
                'attempt' => $attempt,
                'error' => $response->get_error_code(),
            ]);
            return;
        }

        $code = (int) wp_remote_retrieve_response_code($response);
        if ($code >= 200 && $code < 300) {
            $this->logDelivery($endpointKey, $endpoint['url'], $event, $eventId, 'delivered', $code, $attempt);
            return;
        }

        $this->handleFailure($endpoint, $endpointKey, $event, $eventId, $attempt, $code, $timestamp, $data);
    }

    /**
     * @param array<string, mixed> $endpoint
     */
    private function handleFailure(
        array $endpoint,
        string $endpointKey,
        string $event,
        string $eventId,
        int $attempt,
        int $code,
        int $timestamp,
        array $data
    ): void {
        $retries = max(0, min(10, (int) agency_config('crm-webhooks', 'retries', 3)));

        if ($attempt <= $retries) {
            $this->logDelivery($endpointKey, $endpoint['url'], $event, $eventId, 'retrying', $code, $attempt);

            $base = max(30, (int) agency_config('crm-webhooks', 'retry_delay', 300));
            $delay = (int) min(6 * HOUR_IN_SECONDS, $base * (2 ** max(0, $attempt - 1)));
            $delay = (int) apply_filters('agency_crm_webhooks_retry_delay', $delay, $attempt, $endpoint);

            $this->scheduleDelivery(
                $endpointKey,
                $event,
                $eventId,
                $timestamp,
                $data,
                $attempt + 1,
                $delay
            );
            return;
        }

        $this->logDelivery($endpointKey, $endpoint['url'], $event, $eventId, 'failed', $code, $attempt);
        agency_log('crm-webhooks', 'Webhook delivery exhausted its retries.', [
            'event' => $event,
            'endpoint' => $this->redactUrl($endpoint['url']),
            'attempts' => $attempt,
            'response_code' => $code,
        ]);
    }

    /**
     * @return array<string, mixed>|null
     */
    private function findEndpoint(string $endpointKey): ?array
    {
        foreach ($this->getEndpoints() as $endpoint) {
            if ($this->endpointKey($endpoint) === $endpointKey) {
                return $endpoint;
            }
        }

        return null;
    }

    /**
     * @param array<string, mixed> $endpoint
     */
    private function endpointKey(array $endpoint): string
    {
        // Deliberately excludes the secret: scheduled args must not carry a
        // verifier for the signing key. The current secret is resolved live.
        return hash('sha256', $endpoint['url'] . '|' . implode(',', $endpoint['events']));
    }

    /**
     * @return array<int, array{url:string, secret:string, events:array<int, string>, headers:array<string, string>}>
     */
    private function getEndpoints(): array
    {
        $raw = agency_config('crm-webhooks', 'endpoints', []);
        if (!is_array($raw)) {
            return [];
        }

        $endpoints = [];

        foreach ($raw as $entry) {
            if (!is_array($entry)) {
                continue;
            }

            $url = isset($entry['url']) ? esc_url_raw((string) $entry['url']) : '';
            if ($url === '' || !$this->isValidHttpUrl($url)) {
                continue;
            }

            $scheme = strtolower((string) wp_parse_url($url, PHP_URL_SCHEME));
            if (!in_array($scheme, ['http', 'https'], true)) {
                continue;
            }

            $secret = isset($entry['secret']) ? (string) $entry['secret'] : '';
            $events = $this->normalizeEvents($entry['events'] ?? []);
            $headers = $this->normalizeHeaders($entry['headers'] ?? []);

            $endpoints[] = [
                'url' => $url,
                'secret' => $secret,
                'events' => $events,
                'headers' => $headers,
            ];
        }

        return $endpoints;
    }

    /**
     * @param mixed $events
     * @return array<int, string>
     */
    private function normalizeEvents($events): array
    {
        if (!is_array($events)) {
            return [];
        }

        $normalized = [];
        foreach ($events as $event) {
            $event = trim(sanitize_text_field((string) $event));
            if (preg_match('/^[a-z0-9._-]{1,80}$/', $event)) {
                $normalized[] = $event;
            }
        }

        return array_values(array_unique($normalized));
    }

    /**
     * @param mixed $headers
     * @return array<string, string>
     */
    private function normalizeHeaders($headers): array
    {
        if (!is_array($headers)) {
            return [];
        }

        $clean = [];
        foreach ($headers as $name => $value) {
            $name = trim((string) $name);
            if (!preg_match('/^[A-Za-z0-9-]{1,64}$/', $name)) {
                continue;
            }

            $value = str_replace(["\r", "\n"], '', (string) $value);
            $clean[$name] = trim($value);
        }

        return $clean;
    }

    /**
     * @return array<int, string>
     */
    private function allowedEvents(): array
    {
        $events = agency_config('crm-webhooks', 'events', self::DEFAULT_EVENTS);
        $events = $this->normalizeEvents(is_array($events) ? $events : self::DEFAULT_EVENTS);

        /**
         * @param array<int, string> $events
         */
        return apply_filters('agency_crm_webhooks_allowed_events', $events);
    }

    /**
     * @return array<string, mixed>
     */
    private function orderPayload(\WC_Order $order): array
    {
        $created = $order->get_date_created();

        $payload = [
            'id' => $order->get_id(),
            'number' => (string) $order->get_order_number(),
            'status' => (string) $order->get_status(),
            'currency' => (string) $order->get_currency(),
            'total' => (float) $order->get_total(),
            'subtotal' => (float) $order->get_subtotal(),
            'payment_method' => (string) $order->get_payment_method(),
            'items_count' => count($order->get_items()),
            'customer_id' => (int) $order->get_customer_id(),
            'billing_email' => sanitize_email((string) $order->get_billing_email()),
            'billing_country' => (string) $order->get_billing_country(),
            'created_at' => $created ? $created->date('c') : null,
        ];

        $payload = apply_filters('agency_crm_webhooks_order_payload', $payload, $order);

        return is_array($payload) ? $payload : [];
    }

    private function signingHeader(): string
    {
        $header = trim((string) agency_config('crm-webhooks', 'signing_header', 'X-Agency-Signature'));
        $header = preg_replace('/[^A-Za-z0-9-]/', '', $header) ?? '';

        $reserved = [
            'host',
            'content-type',
            'content-length',
            'user-agent',
            'x-agency-event',
            'x-agency-delivery',
            'x-agency-timestamp',
        ];

        if ($header === '' || in_array(strtolower($header), $reserved, true)) {
            return 'X-Agency-Signature';
        }

        return $header;
    }

    private function isValidHttpUrl(string $url): bool
    {
        $scheme = strtolower((string) wp_parse_url($url, PHP_URL_SCHEME));
        if (!in_array($scheme, ['http', 'https'], true)) {
            return false;
        }

        if (function_exists('wp_http_validate_url')) {
            return (bool) wp_http_validate_url($url);
        }

        return (bool) filter_var($url, FILTER_VALIDATE_URL);
    }

    private function userAgent(): string
    {
        $agent = trim((string) agency_config('crm-webhooks', 'user_agent', 'AgencyWebhooks/1.0'));
        $agent = str_replace(["\r", "\n"], '', $agent);

        return $agent !== '' ? $agent : 'AgencyWebhooks/1.0';
    }

    public function prune(): void
    {
        if (!(bool) agency_config('crm-webhooks', 'enabled', false)) {
            return;
        }

        if (!post_type_exists(self::LOG_TYPE)) {
            return;
        }

        $days = max(1, (int) agency_config('crm-webhooks', 'log_retention_days', 14));
        $cutoff = gmdate('Y-m-d H:i:s', time() - ($days * DAY_IN_SECONDS));

        for ($batch = 0; $batch < 5; $batch++) {
            $ids = get_posts([
                'post_type' => self::LOG_TYPE,
                'post_status' => 'any',
                'fields' => 'ids',
                'numberposts' => 200,
                'date_query' => [[
                    'column' => 'post_date_gmt',
                    'before' => $cutoff,
                    'inclusive' => true,
                ]],
            ]);

            if ($ids === []) {
                return;
            }

            foreach ($ids as $id) {
                wp_delete_post((int) $id, true);
            }
        }
    }

    private function logDelivery(
        string $endpointKey,
        string $endpointUrl,
        string $event,
        string $eventId,
        string $status,
        int $responseCode,
        int $attempts
    ): void {
        if (!post_type_exists(self::LOG_TYPE)) {
            return;
        }

        $deliveryKey = hash('sha256', $eventId . '|' . $endpointKey);
        $existing = get_posts([
            'post_type' => self::LOG_TYPE,
            'post_status' => 'any',
            'fields' => 'ids',
            'numberposts' => 1,
            'meta_key' => '_agency_webhook_delivery_key',
            'meta_value' => $deliveryKey,
        ]);

        $title = sprintf('%s — %s', $event, sanitize_key($status));
        $postarr = [
            'post_type' => self::LOG_TYPE,
            'post_status' => 'publish',
            'post_title' => $title,
            'post_content' => '',
        ];

        if ($existing !== []) {
            $postId = (int) $existing[0];
            $postarr['ID'] = $postId;
            wp_update_post($postarr);
        } else {
            $inserted = wp_insert_post($postarr, true);
            if (is_wp_error($inserted)) {
                return;
            }
            $postId = (int) $inserted;
            if ($postId <= 0) {
                return;
            }
        }

        update_post_meta($postId, '_agency_webhook_delivery_key', $deliveryKey);
        update_post_meta($postId, '_agency_webhook_delivery_id', sanitize_text_field($eventId));
        update_post_meta($postId, '_agency_webhook_event', sanitize_text_field($event));
        update_post_meta($postId, '_agency_webhook_endpoint', esc_url_raw($this->redactUrl($endpointUrl)));
        update_post_meta($postId, '_agency_webhook_status', sanitize_key($status));
        update_post_meta($postId, '_agency_webhook_response_code', max(0, $responseCode));
        update_post_meta($postId, '_agency_webhook_attempts', max(1, $attempts));
    }

    /**
     * Keep only scheme/host/port. Query strings and paths can carry webhook
     * tokens, so they are never written to logs.
     */
    private function redactUrl(string $url): string
    {
        $parts = wp_parse_url($url);
        if (!is_array($parts)) {
            return '';
        }

        $scheme = isset($parts['scheme']) ? $parts['scheme'] . '://' : '';
        $host = $parts['host'] ?? '';
        $port = isset($parts['port']) ? ':' . $parts['port'] : '';

        return $scheme . $host . $port;
    }

    /**
     * @param mixed $value
     * @return array<string, mixed>
     */
    private function scrubData($value): array
    {
        if (!is_array($value)) {
            return [];
        }

        $blocked = ['password', 'passwd', 'secret', 'token', 'api_key', 'apikey', 'card', 'cvv', 'cvc', 'authorization'];
        $clean = [];

        foreach ($value as $key => $item) {
            $key = sanitize_text_field((string) $key);
            if ($key === '') {
                continue;
            }

            $lower = strtolower($key);
            foreach ($blocked as $needle) {
                if (str_contains($lower, $needle)) {
                    continue 2;
                }
            }

            if (is_array($item)) {
                $clean[$key] = $this->scrubData($item);
            } elseif (is_scalar($item)) {
                $clean[$key] = is_string($item) ? sanitize_textarea_field($item) : $item;
            } elseif ($item === null) {
                $clean[$key] = null;
            }
        }

        return $clean;
    }
}

Plugin::instance()->boot();
