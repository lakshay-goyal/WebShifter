<?php
/**
 * Catalogue reads.
 *
 * One normalised product shape feeds every section, shortcode and REST route.
 * WooCommerce product objects are read through their public API; the fallback
 * keeps the service honest when WooCommerce is temporarily inactive.
 */

declare(strict_types=1);

namespace Agency\Modules\Commerce;

if (!defined('ABSPATH')) {
    exit;
}

final class ProductRepository
{
    /**
     * Query published products.
     *
     * Supported keys: search, category, tag, attribute, min_price, max_price,
     * rating, stock, on_sale, featured, orderby, order, page, per_page,
     * include, exclude.
     *
     * @param array<string, mixed> $args
     * @return array{items:array<int,array<string,mixed>>,total:int,pages:int,page:int,per_page:int}
     */
    public static function query(array $args = []): array
    {
        $perPage = max(1, min(100, (int) ($args['per_page'] ?? Settings::int('catalog_page_size', 12))));
        $page = max(1, (int) ($args['page'] ?? 1));
        [$orderby, $order] = self::mapOrderby((string) ($args['orderby'] ?? 'featured'), (string) ($args['order'] ?? ''));

        if (function_exists('wc_get_products')) {
            $result = self::queryWoo($args, $perPage, $page, $orderby, $order);
            if ($result !== null) {
                return $result;
            }
        }

        return self::queryPosts($args, $perPage, $page, $orderby, $order);
    }

    /**
     * @param array<string, mixed> $args
     * @return array{items:array<int,array<string,mixed>>,total:int,pages:int,page:int,per_page:int}|null
     */
    private static function queryWoo(array $args, int $perPage, int $page, string $orderby, string $order): ?array
    {
        $query = [
            'status' => 'publish',
            'limit' => $perPage,
            'page' => $page,
            'paginate' => true,
            'return' => 'objects',
            'orderby' => $orderby,
            'order' => $order,
        ];

        $search = trim((string) ($args['search'] ?? ''));
        if ($search !== '') {
            // WC_Product_Query accepts s; search is kept for readability and
            // for third-party query filters that inspect the argument.
            $query['s'] = $search;
            $query['search'] = $search;
        }

        $categories = self::stringList($args['category'] ?? []);
        if ($categories !== []) {
            $query['category'] = $categories;
        }

        $tags = self::stringList($args['tag'] ?? []);
        if ($tags !== []) {
            $query['tag'] = $tags;
        }

        if (!empty($args['on_sale'])) {
            $query['on_sale'] = true;
        }
        if (!empty($args['featured'])) {
            $query['featured'] = true;
        }

        $stock = (string) ($args['stock'] ?? '');
        if ($stock === 'in_stock') {
            $query['stock_status'] = 'instock';
        } elseif ($stock === 'out_of_stock') {
            $query['stock_status'] = 'outofstock';
        }

        $include = array_values(array_filter(array_map('absint', (array) ($args['include'] ?? []))));
        if ($include !== []) {
            $query['include'] = $include;
        }
        $exclude = array_values(array_filter(array_map('absint', (array) ($args['exclude'] ?? []))));
        if ($exclude !== []) {
            $query['exclude'] = $exclude;
        }

        $metaQuery = [];
        $minPrice = isset($args['min_price']) && is_numeric($args['min_price']) ? (float) $args['min_price'] : null;
        $maxPrice = isset($args['max_price']) && is_numeric($args['max_price']) ? (float) $args['max_price'] : null;
        if ($minPrice !== null || $maxPrice !== null) {
            $range = [];
            if ($minPrice !== null) {
                $range[] = $minPrice;
            } else {
                $range[] = 0;
            }
            if ($maxPrice !== null) {
                $range[] = $maxPrice;
            } else {
                $range[] = 999999999.99;
            }
            $metaQuery[] = [
                'key' => '_price',
                'value' => $range,
                'compare' => 'BETWEEN',
                'type' => 'NUMERIC',
            ];
        }

        $rating = isset($args['rating']) && is_numeric($args['rating']) ? (float) $args['rating'] : 0.0;
        if ($rating > 0) {
            $metaQuery[] = [
                'key' => '_wc_average_rating',
                'value' => $rating,
                'compare' => '>=',
                'type' => 'NUMERIC',
            ];
        }

        if ($metaQuery !== []) {
            $query['meta_query'] = $metaQuery;
        }

        $taxQuery = [];
        $attributes = is_array($args['attribute'] ?? null) ? $args['attribute'] : [];
        foreach ($attributes as $taxonomy => $terms) {
            $taxonomy = sanitize_key((string) $taxonomy);
            $terms = self::stringList($terms);
            if ($taxonomy === '' || $terms === []) {
                continue;
            }
            $taxQuery[] = [
                'taxonomy' => str_starts_with($taxonomy, 'pa_') ? $taxonomy : 'pa_' . $taxonomy,
                'field' => 'slug',
                'terms' => $terms,
                'operator' => 'IN',
            ];
        }
        if ($taxQuery !== []) {
            $taxQuery['relation'] = 'AND';
            $query['tax_query'] = $taxQuery;
        }

        $result = wc_get_products($query);
        if (!is_object($result) || !isset($result->products)) {
            return null;
        }

        $items = [];
        foreach ((array) $result->products as $product) {
            $items[] = self::normalize($product);
        }

        return [
            'items' => $items,
            'total' => (int) ($result->total ?? count($items)),
            'pages' => (int) ($result->max_num_pages ?? 1),
            'page' => $page,
            'per_page' => $perPage,
        ];
    }

