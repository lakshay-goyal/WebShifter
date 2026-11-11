<?php
/** Bounded public product search using the native catalogue adapter. */
declare(strict_types=1);
namespace Agency\Modules\Commerce;
if (!defined('ABSPATH')) { exit; }

final class Search
{
    public static function normalize(string $term): string
    {
        $term = preg_replace('/\s+/u', ' ', sanitize_text_field($term)) ?? '';
        return function_exists('mb_substr') ? mb_substr(trim($term), 0, 200) : substr(trim($term), 0, 200);
    }

    public static function products(string $term, int $limit = 8): array
    {
        $term = self::normalize($term);
        return $term === '' ? [] : ProductRepository::query(['search' => $term, 'per_page' => Pagination::size($limit, 8)])['items'];
    }

    public static function url(string $term): string
    {
        return add_query_arg(['s' => self::normalize($term), 'post_type' => 'product'], home_url('/'));
    }
}
