<?php
/**
 * Search block.
 *
 * Limits front-end search to configured post types, excludes IDs, rejects very
 * short queries and ranks title matches above excerpt and content matches. All
 * SQL fragments are prepared and every column is hard-coded.
 */

declare(strict_types=1);

namespace Agency\Modules\Search;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private static ?self $instance = null;

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public function boot(): void
    {
        if (!(bool) agency_config('search', 'enabled', true)) {
            return;
        }

        add_action('pre_get_posts', [$this, 'preGetPosts'], 20);
        add_filter('posts_search', [$this, 'searchSql'], 1, 2);
        add_filter('posts_orderby', [$this, 'orderBy'], 20, 2);
    }

    public function preGetPosts(\WP_Query $query): void
    {
        if (!$this->shouldFilter($query)) {
            return;
        }

        $term = $this->searchTerm($query);

        if ($this->tooShort($term)) {
            // Returning no results is safer than turning a one-character query
            // into a full-table scan or a confusing list of everything.
            $query->set('post__in', [0]);
            $query->set('ignore_sticky_posts', true);

            return;
        }

        if (!is_admin()) {
            if (!(bool) agency_config('search', 'search_everything', false)) {
                $types = $this->postTypes();
                if ($types !== []) {
                    $query->set('post_type', $types);
                }
            }

            $excluded = $this->excludedIds();
            if ($excluded !== []) {
                $existing = $query->get('post__not_in');
                $existing = is_array($existing) ? $existing : [];
                $query->set('post__not_in', array_values(array_unique(array_merge(
                    array_map('absint', $existing),
                    $excluded
                ))));
            }
        }
    }

    public function searchSql(string $search, \WP_Query $query): string
    {
        if (!$this->shouldFilter($query)) {
            return $search;
        }

        $term = $this->searchTerm($query);
        if ($term === '' || $this->tooShort($term)) {
            return $search;
        }

        global $wpdb;

        $like = '%' . $wpdb->esc_like($term) . '%';
        $conditions = [
            $wpdb->prepare("{$wpdb->posts}.post_title LIKE %s", $like),
            $wpdb->prepare("{$wpdb->posts}.post_excerpt LIKE %s", $like),
            $wpdb->prepare("{$wpdb->posts}.post_content LIKE %s", $like),
        ];

        // WooCommerce stores SKU in post meta rather than a searchable column.
        if (class_exists('WooCommerce')) {
            $conditions[] = $wpdb->prepare(
                "EXISTS (SELECT 1 FROM {$wpdb->postmeta} AS agency_search_pm WHERE agency_search_pm.post_id = {$wpdb->posts}.ID AND agency_search_pm.meta_key = '_sku' AND agency_search_pm.meta_value LIKE %s)",
                $like
            );
        }

        $sql = " AND ({$wpdb->posts}.post_password = '') AND (" . implode(' OR ', $conditions) . ')';

        /** Let later integrations append their own prepared conditions. */
        $filtered = apply_filters('agency_search_sql', $sql, $term, $query);

        return is_string($filtered) ? $filtered : $sql;
    }

    public function orderBy(string $orderby, \WP_Query $query): string
    {
        if (!$this->shouldFilter($query)) {
            return $orderby;
        }

        if (!(bool) agency_config('search', 'order_by_relevance', true)) {
            return $orderby;
        }

        $requested = $query->get('orderby');
        if (is_string($requested) && $requested !== '' && strtolower($requested) !== 'relevance') {
            return $orderby;
        }
        if (is_array($requested) && $requested !== []) {
            return $orderby;
        }

        $term = $this->searchTerm($query);
        if ($term === '' || $this->tooShort($term)) {
            return $orderby;
        }

        global $wpdb;

        $like = '%' . $wpdb->esc_like($term) . '%';
        $titleWeight = max(0, (int) agency_config('search', 'weight_title', 10));
        $excerptWeight = max(0, (int) agency_config('search', 'weight_excerpt', 2));
        $contentWeight = max(0, (int) agency_config('search', 'weight_content', 1));

        $score = $wpdb->prepare(
            "(CASE WHEN {$wpdb->posts}.post_title LIKE %s THEN %d ELSE 0 END)"
            . " + (CASE WHEN {$wpdb->posts}.post_excerpt LIKE %s THEN %d ELSE 0 END)"
            . " + (CASE WHEN {$wpdb->posts}.post_content LIKE %s THEN %d ELSE 0 END)",
            $like,
            $titleWeight,
            $like,
            $excerptWeight,
            $like,
            $contentWeight
        );

        $final = $score . ' DESC, ' . $wpdb->posts . '.post_date DESC';

        $filtered = apply_filters('agency_search_orderby', $final, $term, $query);

        return is_string($filtered) ? $filtered : $final;
    }

    private function shouldFilter(\WP_Query $query): bool
    {
        if (!$query->is_search() || $query->is_feed() || !$query->is_main_query()) {
            return false;
        }

        if (is_admin() && !(bool) agency_config('search', 'admin_search', false)) {
            return false;
        }

        return (bool) apply_filters('agency_search_apply', true, $query);
    }

    private function searchTerm(\WP_Query $query): string
    {
        $term = $query->get('s');

        return is_string($term) ? trim($term) : '';
    }

    private function tooShort(string $term): bool
    {
        $min = max(0, (int) agency_config('search', 'min_length', 2));
        if ($min === 0 || $term === '') {
            return false;
        }

        $length = function_exists('mb_strlen') ? mb_strlen($term) : strlen($term);

        return $length < $min;
    }

    /**
     * @return array<int, string>
     */
    private function postTypes(): array
    {
        $configured = (array) agency_config('search', 'post_types', ['post', 'page', 'product']);
        $types = [];

        foreach ($configured as $type) {
            if (!is_scalar($type)) {
                continue;
            }
            $type = sanitize_key((string) $type);
            if ($type !== '' && post_type_exists($type) && !in_array($type, $types, true)) {
                $types[] = $type;
            }
        }

        return $types === [] ? ['post'] : $types;
    }

    /**
     * @return array<int, int>
     */
    private function excludedIds(): array
    {
        $configured = (array) agency_config('search', 'exclude_ids', []);
        $ids = [];

        foreach ($configured as $id) {
            if (!is_scalar($id)) {
                continue;
            }
            $id = absint($id);
            if ($id > 0 && !in_array($id, $ids, true)) {
                $ids[] = $id;
            }
        }

        return $ids;
    }
}

Plugin::instance()->boot();