    /**
     * @param array<string, mixed> $args
     * @return array{items:array<int,array<string,mixed>>,total:int,pages:int,page:int,per_page:int}
     */
    private static function queryPosts(array $args, int $perPage, int $page, string $orderby, string $order): array
    {
        $queryArgs = [
            'post_type' => 'product',
            'post_status' => 'publish',
            'posts_per_page' => $perPage,
            'paged' => $page,
            'orderby' => $orderby,
            'order' => $order,
            'fields' => 'ids',
            'ignore_sticky_posts' => true,
        ];

        $search = trim((string) ($args['search'] ?? ''));
        if ($search !== '') {
            $queryArgs['s'] = $search;
        }

        $taxQuery = [];
        foreach (['category' => 'product_cat', 'tag' => 'product_tag'] as $key => $taxonomy) {
            $terms = self::stringList($args[$key] ?? []);
            if ($terms !== []) {
                $taxQuery[] = ['taxonomy' => $taxonomy, 'field' => 'slug', 'terms' => $terms];
            }
        }
        $attributes = is_array($args['attribute'] ?? null) ? $args['attribute'] : [];
        foreach ($attributes as $taxonomy => $terms) {
            $taxonomy = sanitize_key((string) $taxonomy);
            $terms = self::stringList($terms);
            if ($taxonomy === '' || $terms === []) {
                continue;
            }
            $taxQuery[] = [
                'taxonomy' => str_starts_with($taxonomy, 'pa_') ? $taxonomy : 'pa_' . $taxonomy,
                'field' => 'slug',
                'terms' => $terms,
            ];
        }
        if ($taxQuery !== []) {
            $taxQuery['relation'] = 'AND';
            $queryArgs['tax_query'] = $taxQuery;
        }

        $metaQuery = [];
        if (isset($args['min_price']) || isset($args['max_price'])) {
            $min = isset($args['min_price']) && is_numeric($args['min_price']) ? (float) $args['min_price'] : 0.0;
            $max = isset($args['max_price']) && is_numeric($args['max_price']) ? (float) $args['max_price'] : 999999999.99;
            $metaQuery[] = ['key' => '_price', 'value' => [$min, $max], 'compare' => 'BETWEEN', 'type' => 'NUMERIC'];
        }
        $stock = (string) ($args['stock'] ?? '');
        if ($stock === 'in_stock') {
            $metaQuery[] = ['key' => '_stock_status', 'value' => 'instock', 'compare' => '='];
        } elseif ($stock === 'out_of_stock') {
            $metaQuery[] = ['key' => '_stock_status', 'value' => 'outofstock', 'compare' => '='];
        }
        if (!empty($args['on_sale'])) {
            $metaQuery[] = ['key' => '_sale_price', 'value' => '', 'compare' => '!='];
        }
        if (isset($args['rating']) && is_numeric($args['rating']) && (float) $args['rating'] > 0) {
            $metaQuery[] = ['key' => '_wc_average_rating', 'value' => (float) $args['rating'], 'compare' => '>=', 'type' => 'NUMERIC'];
        }
        if ($metaQuery !== []) {
            $metaQuery['relation'] = 'AND';
            $queryArgs['meta_query'] = $metaQuery;
        }

        $include = array_values(array_filter(array_map('absint', (array) ($args['include'] ?? []))));
        if ($include !== []) {
            $queryArgs['post__in'] = $include;
        }
        $exclude = array_values(array_filter(array_map('absint', (array) ($args['exclude'] ?? []))));
        if ($exclude !== []) {
            $queryArgs['post__not_in'] = $exclude;
        }

        $query = new \WP_Query($queryArgs);
        $items = [];
        foreach ((array) $query->posts as $postId) {
            $product = function_exists('wc_get_product') ? wc_get_product((int) $postId) : get_post((int) $postId);
            if (is_object($product)) {
                $items[] = self::normalize($product);
            }
        }

        return [
            'items' => $items,
            'total' => (int) $query->found_posts,
            'pages' => (int) $query->max_num_pages,
            'page' => $page,
            'per_page' => $perPage,
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function find(int $id): ?array
    {
        if ($id <= 0) {
            return null;
        }

        $product = function_exists('wc_get_product') ? wc_get_product($id) : get_post($id);
        if (!is_object($product)) {
            return null;
        }

        if ($product instanceof \WP_Post && $product->post_type !== 'product') {
            return null;
        }

        return self::normalize($product);
    }

    /**
     * Normalise a WooCommerce product or a fallback WP_Post.
     *
     * @return array<string, mixed>
     */
    public static function normalize(mixed $product): array
    {
        if ($product instanceof \WP_Post) {
            return self::normalizePost($product);
        }

        if (!is_object($product) || !method_exists($product, 'get_id')) {
            return [];
        }

        $id = (int) $product->get_id();
        $regular = (float) $product->get_regular_price();
        $sale = (float) $product->get_sale_price();
        $price = (float) $product->get_price();
        $display = function_exists('wc_get_price_to_display') ? (float) wc_get_price_to_display($product) : $price;
        $displayMode = Settings::string('price_display_mode', 'auto');
        if ($displayMode === 'excl') {
            $display = $price;
        } elseif (
            $displayMode === 'incl'
            && function_exists('wc_get_price_including_tax')
            && function_exists('wc_prices_include_tax')
            && !wc_prices_include_tax()
        ) {
            $display = (float) wc_get_price_including_tax($product, ['qty' => 1, 'price' => $price]);
        }
        $onSale = method_exists($product, 'is_on_sale') && $product->is_on_sale();
        $inStock = method_exists($product, 'is_in_stock') ? (bool) $product->is_in_stock() : true;
        $stockQuantity = method_exists($product, 'get_stock_quantity') ? $product->get_stock_quantity() : null;
        $lowStockThreshold = Settings::int('low_stock_threshold', 3);

        $imageId = method_exists($product, 'get_image_id') ? (int) $product->get_image_id() : 0;
        $image = $imageId > 0 ? self::attachment($imageId, 'woocommerce_thumbnail') : null;

        $gallery = [];
        if (method_exists($product, 'get_gallery_image_ids')) {
            foreach (array_slice((array) $product->get_gallery_image_ids(), 0, 8) as $galleryId) {
                $entry = self::attachment((int) $galleryId, 'woocommerce_single');
                if ($entry !== null) {
                    $gallery[] = $entry;
                }
            }
        }

        $categories = [];
        if (function_exists('wp_get_post_terms')) {
            foreach ((array) wp_get_post_terms($id, 'product_cat') as $term) {
                if (!($term instanceof \WP_Term)) {
                    continue;
                }
                $categories[] = [
                    'id' => (int) $term->term_id,
                    'name' => (string) $term->name,
                    'slug' => (string) $term->slug,
                    'url' => self::termUrl($term),
                ];
            }
        }

        $tags = [];
        if (function_exists('wp_get_post_terms')) {
            foreach ((array) wp_get_post_terms($id, 'product_tag') as $term) {
                if (!($term instanceof \WP_Term)) {
                    continue;
                }
                $tags[] = ['id' => (int) $term->term_id, 'name' => (string) $term->name, 'slug' => (string) $term->slug];
            }
        }

        $attributes = [];
        if (method_exists($product, 'get_attributes')) {
            foreach ((array) $product->get_attributes() as $attribute) {
                if (!is_object($attribute) || !method_exists($attribute, 'get_visible') || !$attribute->get_visible()) {
                    continue;
                }
                $name = (string) $attribute->get_name();
                $options = [];
                if (method_exists($attribute, 'is_taxonomy') && $attribute->is_taxonomy()) {
                    $terms = function_exists('wc_get_product_terms') ? wc_get_product_terms($id, $name, ['fields' => 'names']) : [];
                    $options = array_values(array_map('strval', (array) $terms));
                } elseif (method_exists($attribute, 'get_options')) {
                    $options = array_values(array_map('strval', (array) $attribute->get_options()));
                }
                $attributes[] = [
                    'name' => $name,
                    'label' => function_exists('wc_attribute_label') ? (string) wc_attribute_label($name, $product) : $name,
                    'options' => $options,
                    'variation' => method_exists($attribute, 'get_variation') ? (bool) $attribute->get_variation() : false,
                ];
            }
        }

        $variations = [];
        if (method_exists($product, 'get_children') && $product->get_type() === 'variable') {
            foreach (array_slice((array) $product->get_children(), 0, 30) as $variationId) {
                $variation = function_exists('wc_get_product') ? wc_get_product((int) $variationId) : null;
                if (!is_object($variation)) {
                    continue;
                }
                $variations[] = [
                    'id' => (int) $variation->get_id(),
                    'price' => (float) $variation->get_price(),
                    'regular_price' => (float) $variation->get_regular_price(),
                    'sale_price' => (float) $variation->get_sale_price(),
                    'in_stock' => method_exists($variation, 'is_in_stock') ? (bool) $variation->is_in_stock() : true,
                    'attributes' => method_exists($variation, 'get_variation_attributes') ? (array) $variation->get_variation_attributes() : [],
                ];
            }
        }

        $ratingCounts = [];
        if (method_exists($product, 'get_rating_counts')) {
            foreach ((array) $product->get_rating_counts() as $stars => $count) {
                $ratingCounts[(int) $stars] = (int) $count;
            }
        }

        $badge = self::badge($onSale, $regular, $price, $inStock, $stockQuantity, $lowStockThreshold);

        return [
            'id' => $id,
            'name' => (string) $product->get_name(),
            'slug' => (string) $product->get_slug(),
            'type' => (string) $product->get_type(),
            'sku' => (string) $product->get_sku(),
            'url' => (string) $product->get_permalink(),
            'description' => (string) $product->get_description(),
            'short_description' => (string) $product->get_short_description(),
            'price' => $price,
            'display_price' => $display,
            'regular_price' => $regular,
            'sale_price' => $sale,
            'price_html' => (string) $product->get_price_html(),
            'price_formatted' => Money::format($display),
            'regular_formatted' => $regular > 0 ? Money::format($regular) : '',
            'sale_formatted' => $sale > 0 ? Money::format($sale) : '',
            'discount_label' => $onSale ? Money::discountLabel($regular, $price) : '',
            'currency' => Settings::currency(),
            'on_sale' => $onSale,
            'in_stock' => $inStock,
            'stock_quantity' => is_numeric($stockQuantity) ? (int) $stockQuantity : null,
            'stock_status' => method_exists($product, 'get_stock_status') ? (string) $product->get_stock_status() : ($inStock ? 'instock' : 'outofstock'),
            'low_stock' => $lowStockThreshold > 0 && is_numeric($stockQuantity) && (int) $stockQuantity > 0 && (int) $stockQuantity <= $lowStockThreshold,
            'rating' => method_exists($product, 'get_average_rating') ? (float) $product->get_average_rating() : 0.0,
            'review_count' => method_exists($product, 'get_review_count') ? (int) $product->get_review_count() : 0,
            'rating_counts' => $ratingCounts,
            'image' => $image,
            'gallery' => $gallery,
            'categories' => $categories,
            'tags' => $tags,
            'attributes' => $attributes,
            'variations' => $variations,
            'badge' => $badge,
            'delivery' => self::deliveryNote(),
            'add_to_cart' => [
                'url' => method_exists($product, 'add_to_cart_url') ? (string) $product->add_to_cart_url() : '',
                'text' => method_exists($product, 'add_to_cart_text') ? (string) $product->add_to_cart_text() : __('Add to cart', 'agency-commerce'),
                'description' => method_exists($product, 'add_to_cart_description') ? (string) $product->add_to_cart_description() : '',
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private static function normalizePost(\WP_Post $post): array
    {
        $price = (float) get_post_meta($post->ID, '_price', true);
        $regular = (float) get_post_meta($post->ID, '_regular_price', true);
        $sale = (float) get_post_meta($post->ID, '_sale_price', true);
        $onSale = $sale > 0 && $regular > $sale;
        $stockStatus = (string) get_post_meta($post->ID, '_stock_status', true);
        $inStock = $stockStatus !== 'outofstock';
        $imageId = (int) get_post_thumbnail_id($post->ID);
        $image = $imageId > 0 ? self::attachment($imageId, 'large') : null;

        return [
            'id' => (int) $post->ID,
            'name' => (string) get_the_title($post),
            'slug' => (string) $post->post_name,
            'type' => 'simple',
            'sku' => (string) get_post_meta($post->ID, '_sku', true),
            'url' => (string) get_permalink($post),
            'description' => (string) $post->post_content,
            'short_description' => (string) $post->post_excerpt,
            'price' => $price,
            'display_price' => $price,
            'regular_price' => $regular,
            'sale_price' => $sale,
            'price_html' => '',
            'price_formatted' => Money::format($price),
            'regular_formatted' => $regular > 0 ? Money::format($regular) : '',
            'sale_formatted' => $sale > 0 ? Money::format($sale) : '',
            'discount_label' => $onSale ? Money::discountLabel($regular, $price) : '',
            'currency' => Settings::currency(),
            'on_sale' => $onSale,
            'in_stock' => $inStock,
            'stock_quantity' => (int) get_post_meta($post->ID, '_stock', true),
            'stock_status' => $stockStatus !== '' ? $stockStatus : ($inStock ? 'instock' : 'outofstock'),
            'low_stock' => false,
            'rating' => (float) get_post_meta($post->ID, '_wc_average_rating', true),
            'review_count' => (int) get_post_meta($post->ID, '_wc_review_count', true),
            'rating_counts' => [],
            'image' => $image,
            'gallery' => [],
            'categories' => [],
            'tags' => [],
            'attributes' => [],
            'variations' => [],
            'badge' => self::badge($onSale, $regular, $price, $inStock, null, Settings::int('low_stock_threshold', 3)),
            'delivery' => self::deliveryNote(),
            'add_to_cart' => [
                'url' => function_exists('add_query_arg') ? add_query_arg('add-to-cart', $post->ID, get_permalink($post)) : get_permalink($post),
                'text' => __('Add to cart', 'agency-commerce'),
                'description' => '',
            ],
        ];
    }

    /**
     * @return array{src:string,alt:string,width:int,height:int}|null
     */
    private static function attachment(int $id, string $size): ?array
    {
        if ($id <= 0 || !function_exists('wp_get_attachment_image_src')) {
            return null;
        }

        $src = wp_get_attachment_image_src($id, $size);
        if (!is_array($src) || !isset($src[0])) {
            return null;
        }

        return [
            'src' => (string) $src[0],
            'alt' => (string) get_post_meta($id, '_wp_attachment_image_alt', true),
            'width' => (int) ($src[1] ?? 0),
            'height' => (int) ($src[2] ?? 0),
        ];
    }

    /**
     * @return array{label:string,tone:string}|null
     */
    private static function badge(bool $onSale, float $regular, float $price, bool $inStock, mixed $stockQuantity, int $lowStockThreshold): ?array
    {
        if (!$inStock) {
            return ['label' => __('Sold out', 'agency-commerce'), 'tone' => 'neutral'];
        }

        if ($onSale && $regular > $price) {
            $label = Money::discountLabel($regular, $price);
            if ($label !== '') {
                return ['label' => $label, 'tone' => 'sale'];
            }
        }

        if ($lowStockThreshold > 0 && is_numeric($stockQuantity)) {
            $quantity = (int) $stockQuantity;
            if ($quantity > 0 && $quantity <= $lowStockThreshold) {
                return [
                    'label' => sprintf(
                        /* translators: %d: remaining stock quantity. */
                        _n('Only %d left', 'Only %d left', $quantity, 'agency-commerce'),
                        $quantity
                    ),
                    'tone' => 'warning',
                ];
            }
        }

        return null;
    }

    public static function deliveryNote(): string
    {
        $template = Settings::string('delivery_note', '');
        if ($template === '') {
            return '';
        }

        $threshold = Settings::float('free_shipping_threshold', 0);
        if (str_contains($template, '{threshold}') && $threshold <= 0) {
            return '';
        }

        return Settings::interpolate($template, [
            'threshold' => $threshold > 0 ? Money::format($threshold) : '',
        ]);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function related(int $id, int $limit = 4): array
    {
        $limit = max(1, min(24, $limit));

        if (function_exists('wc_get_related_products')) {
            $ids = array_values(array_filter(array_map('absint', (array) wc_get_related_products($id, $limit))));
            if ($ids !== []) {
                $result = self::query(['include' => $ids, 'per_page' => $limit, 'orderby' => 'include']);
                return $result['items'];
            }
        }

        $product = self::find($id);
        $categories = array_map(static fn (array $term): string => (string) $term['slug'], (array) ($product['categories'] ?? []));
        $result = self::query([
            'category' => $categories,
            'exclude' => [$id],
            'per_page' => $limit,
            'orderby' => 'newest',
        ]);

        return $result['items'];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function search(string $term, int $limit = 8): array
    {
        $term = trim($term);
        if ($term === '') {
            return [];
        }

        return self::query(['search' => $term, 'per_page' => $limit])['items'];
    }

    /**
     * @return array<int, array{value:string,label:string}>
     */
    public static function sortOptions(): array
    {
        $options = [
            ['value' => 'featured', 'label' => __('Featured', 'agency-commerce')],
            ['value' => 'newest', 'label' => __('Newest', 'agency-commerce')],
            ['value' => 'price-asc', 'label' => __('Price: low to high', 'agency-commerce')],
            ['value' => 'price-desc', 'label' => __('Price: high to low', 'agency-commerce')],
            ['value' => 'rating', 'label' => __('Top rated', 'agency-commerce')],
            ['value' => 'popularity', 'label' => __('Best selling', 'agency-commerce')],
        ];

        return (array) apply_filters('agency_commerce_sort_options', $options);
    }

    /**
     * @return array{0:string,1:string}
     */
    public static function mapOrderby(string $key, string $explicitOrder = ''): array
    {
        [$orderby, $defaultOrder] = match ($key) {
            'newest', 'date' => ['date', 'DESC'],
            'price', 'price-asc' => ['price', 'ASC'],
            'price-desc' => ['price', 'DESC'],
            'rating' => ['rating', 'DESC'],
            'popularity' => ['popularity', 'DESC'],
            'title' => ['title', 'ASC'],
            'include' => ['include', 'ASC'],
            'rand' => ['rand', 'ASC'],
            default => ['menu_order', 'ASC'],
        };

        $order = strtoupper($explicitOrder) === 'DESC' ? 'DESC' : ($explicitOrder !== '' ? 'ASC' : $defaultOrder);

        return [$orderby, $order];
    }

    /**
     * Filter groups exposed by the product-filters section.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function filters(): array
    {
        $enabled = array_values(array_filter(array_map('strval', Settings::array('catalog_filters', []))));
        $groups = [];

        foreach ($enabled as $group) {
            if ($group === 'category') {
                $options = [];
                foreach (self::categoryTree(2) as $category) {
                    $options[] = [
                        'label' => $category['name'],
                        'value' => $category['slug'],
                        'count' => $category['count'],
                        'depth' => $category['depth'],
                    ];
                }
                if ($options !== []) {
                    $groups[] = [
                        'id' => 'category',
                        'label' => __('Category', 'agency-commerce'),
                        'type' => 'checkbox',
                        'name' => 'category',
                        'options' => $options,
                    ];
                }
            }

            if ($group === 'price') {
                $bounds = self::priceBounds();
                if ($bounds['max'] > 0) {
                    $groups[] = [
                        'id' => 'price',
                        'label' => __('Price', 'agency-commerce'),
                        'type' => 'range',
                        'name' => 'price',
                        'min' => $bounds['min'],
                        'max' => $bounds['max'],
                        'step' => 1,
                        'minLabel' => Money::format($bounds['min']),
                        'maxLabel' => Money::format($bounds['max']),
                    ];
                }
            }

            if ($group === 'rating') {
                $counts = self::ratingCounts();
                $options = [];
                foreach ([4, 3, 2, 1] as $stars) {
                    $count = 0;
                    for ($index = $stars; $index <= 5; $index++) {
                        $count += (int) ($counts[$index] ?? 0);
                    }
                    if ($count <= 0) {
                        continue;
                    }
                    $options[] = [
                        'label' => sprintf(
                            /* translators: %d: star rating. */
                            _n('%d star & up', '%d stars & up', $stars, 'agency-commerce'),
                            $stars
                        ),
                        'value' => (string) $stars,
                        'count' => $count,
                    ];
                }
                if ($options !== []) {
                    $groups[] = [
                        'id' => 'rating',
                        'label' => __('Rating', 'agency-commerce'),
                        'type' => 'rating',
                        'name' => 'rating',
                        'options' => $options,
                    ];
                }
            }

            if ($group === 'stock') {
                $counts = self::stockCounts();
                $options = [];
                if (($counts['in_stock'] ?? 0) > 0) {
                    $options[] = ['label' => __('In stock', 'agency-commerce'), 'value' => 'in_stock', 'count' => (int) $counts['in_stock']];
                }
                if (($counts['out_of_stock'] ?? 0) > 0) {
                    $options[] = ['label' => __('Out of stock', 'agency-commerce'), 'value' => 'out_of_stock', 'count' => (int) $counts['out_of_stock']];
                }
                if (($counts['on_sale'] ?? 0) > 0) {
                    $options[] = ['label' => __('On sale', 'agency-commerce'), 'value' => 'on_sale', 'count' => (int) $counts['on_sale']];
                }
                if ($options !== []) {
                    $groups[] = [
                        'id' => 'stock',
                        'label' => __('Availability', 'agency-commerce'),
                        'type' => 'checkbox',
                        'name' => 'stock',
                        'options' => $options,
                    ];
                }
            }

            if ($group === 'attribute') {
                foreach (self::attributeGroups() as $attribute) {
                    $groups[] = $attribute;
                }
            }
        }

        return (array) apply_filters('agency_commerce_filter_groups', $groups);
    }

    /**
     * @return array{min:float,max:float}
     */
    public static function priceBounds(): array
    {
        global $wpdb;

        if (!isset($wpdb) || !is_object($wpdb)) {
            return ['min' => 0.0, 'max' => 0.0];
        }

        $row = $wpdb->get_row(
            "SELECT MIN(CAST(pm.meta_value AS DECIMAL(18,4))) AS min_price, MAX(CAST(pm.meta_value AS DECIMAL(18,4))) AS max_price
             FROM {$wpdb->postmeta} pm
             INNER JOIN {$wpdb->posts} p ON p.ID = pm.post_id
             WHERE pm.meta_key = '_price'
               AND p.post_type = 'product'
               AND p.post_status = 'publish'"
        );

        return [
            'min' => is_object($row) ? (float) $row->min_price : 0.0,
            'max' => is_object($row) ? (float) $row->max_price : 0.0,
        ];
    }

    /**
     * @return array<int, int>
     */
    public static function ratingCounts(): array
    {
        global $wpdb;

        $counts = [1 => 0, 2 => 0, 3 => 0, 4 => 0, 5 => 0];
        if (!isset($wpdb) || !is_object($wpdb)) {
            return $counts;
        }

        $rows = $wpdb->get_results(
            "SELECT FLOOR(CAST(pm.meta_value AS DECIMAL(4,2))) AS stars, COUNT(*) AS total
             FROM {$wpdb->postmeta} pm
             INNER JOIN {$wpdb->posts} p ON p.ID = pm.post_id
             WHERE pm.meta_key = '_wc_average_rating'
               AND p.post_type = 'product'
               AND p.post_status = 'publish'
             GROUP BY stars"
        );

        foreach ((array) $rows as $row) {
            $stars = (int) ($row->stars ?? 0);
            if ($stars >= 1 && $stars <= 5) {
                $counts[$stars] = (int) ($row->total ?? 0);
            }
        }

        return $counts;
    }

    /**
     * @return array{in_stock:int,out_of_stock:int,on_sale:int}
     */
    public static function stockCounts(): array
    {
        global $wpdb;

        $counts = ['in_stock' => 0, 'out_of_stock' => 0, 'on_sale' => 0];
        if (!isset($wpdb) || !is_object($wpdb)) {
            return $counts;
        }

        $rows = $wpdb->get_results(
            "SELECT pm.meta_value AS status, COUNT(*) AS total
             FROM {$wpdb->postmeta} pm
             INNER JOIN {$wpdb->posts} p ON p.ID = pm.post_id
             WHERE pm.meta_key = '_stock_status'
               AND p.post_type = 'product'
               AND p.post_status = 'publish'
             GROUP BY pm.meta_value"
        );

        foreach ((array) $rows as $row) {
            $status = (string) ($row->status ?? '');
            if ($status === 'instock') {
                $counts['in_stock'] = (int) ($row->total ?? 0);
            } elseif ($status === 'outofstock') {
                $counts['out_of_stock'] = (int) ($row->total ?? 0);
            }
        }

        if (function_exists('wc_get_products')) {
            $onSale = wc_get_products(['status' => 'publish', 'on_sale' => true, 'limit' => -1, 'return' => 'ids']);
            $counts['on_sale'] = is_array($onSale) ? count($onSale) : 0;
        }

        return $counts;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function attributeGroups(): array
    {
        $groups = [];
        $taxonomies = function_exists('wc_get_attribute_taxonomies') ? (array) wc_get_attribute_taxonomies() : [];

        foreach ($taxonomies as $taxonomy) {
            $name = isset($taxonomy->attribute_name) ? sanitize_key((string) $taxonomy->attribute_name) : '';
            if ($name === '') {
                continue;
            }

            $terms = get_terms([
                'taxonomy' => 'pa_' . $name,
                'hide_empty' => true,
            ]);
            if (!is_array($terms) || $terms === []) {
                continue;
            }

            $options = [];
            foreach ($terms as $term) {
                if (!($term instanceof \WP_Term)) {
                    continue;
                }
                $options[] = [
                    'label' => (string) $term->name,
                    'value' => (string) $term->slug,
                    'count' => (int) $term->count,
                ];
            }

            $groups[] = [
                'id' => 'attribute_' . $name,
                'label' => isset($taxonomy->attribute_label) && (string) $taxonomy->attribute_label !== ''
                    ? (string) $taxonomy->attribute_label
                    : ucfirst($name),
                'type' => 'checkbox',
                'name' => 'pa_' . $name,
                'options' => $options,
            ];
        }

        return $groups;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function categoryTree(int $depth = 2, int $parent = 0, int $currentDepth = 0): array
    {
        if (!function_exists('get_terms')) {
            return [];
        }

        $terms = get_terms([
            'taxonomy' => 'product_cat',
            'hide_empty' => false,
            'parent' => $parent,
        ]);
        if (!is_array($terms)) {
            return [];
        }

        $tree = [];
        foreach ($terms as $term) {
            if (!($term instanceof \WP_Term)) {
                continue;
            }

            $imageId = (int) get_term_meta($term->term_id, 'thumbnail_id', true);
            $image = $imageId > 0 ? self::attachment($imageId, 'woocommerce_thumbnail') : null;

            $entry = [
                'id' => (int) $term->term_id,
                'name' => (string) $term->name,
                'slug' => (string) $term->slug,
                'url' => self::termUrl($term),
                'count' => (int) $term->count,
                'depth' => $currentDepth,
                'image' => $image,
                'description' => (string) $term->description,
                'children' => [],
            ];

            if ($currentDepth + 1 < $depth) {
                $entry['children'] = self::categoryTree($depth, (int) $term->term_id, $currentDepth + 1);
            }

            $tree[] = $entry;
        }

        return $tree;
    }

    private static function termUrl(\WP_Term $term): string
    {
        if (!function_exists('get_term_link')) {
            return '';
        }

        $url = get_term_link($term);

        return is_string($url) ? $url : '';
    }

    /**
     * @return array<int, string>
     */
    private static function stringList(mixed $value): array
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
            $entry = sanitize_title((string) $entry);
            if ($entry !== '') {
                $list[] = $entry;
            }
        }

        return array_values(array_unique($list));
    }
}
