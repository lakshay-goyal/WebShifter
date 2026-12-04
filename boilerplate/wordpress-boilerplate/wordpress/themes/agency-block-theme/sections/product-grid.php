<?php
if (!defined('ABSPATH')) { exit; }
$query = ['per_page' => max(1, min(24, (int) ($args['limit'] ?? 8))), 'orderby' => $args['orderby'] ?? (!empty($args['include']) ? 'include' : 'date')];
foreach (['include', 'category', 'tag', 'featured'] as $key) { if (!empty($args[$key])) { $query[$key] = $args[$key]; } }
if (!empty($args['onSale'])) { $query['on_sale'] = true; }
$result = $args['result'] ?? \Agency\Modules\Commerce\ProductRepository::query($query);
$title = !empty($args['title']) ? $args['title'] : __('New arrivals', 'agency-block-theme');
$columns = max(2, min(4, (int) ($args['columns'] ?? 4)));
$actionLabel = $args['actionLabel'] ?? __('Collections', 'agency-block-theme');
$requestedVariant = (string) ($args['variant'] ?? 'grid');
$variant = $requestedVariant === 'rail' ? 'carousel' : $requestedVariant;
if (!in_array($variant, ['grid', 'list', 'carousel'], true)) { $variant = 'grid'; }
// Colour-blocked shelf: one tone for every card, or cycle through four.
$cardTone = in_array($args['cardTone'] ?? 'plain', ['plain', 'accent', 'warm', 'cool', 'fresh', 'contrast', 'cycle'], true) ? (string) ($args['cardTone'] ?? 'plain') : 'plain';
$toneCycle = ['accent', 'fresh', 'warm', 'cool'];
$cardIndex = 0;
$products = array_map(
    static function (array $product) use ($args, $cardTone, $toneCycle, &$cardIndex): array {
        $position = $cardIndex++;
        $tone = $cardTone === 'cycle' ? $toneCycle[$position % count($toneCycle)] : $cardTone;
        return \Agency\Modules\Commerce\Templates::productCardArgs($product, [
        'tone' => $tone,
        // Collection pages pass eagerCount so the first row can be the LCP image.
        'eager' => $position < max(0, min(4, (int) ($args['eagerCount'] ?? 0))),
        'variant' => 'storefront',
        'mediaRatio' => '4 / 5',
        'showWishlist' => (bool) ($args['showWishlist'] ?? false),
        'showRating' => (bool) ($args['showRating'] ?? false),
        'delivery' => '',
        'stock' => '',
        'priceOff' => '',
        ]);
    },
    $result['items'],
);
echo agency_component('product-grid', [
    'variant' => $variant,
    'columns' => $columns,
    'heading' => $title,
    'subheading' => (string) ($args['description'] ?? ''),
    'showSubheading' => !empty($args['description']),
    'showResultCount' => false,
    'showAction' => $actionLabel !== '',
    'actionLabel' => $actionLabel,
    'actionUrl' => $args['actionUrl'] ?? home_url('/collections/'),
    'products' => $products,
    'emptyTitle' => __('No products found', 'agency-block-theme'),
    'emptyText' => __('Try a different collection or remove some filters.', 'agency-block-theme'),
    'emptyActionLabel' => '',
    'loading' => (bool) ($args['loading'] ?? false),
    'errorMessage' => (string) ($args['errorMessage'] ?? ''),
]);
