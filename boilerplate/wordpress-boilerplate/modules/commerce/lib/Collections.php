<?php
/** Public WooCommerce categories adapted to the shared collection-card contract. */
declare(strict_types=1);
namespace Agency\Modules\Commerce;
if (!defined('ABSPATH')) { exit; }

final class Collections
{
    public static function all(int $limit = 0, array $slugs = []): array
    {
        if (!taxonomy_exists('product_cat')) { return []; }
        $query = ['taxonomy' => 'product_cat', 'hide_empty' => true, 'number' => max(0, min(100, $limit)), 'exclude' => [(int) get_option('default_product_cat')]];
        if ($slugs) { $query['slug'] = array_map('sanitize_title', $slugs); $query['number'] = 0; }
        $terms = get_terms($query);
        if (is_wp_error($terms)) { return []; }
        if ($slugs) {
            $positions = array_flip($slugs);
            usort($terms, static fn ($a, $b): int => ($positions[$a->slug] ?? PHP_INT_MAX) <=> ($positions[$b->slug] ?? PHP_INT_MAX));
            if ($limit > 0) { $terms = array_slice($terms, 0, $limit); }
        }
        $items = [];
        foreach ($terms as $term) {
            $url = get_term_link($term);
            if (is_wp_error($url)) { continue; }
            // imageId lets components render wp_get_attachment_image() with srcset; image stays the URL fallback.
            $imageId = (int) get_term_meta($term->term_id, 'thumbnail_id', true);
            $image = $imageId > 0 ? wp_get_attachment_image_url($imageId, 'large') : '';
            if (!$image) {
                $first = ProductRepository::query(['category' => [$term->slug], 'per_page' => 1]);
                $image = $first['items'][0]['image']['src'] ?? '';
                $imageId = (int) ($first['items'][0]['image']['id'] ?? 0);
            }
            $items[] = ['id' => $term->term_id, 'title' => $term->name, 'slug' => $term->slug, 'description' => wp_strip_all_tags($term->description), 'url' => $url, 'image' => $image ?: '', 'imageId' => $imageId, 'alt' => $term->name, 'count' => sprintf(_n('%s product', '%s products', $term->count, 'agency-commerce'), number_format_i18n($term->count))];
        }
        return $items;
    }

    public static function find(string $slug): ?array
    {
        return self::all(1, [sanitize_title($slug)])[0] ?? null;
    }
}
