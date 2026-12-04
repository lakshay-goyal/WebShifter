<?php

declare(strict_types=1);

namespace Agency\AiAbilities;

/**
 * Pure product -> array mapping for the read-only commerce abilities
 * (agency/search-products and agency/get-product).
 *
 * Nothing here calls WordPress or WooCommerce functions directly. Anything that
 * needs WordPress (image URLs, term names, attribute labels) comes in through
 * the $context callables, so the mapping can be tested with plain PHP stubs.
 *
 * Tool policy (ported from the Shopify packages/ai commerceToolPolicy): catalog
 * reads are allowed without approval. Cart, checkout and payment tools are not
 * part of this surface.
 */
final class CommerceAbilities
{
    public const QUERY_MAX = 100;
    public const LIMIT_MIN = 1;
    public const LIMIT_MAX = 20;
    public const LIMIT_DEFAULT = 6;
    public const SHORT_DESCRIPTION_MAX = 300;
    public const DESCRIPTION_MAX = 2000;
    public const VARIATIONS_MAX = 25;

    public static function normalizeQuery(mixed $query): string
    {
        if (!is_scalar($query)) {
            return '';
        }

        $text = self::collapse(strip_tags((string) $query));

        return self::cut($text, self::QUERY_MAX, false);
    }

    public static function normalizeLimit(mixed $limit): int
    {
        if (!is_numeric($limit) || (int) $limit < 1) {
            return self::LIMIT_DEFAULT;
        }

        return min(self::LIMIT_MAX, max(self::LIMIT_MIN, (int) $limit));
    }

    /**
     * HTML (with shortcodes) to trimmed plain text, capped at $max characters.
     */
    public static function plainText(mixed $html, int $max): string
    {
        if (!is_scalar($html)) {
            return '';
        }

        $text = (string) $html;
        $text = preg_replace('#<(script|style)\b[^>]*>.*?</\1>#is', ' ', $text) ?? '';
        $text = preg_replace('/\[\/?[A-Za-z0-9_-]+(?:\s[^\]]*)?\/?\]/', ' ', $text) ?? '';
        $text = preg_replace('#<br\s*/?>|</(p|li|div|h[1-6])>#i', ' ', $text) ?? '';
        $text = html_entity_decode(strip_tags($text), ENT_QUOTES | ENT_HTML5, 'UTF-8');

        return self::cut(self::collapse($text), $max, true);
    }

    /**
     * Published, not password-protected and not hidden from the catalog.
     * The "search" context also drops products set to "Shop only".
     */
    public static function isPublic(mixed $product, string $context = 'any'): bool
    {
        if (!is_object($product) || !method_exists($product, 'get_id') || (int) $product->get_id() < 1) {
            return false;
        }

        if (self::call($product, 'get_type') === 'variation') {
            return false;
        }

        if (self::call($product, 'get_status') !== 'publish') {
            return false;
        }

        if ((string) self::call($product, 'get_post_password', '') !== '') {
            return false;
        }

        $visibility = (string) self::call($product, 'get_catalog_visibility', 'visible');

        if ($visibility === 'hidden') {
            return false;
        }

        return !($context === 'search' && $visibility === 'catalog');
    }

    /**
     * @param array<string, mixed> $context currency, image(int): string
     * @return array<string, mixed>
     */
    public static function summary(object $product, array $context = []): array
    {
        $imageId = (int) self::call($product, 'get_image_id', 0);
        $image = '';

        if ($imageId > 0 && isset($context['image']) && is_callable($context['image'])) {
            $image = (string) ($context['image'])($imageId);
        }

        return [
            'id' => (int) $product->get_id(),
            'name' => self::plainText(self::call($product, 'get_name', ''), 200),
            'url' => (string) self::call($product, 'get_permalink', ''),
            'price' => self::price(self::call($product, 'get_price')),
            'regular_price' => self::price(self::call($product, 'get_regular_price')),
            'sale_price' => self::price(self::call($product, 'get_sale_price')),
            'currency' => (string) ($context['currency'] ?? ''),
            'in_stock' => (bool) self::call($product, 'is_in_stock', false),
            'image' => $image,
            'sku' => (string) self::call($product, 'get_sku', ''),
            'short_description' => self::plainText(self::call($product, 'get_short_description', ''), self::SHORT_DESCRIPTION_MAX),
        ];
    }

