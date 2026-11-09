<?php
/**
 * Catalogue filter request handling.
 *
 * The filter service turns a query string into a validated product query and
 * back into removable chips and URLs. It never trusts request input and never
 * invents taxonomy names: groups come from ProductRepository.
 */

declare(strict_types=1);

namespace Agency\Modules\Commerce;

if (!defined('ABSPATH')) {
    exit;
}

final class Filters
{
    /**
     * @param array<string, mixed>|null $query
     * @return array<string, mixed>
     */
    public static function fromRequest(?array $query = null): array
    {
        $query ??= $_GET;

        $search = isset($query['s']) && is_scalar($query['s']) ? sanitize_text_field(wp_unslash((string) $query['s'])) : '';
        $category = self::listValue($query['category'] ?? $query['product_cat'] ?? []);
        $tag = self::listValue($query['tag'] ?? $query['product_tag'] ?? []);
        $rating = isset($query['rating']) && is_numeric($query['rating']) ? (float) $query['rating'] : null;
        $minPrice = isset($query['min_price']) && is_numeric($query['min_price']) ? (float) $query['min_price'] : null;
        $maxPrice = isset($query['max_price']) && is_numeric($query['max_price']) ? (float) $query['max_price'] : null;
        $stock = '';
        $onSale = !empty($query['on_sale']);
        $stockRaw = $query['stock'] ?? [];
        if (is_string($stockRaw)) {
            $stockRaw = preg_split('/[,|]/', $stockRaw) ?: [];
        }
        if (is_array($stockRaw)) {
            foreach ($stockRaw as $stockValue) {
                if (!is_scalar($stockValue)) {
                    continue;
                }
                $stockValue = str_replace('-', '_', sanitize_key((string) $stockValue));
                if (in_array($stockValue, ['in_stock', 'out_of_stock'], true)) {
                    $stock = $stockValue;
                } elseif ($stockValue === 'on_sale') {
                    $onSale = true;
                }
            }
        }
        $page = isset($query['paged']) && is_numeric($query['paged']) ? max(1, (int) $query['paged']) : 1;
        $orderby = isset($query['orderby']) && is_scalar($query['orderby']) ? sanitize_key((string) $query['orderby']) : 'featured';

        $attribute = [];
        foreach ($query as $key => $value) {
            if (!is_string($key) || !str_starts_with($key, 'pa_')) {
                continue;
            }
            $taxonomy = sanitize_key($key);
            $terms = self::listValue($value);
            if ($taxonomy !== '' && $terms !== []) {
                $attribute[$taxonomy] = $terms;
            }
        }

        if ($stock === 'on_sale') {
            $onSale = true;
            $stock = '';
        }

        return [
            'search' => $search,
            'category' => $category,
            'tag' => $tag,
            'min_price' => $minPrice,
            'max_price' => $maxPrice,
            'rating' => $rating,
            'stock' => in_array($stock, ['in_stock', 'out_of_stock'], true) ? $stock : '',
            'on_sale' => $onSale,
            'attribute' => $attribute,
            'orderby' => $orderby,
            'page' => $page,
        ];
    }

    /**
     * @param array<string, mixed> $filters
     * @return array<string, mixed>
     */
    public static function queryArgs(array $filters): array
    {
        return [
            'search' => (string) ($filters['search'] ?? ''),
            'category' => (array) ($filters['category'] ?? []),
            'tag' => (array) ($filters['tag'] ?? []),
            'min_price' => $filters['min_price'] ?? null,
            'max_price' => $filters['max_price'] ?? null,
            'rating' => $filters['rating'] ?? null,
            'stock' => (string) ($filters['stock'] ?? ''),
            'on_sale' => (bool) ($filters['on_sale'] ?? false),
            'attribute' => (array) ($filters['attribute'] ?? []),
            'orderby' => (string) ($filters['orderby'] ?? 'featured'),
            'page' => (int) ($filters['page'] ?? 1),
            'per_page' => Settings::int('catalog_page_size', 12),
        ];
    }

