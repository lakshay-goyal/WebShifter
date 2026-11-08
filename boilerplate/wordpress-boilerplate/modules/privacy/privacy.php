<?php
/**
 * Privacy & Retention block.
 *
 * Data-minimisation jobs that are intentionally conservative: order rows are
 * retained for accounting while personal fields are replaced, form submissions
 * are pruned, comment network identifiers are scrubbed and WordPress privacy
 * export/erase tools are extended.
 */

declare(strict_types=1);

namespace Agency\Modules\Privacy;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private const CRON_ORDERS = 'agency_privacy_anonymize_orders';
    private const CRON_SUBMISSIONS = 'agency_privacy_prune_submissions';
    private const CRON_COMMENTS = 'agency_privacy_anonymize_comments';

    private static ?self $instance = null;

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public function boot(): void
    {
        if (!(bool) agency_config('privacy', 'enabled', true)) {
            return;
        }

        if ((bool) agency_config('privacy', 'disable_gravatar', false)) {
            add_filter('get_avatar', '__return_false');
            add_filter('get_avatar_url', '__return_false');
            add_filter('get_avatar_data', [$this, 'filterAvatarData']);
        }

        add_action('init', [$this, 'scheduleEvents']);
        add_action(self::CRON_ORDERS, [$this, 'anonymizeOrders']);
        add_action(self::CRON_SUBMISSIONS, [$this, 'pruneSubmissions']);
        add_action(self::CRON_COMMENTS, [$this, 'anonymizeComments']);

        add_filter('privacy_policy_url', [$this, 'filterPrivacyPolicyUrl']);

        if ((bool) agency_config('privacy', 'export_requests', true)) {
            add_filter('wp_privacy_personal_data_exporters', [$this, 'registerExporters']);
            add_filter('wp_privacy_personal_data_erasers', [$this, 'registerErasers']);
        }

        if ((bool) agency_config('privacy', 'anonymize_comments', false)) {
            add_filter('pre_comment_user_ip', '__return_empty_string');
            add_filter('pre_comment_user_agent', '__return_empty_string');
        }
    }

    /**
     * @param array<string, mixed> $args
     * @return array<string, mixed>
     */
    public function filterAvatarData(array $args): array
    {
        $args['url'] = false;
        $args['found_avatar'] = false;

        return $args;
    }

    public function scheduleEvents(): void
    {
        if ($this->orderAnonymizeDays() > 0) {
            $this->schedule(self::CRON_ORDERS);
        }

        $this->schedule(self::CRON_SUBMISSIONS);

        if ((bool) agency_config('privacy', 'anonymize_comments', false)) {
            $this->schedule(self::CRON_COMMENTS);
        }
    }

    private function schedule(string $hook): void
    {
        if (!wp_next_scheduled($hook)) {
            wp_schedule_event(time() + HOUR_IN_SECONDS, 'daily', $hook);
        }
    }

    private function orderAnonymizeDays(): int
    {
        return max(0, (int) agency_config('privacy', 'anonymize_orders_after_days', 0));
    }

    /**
     * Replaces personal order fields through WooCommerce CRUD. Orders, line
     * items, totals, taxes and countries are retained for accounting. This is
     * irreversible; the original values are not copied anywhere.
     */
    public function anonymizeOrders(): void
    {
        if (!(bool) agency_config('privacy', 'enabled', true)) {
            return;
        }

        $days = $this->orderAnonymizeDays();
        if (
            $days <= 0
            || !function_exists('wc_get_orders')
            || !function_exists('wc_get_order_statuses')
            || !class_exists('\WC_Order')
        ) {
            return;
        }

        $cutoff = time() - ($days * DAY_IN_SECONDS);
        $statuses = array_map(
            static fn (string $status): string => str_starts_with($status, 'wc-') ? substr($status, 3) : $status,
            array_keys(wc_get_order_statuses())
        );

        for ($batch = 0; $batch < 10; $batch++) {
            $orders = wc_get_orders([
                'limit' => 50,
                'page' => 1,
                'type' => 'shop_order',
                'status' => $statuses,
                'date_created' => '<' . $cutoff,
                'meta_query' => [[
                    'key' => '_agency_privacy_anonymized',
                    'compare' => 'NOT EXISTS',
                ]],
                'orderby' => 'date',
                'order' => 'ASC',
            ]);

            if (!is_array($orders) || $orders === []) {
                return;
            }

            $processed = 0;
            foreach ($orders as $order) {
                if (!($order instanceof \WC_Order)) {
                    continue;
                }

                /**
                 * Return false to retain a specific order, for example one under
                 * a legal hold. The order is retried on the next run.
                 *
                 * @param bool     $should
                 * @param \WC_Order $order
                 */
                if (!(bool) apply_filters('agency_privacy_should_anonymize_order', true, $order)) {
                    continue;
                }

                $this->anonymizeOrder($order);
                $processed++;
            }

            // If every order in the batch was retained by a filter, stop to
            // avoid re-reading the same page forever.
            if ($processed === 0) {
                return;
            }
        }
    }

    private function anonymizeOrder(\WC_Order $order): void
    {
        $order->set_billing_first_name('Anonymised');
        $order->set_billing_last_name('Anonymised');
        $order->set_billing_company('');
        $order->set_billing_email('');
        $order->set_billing_phone('');
        $order->set_billing_address_1('');
        $order->set_billing_address_2('');
        $order->set_billing_city('');
        $order->set_billing_postcode('');
        $order->set_billing_state('');

        $order->set_shipping_first_name('Anonymised');
        $order->set_shipping_last_name('Anonymised');
        $order->set_shipping_company('');
        $order->set_shipping_phone('');
        $order->set_shipping_address_1('');
        $order->set_shipping_address_2('');
        $order->set_shipping_city('');
        $order->set_shipping_postcode('');
        $order->set_shipping_state('');

        // Detach the order from the customer account without deleting the order.
        $order->set_customer_id(0);
        $order->set_customer_note('');

        $order->update_meta_data('_customer_ip_address', '');
        $order->update_meta_data('_customer_user_agent', '');
        $order->update_meta_data('_agency_privacy_anonymized', time());
        $order->add_order_note(__('Personal data anonymised by the Agency privacy block. Order totals were retained for accounting.', 'agency-privacy'));
        $order->save();

        do_action('agency_privacy_order_anonymized', $order->get_id(), $order);
    }

    /**
     * Deletes old agency_submission posts. Enable the forms block to create them.
     * The post type list is filterable for other submission CPTs.
     */
    public function pruneSubmissions(): void
    {
        if (!(bool) agency_config('privacy', 'enabled', true)) {
            return;
        }

        $days = max(1, (int) agency_config('privacy', 'retention_days', 365));
        $cutoff = gmdate('Y-m-d H:i:s', time() - ($days * DAY_IN_SECONDS));
        $types = $this->submissionPostTypes();

        foreach ($types as $type) {
            for ($batch = 0; $batch < 5; $batch++) {
                $ids = get_posts([
                    'post_type' => $type,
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
                    break;
                }

                foreach ($ids as $id) {
                    wp_delete_post((int) $id, true);
                    do_action('agency_privacy_submission_pruned', (int) $id, $type);
                }

                if (count($ids) < 200) {
                    break;
                }
            }
        }
    }

    /**
     * Scrubs IP addresses and user agents from existing comments older than the
     * retention window. New comments are covered by the pre_comment_* filters.
     */
    public function anonymizeComments(): void
    {
        if (!(bool) agency_config('privacy', 'enabled', true)) {
            return;
        }

        if (!(bool) agency_config('privacy', 'anonymize_comments', false)) {
            return;
        }

        $days = max(1, (int) agency_config('privacy', 'retention_days', 365));
        $cutoff = gmdate('Y-m-d H:i:s', time() - ($days * DAY_IN_SECONDS));
        $offset = 0;

        for ($batch = 0; $batch < 5; $batch++) {
            $ids = get_comments([
                'number' => 200,
                'offset' => $offset,
                'status' => 'all',
                'fields' => 'ids',
                'orderby' => 'comment_date_gmt',
                'order' => 'ASC',
                'date_query' => [[
                    'column' => 'comment_date_gmt',
                    'before' => $cutoff,
                    'inclusive' => true,
                ]],
            ]);

            if (!is_array($ids) || $ids === []) {
                return;
            }

            foreach ($ids as $id) {
                $comment = get_comment((int) $id);
                if (!($comment instanceof \WP_Comment)) {
                    continue;
                }

                if ($comment->comment_author_IP === '' && $comment->comment_agent === '') {
                    continue;
                }

                wp_update_comment([
                    'comment_ID' => (int) $id,
                    'comment_author_IP' => '',
                    'comment_agent' => '',
                ]);

                do_action('agency_privacy_comment_anonymized', (int) $id);
            }

            $offset += 200;
            if (count($ids) < 200) {
                return;
            }
        }
    }

    /**
     * @param string $url
     */
    public function filterPrivacyPolicyUrl($url): string
    {
        $slug = sanitize_title((string) agency_config('privacy', 'policy_page_slug', ''));
        if ($slug === '') {
            return (string) $url;
        }

        $page = get_page_by_path($slug);
        if ($page instanceof \WP_Post && $page->post_status === 'publish') {
            return (string) get_permalink($page);
        }

        return (string) $url;
    }

    /**
     * @param array<string, array<string, mixed>> $exporters
     * @return array<string, array<string, mixed>>
     */
    public function registerExporters(array $exporters): array
    {
        $exporters['agency-form-submissions'] = [
            'exporter_friendly_name' => __('Agency form submissions', 'agency-privacy'),
            'callback' => [$this, 'exportSubmissions'],
        ];

        return $exporters;
    }

    /**
     * @param array<string, array<string, mixed>> $erasers
     * @return array<string, array<string, mixed>>
     */
    public function registerErasers(array $erasers): array
    {
        $erasers['agency-form-submissions'] = [
            'eraser_friendly_name' => __('Agency form submissions', 'agency-privacy'),
            'callback' => [$this, 'eraseSubmissions'],
        ];

        return $erasers;
    }

    /**
     * @param mixed $email
     * @param mixed $page
     * @return array<string, mixed>
     */
    public function exportSubmissions($email, $page = 1): array
    {
        $email = sanitize_email((string) $email);
        if (!is_email($email)) {
            return ['data' => [], 'done' => true];
        }

        $page = max(1, (int) $page);
        $query = $this->submissionQuery($email, $page);
        if ($query === null) {
            return ['data' => [], 'done' => true];
        }

        $data = [];
        foreach ($query->posts as $id) {
            $post = get_post((int) $id);
            if (!($post instanceof \WP_Post)) {
                continue;
            }

            $rows = [
                ['name' => __('Submitted', 'agency-privacy'), 'value' => (string) get_post_time('c', true, $post)],
                ['name' => __('Form submission', 'agency-privacy'), 'value' => (string) $post->post_title],
                ['name' => __('Status', 'agency-privacy'), 'value' => (string) $post->post_status],
            ];

            foreach (get_post_meta($post->ID) as $key => $values) {
                $lower = strtolower((string) $key);
                if (str_contains($lower, 'password') || str_contains($lower, 'secret') || str_contains($lower, 'token') || str_contains($lower, 'api_key')) {
                    continue;
                }

                $value = is_array($values)
                    ? implode(', ', array_map(fn ($item): string => $this->stringifyValue($item), $values))
                    : $this->stringifyValue($values);
                $rows[] = ['name' => (string) $key, 'value' => $value];
            }

            $data[] = [
                'group_id' => 'agency-form-submissions',
                'group_label' => __('Form submissions', 'agency-privacy'),
                'item_id' => 'submission-' . $post->ID,
                'data' => $rows,
            ];
        }

        return [
            'data' => $data,
            'done' => $page >= max(1, (int) $query->max_num_pages),
        ];
    }

    /**
     * Erases submissions in small batches. It intentionally always processes the
     * first page: deleting email meta removes rows from the query, so a shifting
     * offset would skip records.
     *
     * @param mixed $email
     * @param mixed $page
     * @return array<string, mixed>
     */
    public function eraseSubmissions($email, $page = 1): array
    {
        $email = sanitize_email((string) $email);
        if (!is_email($email)) {
            return ['items' => [], 'done' => true, 'messages' => []];
        }

        $query = $this->submissionQuery($email, 1);
        if ($query === null) {
            return ['items' => [], 'done' => true, 'messages' => []];
        }

        $items = [];
        foreach ($query->posts as $id) {
            $post = get_post((int) $id);
            if (!($post instanceof \WP_Post)) {
                continue;
            }

            $title = $post->post_title !== '' ? $post->post_title : sprintf('Submission #%d', $post->ID);

            foreach (array_keys(get_post_meta($post->ID)) as $metaKey) {
                delete_post_meta($post->ID, (string) $metaKey);
            }

            $updated = wp_update_post([
                'ID' => $post->ID,
                'post_title' => __('Redacted submission', 'agency-privacy'),
                'post_content' => '',
                'post_excerpt' => '',
            ], true);

            $erased = !is_wp_error($updated);
            if ($erased) {
                update_post_meta($post->ID, '_agency_privacy_erased', time());
                do_action('agency_privacy_submission_erased', $post->ID);
            }

            $items[] = [
                'item_id' => 'submission-' . $post->ID,
                'title' => $title,
                'erased' => $erased,
                'message' => $erased
                    ? __('Submission content and metadata erased.', 'agency-privacy')
                    : __('Submission could not be erased.', 'agency-privacy'),
            ];
        }

        return [
            'items' => $items,
            'done' => count($query->posts) < 50,
            'messages' => [],
        ];
    }

    /**
     * @return array<int, string>
     */
    private function submissionPostTypes(): array
    {
        $types = apply_filters('agency_privacy_submission_post_types', ['agency_submission']);
        if (!is_array($types)) {
            return [];
        }

        $clean = [];
        foreach ($types as $type) {
            $type = sanitize_key((string) $type);
            if ($type !== '' && post_type_exists($type)) {
                $clean[] = $type;
            }
        }

        return array_values(array_unique($clean));
    }

    private function submissionQuery(string $email, int $page): ?\WP_Query
    {
        $types = $this->submissionPostTypes();
        if ($types === []) {
            return null;
        }

        /**
         * Meta keys that may contain the submitter's email. Unknown form plugins
         * can add their own key here.
         *
         * @param array<int, string> $keys
         */
        $keys = apply_filters('agency_privacy_submission_email_keys', [
            'email',
            '_email',
            'agency_email',
            '_agency_email',
            'your-email',
            '_your-email',
        ]);
        if (!is_array($keys)) {
            return null;
        }

        $metaQuery = ['relation' => 'OR'];
        foreach ($keys as $key) {
            $key = sanitize_key((string) $key);
            if ($key !== '') {
                $metaQuery[] = [
                    'key' => $key,
                    'value' => $email,
                    'compare' => '=',
                ];
            }
        }

        if (count($metaQuery) === 1) {
            return null;
        }

        return new \WP_Query([
            'post_type' => $types,
            'post_status' => 'any',
            'fields' => 'ids',
            'posts_per_page' => 50,
            'paged' => max(1, $page),
            'meta_query' => $metaQuery,
        ]);
    }

    /**
     * @param mixed $value
     */
    private function stringifyValue($value): string
    {
        if (is_array($value) || is_object($value)) {
            $encoded = wp_json_encode($value);

            return is_string($encoded) ? $encoded : '';
        }

        return (string) $value;
    }
}

Plugin::instance()->boot();