    /**
     * @param array<int, object> $variations already-loaded variation products
     * @param array<string, mixed> $context currency, image, category_names(array<int>): array<string>,
     *                                      attribute_label(string): string, attribute_options(object, object): array<string>
     * @return array<string, mixed>
     */
    public static function detail(object $product, array $variations = [], array $context = []): array
    {
        $categoryIds = array_values(array_filter(array_map('intval', (array) self::call($product, 'get_category_ids', [])), static fn (int $id): bool => $id > 0));
        $categories = [];

        if ($categoryIds !== [] && isset($context['category_names']) && is_callable($context['category_names'])) {
            foreach ((array) ($context['category_names'])($categoryIds) as $name) {
                if (is_scalar($name) && trim((string) $name) !== '') {
                    $categories[] = self::plainText($name, 100);
                }
            }
        }

        $stockQuantity = self::call($product, 'get_stock_quantity');
        $mappedVariations = [];

        foreach (array_slice($variations, 0, self::VARIATIONS_MAX) as $variation) {
            if (is_object($variation) && method_exists($variation, 'get_id')) {
                $mappedVariations[] = self::variation($variation, $context);
            }
        }

        $childIds = (array) self::call($product, 'get_children', []);

        return self::summary($product, $context) + [
            'slug' => (string) self::call($product, 'get_slug', ''),
            'type' => (string) self::call($product, 'get_type', 'simple'),
            'description' => self::plainText(self::call($product, 'get_description', ''), self::DESCRIPTION_MAX),
            'on_sale' => (bool) self::call($product, 'is_on_sale', false),
            'stock_status' => (string) self::call($product, 'get_stock_status', ''),
            'stock_quantity' => is_numeric($stockQuantity) ? (int) $stockQuantity : null,
            'average_rating' => round((float) self::call($product, 'get_average_rating', 0), 2),
            'review_count' => (int) self::call($product, 'get_review_count', 0),
            'categories' => array_values(array_unique($categories)),
            'attributes' => self::attributes($product, $context),
            'variation_count' => max(count($childIds), count($variations)),
            'variations' => $mappedVariations,
        ];
    }

    /**
     * @param array<string, mixed> $context
     * @return array{id:int, attributes:array<string, string>, price:?float, in_stock:bool, sku:string}
     */
    public static function variation(object $variation, array $context = []): array
    {
        $attributes = [];

        foreach ((array) self::call($variation, 'get_attributes', []) as $name => $value) {
            if (!is_scalar($value)) {
                continue;
            }

            $label = self::attributeLabel((string) $name, $context);
            $attributes[$label] = (string) $value === '' ? 'any' : self::plainText($value, 100);
        }

        return [
            'id' => (int) $variation->get_id(),
            'attributes' => $attributes,
            'price' => self::price(self::call($variation, 'get_price')),
            'in_stock' => (bool) self::call($variation, 'is_in_stock', false),
            'sku' => (string) self::call($variation, 'get_sku', ''),
        ];
    }

    /**
     * Visible attributes and those used for variations.
     *
     * @param array<string, mixed> $context
     * @return array<int, array{name:string, label:string, options:array<int, string>, variation:bool}>
     */
    public static function attributes(object $product, array $context = []): array
    {
        $out = [];

        foreach ((array) self::call($product, 'get_attributes', []) as $key => $attribute) {
            if (!is_object($attribute)) {
                continue;
            }

            $usedForVariations = (bool) self::call($attribute, 'get_variation', false);

            if (!(bool) self::call($attribute, 'get_visible', true) && !$usedForVariations) {
                continue;
            }

            $name = (string) self::call($attribute, 'get_name', is_string($key) ? $key : '');

            if (isset($context['attribute_options']) && is_callable($context['attribute_options'])) {
                $options = (array) ($context['attribute_options'])($product, $attribute);
            } else {
                $options = (array) self::call($attribute, 'get_options', []);
            }

            $clean = [];

            foreach ($options as $option) {
                if (is_scalar($option) && trim((string) $option) !== '') {
                    $clean[] = self::plainText($option, 100);
                }
            }

            $out[] = [
                'name' => $name,
                'label' => self::attributeLabel($name, $context),
                'options' => array_values(array_unique($clean)),
                'variation' => $usedForVariations,
            ];
        }

        return $out;
    }

    public static function price(mixed $value): ?float
    {
        if (!is_numeric($value)) {
            return null;
        }

        return round((float) $value, 4);
    }

    /**
     * @param array<string, mixed> $context
     */
    private static function attributeLabel(string $name, array $context): string
    {
        $name = (string) preg_replace('/^attribute_/', '', $name);

        if (isset($context['attribute_label']) && is_callable($context['attribute_label'])) {
            $label = trim((string) ($context['attribute_label'])($name));

            if ($label !== '' && $label !== $name) {
                return $label;
            }
        }

        return ucfirst(str_replace(['-', '_'], ' ', (string) preg_replace('/^pa_/', '', $name)));
    }

    private static function call(object $object, string $method, mixed $default = null): mixed
    {
        return method_exists($object, $method) ? $object->{$method}() : $default;
    }

    private static function collapse(string $text): string
    {
        return trim((string) preg_replace('/\s+/u', ' ', $text));
    }

    private static function cut(string $text, int $max, bool $ellipsis): string
    {
        $length = function_exists('mb_strlen') ? mb_strlen($text) : strlen($text);

        if ($length <= $max) {
            return $text;
        }

        $keep = $ellipsis ? max(0, $max - 1) : $max;
        $cut = function_exists('mb_substr') ? mb_substr($text, 0, $keep) : substr($text, 0, $keep);

        return $ellipsis ? rtrim($cut) . '…' : rtrim($cut);
    }
}
