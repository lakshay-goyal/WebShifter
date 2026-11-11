<?php
/** Public WooCommerce categories adapted to the shared collection-card contract. */
declare(strict_types=1);
namespace Agency\Modules\Commerce;
if (!defined('ABSPATH')) { exit; }

final class Collections
{
    public static function all(int $limit = 0): array
    {
        if (!taxonomy_exists('product_cat')) { return []; }
        $terms = get_terms(['taxonomy' => 'product_cat', 'hide_empty' => true, 'number' => max(0, $limit), 'exclude' => [(int) get_option('default_product_cat')]]);
        if (is_wp_error($terms)) { return []; }
        $items = [];
        foreach ($terms as $term) {
            $url = get_term_link($term);
            if (is_wp_error($url)) { continue; }
            $image = wp_get_attachment_image_url((int) get_term_meta($term->term_id, 'thumbnail_id', true), 'large');
            if (!$image) {
                $first = ProductRepository::query(['category' => [$term->slug], 'per_page' => 1]);
                $image = $first['items'][0]['image']['src'] ?? '';
            }
            $items[] = ['id' => $term->term_id, 'title' => $term->name, 'slug' => $term->slug, 'description' => wp_strip_all_tags($term->description), 'url' => $url, 'image' => $image ?: '', 'count' => sprintf(_n('%s product', '%s products', $term->count, 'agency-commerce'), number_format_i18n($term->count))];
        }
        return $items;
    }
}