    /**
     * @param array<string, mixed> $filters
     * @return array<int, array{key:string,label:string,value:string,removeUrl:string}>
     */
    public static function active(array $filters): array
    {
        $active = [];

        if (($filters['search'] ?? '') !== '') {
            $active[] = self::chip('s', __('Search', 'agency-commerce'), (string) $filters['search'], self::url(['s' => null]));
        }

        foreach ((array) ($filters['category'] ?? []) as $slug) {
            $term = get_term_by('slug', (string) $slug, 'product_cat');
            $label = $term instanceof \WP_Term ? (string) $term->name : (string) $slug;
            $active[] = self::chip('category', $label, (string) $slug, self::url(['category' => self::without((array) $filters['category'], (string) $slug)]));
        }

        foreach ((array) ($filters['tag'] ?? []) as $slug) {
            $term = get_term_by('slug', (string) $slug, 'product_tag');
            $label = $term instanceof \WP_Term ? (string) $term->name : (string) $slug;
            $active[] = self::chip('tag', $label, (string) $slug, self::url(['tag' => self::without((array) $filters['tag'], (string) $slug)]));
        }

        if (isset($filters['min_price']) || isset($filters['max_price'])) {
            $min = $filters['min_price'] ?? null;
            $max = $filters['max_price'] ?? null;
            $label = sprintf(
                /* translators: 1: minimum price, 2: maximum price. */
                __('Price: %1$s – %2$s', 'agency-commerce'),
                $min !== null ? Money::format((float) $min) : __('Any', 'agency-commerce'),
                $max !== null ? Money::format((float) $max) : __('Any', 'agency-commerce')
            );
            $active[] = self::chip('price', $label, '', self::url(['min_price' => null, 'max_price' => null]));
        }

        if (isset($filters['rating']) && $filters['rating'] !== null) {
            $rating = (int) $filters['rating'];
            $active[] = self::chip(
                'rating',
                sprintf(
                    /* translators: %d: star rating. */
                    _n('%d star & up', '%d stars & up', $rating, 'agency-commerce'),
                    $rating
                ),
                (string) $rating,
                self::url(['rating' => null])
            );
        }

        if (($filters['stock'] ?? '') !== '') {
            $label = $filters['stock'] === 'in_stock' ? __('In stock', 'agency-commerce') : __('Out of stock', 'agency-commerce');
            $active[] = self::chip('stock', $label, (string) $filters['stock'], self::url(['stock' => null]));
        }

        if (!empty($filters['on_sale'])) {
            $active[] = self::chip('on_sale', __('On sale', 'agency-commerce'), '1', self::url(['on_sale' => null]));
        }

        foreach ((array) ($filters['attribute'] ?? []) as $taxonomy => $terms) {
            $taxonomy = sanitize_key((string) $taxonomy);
            $attributeLabel = function_exists('wc_attribute_label') ? (string) wc_attribute_label($taxonomy) : $taxonomy;
            foreach ((array) $terms as $slug) {
                $term = get_term_by('slug', (string) $slug, $taxonomy);
                $label = $term instanceof \WP_Term ? (string) $term->name : (string) $slug;
                $remaining = self::without((array) $terms, (string) $slug);
                $next = (array) ($filters['attribute'] ?? []);
                if ($remaining === []) {
                    unset($next[$taxonomy]);
                } else {
                    $next[$taxonomy] = $remaining;
                }
                $active[] = self::chip($taxonomy, $attributeLabel . ': ' . $label, (string) $slug, self::url(['attribute' => $next]));
            }
        }

        return $active;
    }

    /**
     * @return array{key:string,label:string,value:string,removeUrl:string}
     */
    private static function chip(string $key, string $label, string $value, string $removeUrl): array
    {
        return ['key' => $key, 'label' => $label, 'value' => $value, 'removeUrl' => $removeUrl];
    }

    /**
     * @param array<int, string> $values
     * @return array<int, string>
     */
    private static function without(array $values, string $value): array
    {
        return array_values(array_filter($values, static fn ($entry): bool => (string) $entry !== $value));
    }

    public static function resultLabel(int $total): string
    {
        return sprintf(
            /* translators: %s: number of products. */
            _n('%s product', '%s products', $total, 'agency-commerce'),
            number_format_i18n($total)
        );
    }

    /**
     * @return array<int, array{value:string,label:string}>
     */
    public static function sortOptions(): array
    {
        return ProductRepository::sortOptions();
    }

    /**
     * Build or replace query arguments on the current archive URL.
     *
     * @param array<string, mixed> $overrides
     * @return string
     */
    public static function url(array $overrides = []): string
    {
        $current = function_exists('get_pagenum_link') ? get_pagenum_link(1) : '/';
        $url = remove_query_arg(['paged'], $current);

        foreach ($overrides as $key => $value) {
            if ($value === null || $value === '' || $value === []) {
                $url = remove_query_arg((string) $key, $url);
                continue;
            }
            $url = add_query_arg((string) $key, is_array($value) ? array_values($value) : $value, $url);
        }

        return $url;
    }

    public static function resetUrl(): string
    {
        $current = function_exists('get_pagenum_link') ? get_pagenum_link(1) : '/';

        return strtok($current, '?') ?: $current;
    }

    /**
     * @param mixed $value
     * @return array<int, string>
     */
    private static function listValue(mixed $value): array
    {
        if (is_string($value)) {
            $value = preg_split('/[,|]/', $value) ?: [];
        }
        if (!is_array($value)) {
            return [];
        }

        $list = [];
        foreach ($value as $entry) {
            if (!is_scalar($entry)) {
                continue;
            }
            $slug = sanitize_title((string) $entry);
            if ($slug !== '') {
                $list[] = $slug;
            }
        }

        return array_values(array_unique($list));
    }
}
