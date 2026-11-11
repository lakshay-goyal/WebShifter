<?php
if (!defined('ABSPATH')) { exit; }
$query = ['per_page' => max(1, min(24, (int) ($args['limit'] ?? 8))), 'orderby' => $args['orderby'] ?? (!empty($args['include']) ? 'include' : 'date')];
foreach (['include', 'category', 'tag', 'featured'] as $key) { if (!empty($args[$key])) { $query[$key] = $args[$key]; } }
if (!empty($args['onSale'])) { $query['on_sale'] = true; }
$result = $args['result'] ?? \Agency\Modules\Commerce\ProductRepository::query($query);
$title = !empty($args['title']) ? $args['title'] : __('New arrivals', 'agency-block-theme');
$columns = max(1, min(4, (int) ($args['columns'] ?? 4)));
$actionLabel = $args['actionLabel'] ?? __('Collections', 'agency-block-theme');
?>
<section class="storefront-section"><div class="storefront-container"><div class="storefront-section-intro"><h2><?php echo esc_html($title); ?></h2><?php if ($actionLabel !== '') : ?><?php echo agency_component('button', ['label' => $actionLabel, 'url' => $args['actionUrl'] ?? home_url('/collections/'), 'variant' => 'outline', 'size' => 'md']); ?><?php endif; ?></div>
<?php if (!$result['items']) : echo agency_component('empty-state', ['title' => __('No products found', 'agency-block-theme'), 'description' => __('Try a different collection or remove some filters.', 'agency-block-theme')]); else : ?>
<ul class="storefront-product-grid" style="--storefront-columns:<?php echo $columns; ?>" role="list"><?php foreach ($result['items'] as $product) : ?><li><?php echo agency_component('product-card', \Agency\Modules\Commerce\Templates::productCardArgs($product, ['variant' => 'storefront', 'mediaRatio' => '4 / 5', 'showWishlist' => (bool) ($args['showWishlist'] ?? false), 'showRating' => (bool) ($args['showRating'] ?? false), 'delivery' => '', 'stock' => '', 'priceOff' => ''])); ?></li><?php endforeach; ?></ul>
<?php endif; ?></div></section>
