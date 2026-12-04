<?php
/** Bounded public product search using the native catalogue adapter. */
declare(strict_types=1);
namespace Agency\Modules\Commerce;
if (!defined('ABSPATH')) { exit; }

final class Search
{
    /** Suggestions are capped so a pasted paragraph cannot become an expensive query. */
    public const SUGGEST_MAX_LENGTH = 100;
    public const SUGGEST_MIN_LENGTH = 2;
    public const SUGGEST_PRODUCTS = 6;
    public const SUGGEST_CATEGORIES = 4;
    public const SUGGEST_TTL = 300;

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

    /** Trimmed, length-capped suggestion term; '' when too short to search. */
    public static function suggestTerm(string $raw): string
    {
        $term = preg_replace('/\s+/u', ' ', trim(wp_strip_all_tags($raw))) ?? '';
        $term = function_exists('mb_substr') ? mb_substr($term, 0, self::SUGGEST_MAX_LENGTH) : substr($term, 0, self::SUGGEST_MAX_LENGTH);
        $length = function_exists('mb_strlen') ? mb_strlen($term) : strlen($term);

        return $length < self::SUGGEST_MIN_LENGTH ? '' : $term;
    }

    /**
     * Products and categories for search-as-you-type, cached briefly per term.
     *
     * @return array{query: string, url: string, products: list<array<string, mixed>>, categories: list<array<string, mixed>>}
     */
    public static function suggest(string $raw): array
    {
        $term = self::suggestTerm($raw);
        $empty = ['query' => $term, 'url' => $term === '' ? '' : self::url($term), 'products' => [], 'categories' => []];
        if ($term === '') {
            return $empty;
        }

        $locale = function_exists('determine_locale') ? determine_locale() : '';
        $key = 'agency_suggest_' . md5(strtolower($term) . '|' . $locale . '|' . Settings::currency());
        $cached = get_transient($key);
        if (is_array($cached) && isset($cached['products'], $cached['categories'])) {
            return $cached;
        }

        $products = array_map([self::class, 'suggestionProduct'], array_slice(self::products($term, self::SUGGEST_PRODUCTS), 0, self::SUGGEST_PRODUCTS));
        $categories = [];
        if (taxonomy_exists('product_cat')) {
            $terms = get_terms(['taxonomy' => 'product_cat', 'name__like' => $term, 'hide_empty' => true, 'number' => self::SUGGEST_CATEGORIES]);
            $categories = is_array($terms) ? self::suggestionCategories($terms) : [];
        }

        $result = ['products' => array_values($products), 'categories' => $categories] + $empty;
        set_transient($key, $result, self::SUGGEST_TTL);

        return $result;
    }

    /**
     * The public fields the suggestion list needs, nothing more.
     *
     * @param array<string, mixed> $item A ProductRepository card.
     * @return array<string, mixed>
     */
    public static function suggestionProduct(array $item): array
    {
        $image = is_array($item['image'] ?? null) ? $item['image'] : [];

        return [
            'id' => (int) ($item['id'] ?? 0),
            'name' => self::plain($item['name'] ?? ''),
            'url' => (string) ($item['url'] ?? ''),
            'price' => self::plain($item['price_formatted'] ?? ''),
            'regular_price' => !empty($item['on_sale']) ? self::plain($item['regular_formatted'] ?? '') : '',
            'in_stock' => (bool) ($item['in_stock'] ?? true),
            'image' => isset($image['src']) ? ['src' => (string) $image['src'], 'alt' => (string) ($image['alt'] ?? '')] : null,
        ];
    }

    /**
     * @param array<int, mixed> $terms WP_Term objects.
     * @return list<array{id: int, name: string, url: string, count: int}>
     */
    public static function suggestionCategories(array $terms): array
    {
        $categories = [];
        foreach ($terms as $term) {
            if (!is_object($term) || !isset($term->term_id, $term->name)) {
                continue;
            }
            $url = get_term_link($term);
            if (!is_string($url)) {
                continue;
            }
            $categories[] = ['id' => (int) $term->term_id, 'name' => self::plain($term->name), 'url' => $url, 'count' => (int) ($term->count ?? 0)];
        }

        return array_slice($categories, 0, self::SUGGEST_CATEGORIES);
    }

    /** Suggestions are rendered with textContent, so send decoded plain text. */
    private static function plain(mixed $value): string
    {
        return html_entity_decode(wp_strip_all_tags((string) $value), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    }
}
