<?php
/** Shared PHP/editor contracts for live, reusable storefront sections. */
declare(strict_types=1);
if (!defined('ABSPATH')) { exit; }

function agency_storefront_contracts(): array {
    $field = static fn (string $type, string $label, array $extra = []): array => ['type' => $type, 'label' => $label] + $extra;
    $title = $field('string', __('Heading', 'agency-block-theme'));
    $limit = $field('integer', __('Item limit', 'agency-block-theme'), ['minimum' => 1, 'maximum' => 24]);
    $product = $field('integer', __('Product ID (0 uses current product)', 'agency-block-theme'), ['minimum' => 0]);
    $columns = $field('integer', __('Desktop columns', 'agency-block-theme'), ['minimum' => 1, 'maximum' => 4]);
    $contracts = [];
    $aliases = ['value-props' => 'feature-grid', 'trust-badges' => 'trust-signals', 'testimonials' => 'testimonial', 'product-accordion' => 'faq'];
    foreach (agency_storefront_sections() as $id => $label) {
        $attributes = [];
        if (class_exists('Agency\\Modules\\Components\\Registry')) {
            $manifest = \Agency\Modules\Components\Registry::get($aliases[$id] ?? $id);
            if ($manifest) {
                $attributes = \Agency\Modules\Components\Registry::attributes($manifest);
                foreach (array_merge($manifest['props'], $manifest['slots']) as $entry) {
                    $attributes[$entry['name']]['label'] = $entry['label'] === 'Content' ? ucfirst($entry['name']) : $entry['label'];
                    if (isset($entry['format'])) { $attributes[$entry['name']]['format'] = $entry['format']; }
                }
                if (isset($attributes['items'])) { $attributes['items']['default'] = []; }
            }
        }
        $contracts[$id] = ['title' => $label, 'attributes' => $attributes];
    }
    $custom = [
        'home' => ['title' => $title, 'limit' => $limit],
        'header' => [
            'navigationId' => $field('integer', __('Navigation menu', 'agency-block-theme'), ['minimum' => 0, 'format' => 'navigation']),
            'searchPlaceholder' => $field('string', __('Search label', 'agency-block-theme')),
        ],
        'hero' => [
            'title' => $title, 'description' => $field('string', __('Description (empty uses collection)', 'agency-block-theme')),
            'image' => $field('string', __('Hero image URL', 'agency-block-theme'), ['format' => 'image']),
            'imageAlt' => $field('string', __('Image description', 'agency-block-theme')),
            'collection' => $field('string', __('Collection slug (empty uses first collection)', 'agency-block-theme')),
            'actionLabel' => $field('string', __('Button label', 'agency-block-theme')),
            'actionUrl' => $field('string', __('Button URL', 'agency-block-theme'), ['format' => 'url']),
            'variant' => $field('string', __('Layout', 'agency-block-theme'), ['enum' => ['auto', 'minimal', 'overlay', 'split', 'centered', 'compact']]),
            'tone' => $field('string', __('Tone', 'agency-block-theme'), ['enum' => ['transparent', 'surface', 'muted', 'brand', 'soft', 'contrast']]),
            'align' => $field('string', __('Alignment', 'agency-block-theme'), ['enum' => ['start', 'center']]),
            'mediaPosition' => $field('string', __('Media position', 'agency-block-theme'), ['enum' => ['start', 'end']]),
            'eyebrow' => $field('string', __('Eyebrow', 'agency-block-theme')),
            'secondaryActionLabel' => $field('string', __('Secondary button label', 'agency-block-theme')),
            'secondaryActionUrl' => $field('string', __('Secondary button URL', 'agency-block-theme'), ['format' => 'url']),
        ],
        'product-grid' => [
            'title' => $title, 'description' => $field('string', __('Description', 'agency-block-theme')), 'limit' => $limit, 'columns' => $columns,
            'variant' => $field('string', __('Layout', 'agency-block-theme'), ['enum' => ['grid', 'list', 'rail', 'carousel']]),
            'loading' => $field('boolean', __('Show loading placeholders', 'agency-block-theme')),
            'errorMessage' => $field('string', __('Request error message', 'agency-block-theme')),
            'category' => $field('string', __('Category slugs (comma separated)', 'agency-block-theme')),
            'tag' => $field('string', __('Tag slugs (comma separated)', 'agency-block-theme')),
            'include' => $field('array', __('Product IDs in display order', 'agency-block-theme')),
            'orderby' => $field('string', __('Sort products', 'agency-block-theme'), ['enum' => ['date', 'featured', 'price-asc', 'price-desc', 'rating', 'popularity', 'title', 'include']]),
            'onSale' => $field('boolean', __('Sale products only', 'agency-block-theme')),
            'featured' => $field('boolean', __('Featured products only', 'agency-block-theme')),
            'showWishlist' => $field('boolean', __('Show wishlist button', 'agency-block-theme')),
            'showRating' => $field('boolean', __('Show ratings', 'agency-block-theme')),
            'cardTone' => $field('string', __('Card colour block (cycle alternates tones)', 'agency-block-theme'), ['enum' => ['plain', 'accent', 'warm', 'cool', 'fresh', 'contrast', 'cycle']]),
            'actionLabel' => $field('string', __('Section link label', 'agency-block-theme')),
            'actionUrl' => $field('string', __('Section link URL', 'agency-block-theme'), ['format' => 'url']),
        ],
        'collection-grid' => [
            'title' => $title, 'description' => $field('string', __('Description', 'agency-block-theme')),
            'limit' => $limit, 'columns' => $columns,
            'variant' => $field('string', __('Layout', 'agency-block-theme'), ['enum' => ['grid', 'mosaic', 'rail', 'minimal']]),
            'slugs' => $field('string', __('Category slugs in display order (comma separated)', 'agency-block-theme')),
            'actionLabel' => $field('string', __('Section link label', 'agency-block-theme')),
            'actionUrl' => $field('string', __('Section link URL', 'agency-block-theme'), ['format' => 'url']),
        ],
        'product-spotlight' => ['productId' => $product],
        'product-details' => ['productId' => $product],
        'product-gallery' => ['productId' => $product, 'columns' => $columns],
        'product-reviews' => ['productId' => $product],
        'recommendations' => ['title' => $title, 'productId' => $product, 'limit' => $limit, 'columns' => $columns, 'strategy' => $field('string', __('Recommendation source', 'agency-block-theme'), ['enum' => ['related', 'upsell', 'cross-sell', 'cart']])],
        'product-accordion' => ['productId' => $product],
        'recently-viewed' => ['title' => $title, 'limit' => $limit, 'columns' => $columns],
        'testimonials' => ['title' => $title, 'items' => $field('array', __('Quotes: quote, author and role', 'agency-block-theme'), ['default' => []]), 'columns' => $columns],
        'rich-text' => ['title' => $title, 'content' => $field('string', __('Content HTML', 'agency-block-theme'), ['format' => 'html'])],
        'footer' => ['groups' => $field('array', __('Link groups: title and links (label, url)', 'agency-block-theme'))],
    ];
    foreach ($custom as $id => $attributes) { $contracts[$id]['attributes'] = $attributes; }
    return $contracts;
}

function agency_storefront_attributes(array $contract): array {
    $result = [];
    foreach ($contract['attributes'] as $key => $field) {
        $result[$key] = array_intersect_key($field, array_flip(['type', 'default', 'enum', 'items']));
    }
    return $result;
}
