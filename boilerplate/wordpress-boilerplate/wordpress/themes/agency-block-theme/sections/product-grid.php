<?php
if (!defined('ABSPATH')) { exit; }
$query = ['per_page' => max(1, min(24, (int) ($args['limit'] ?? 8))), 'orderby' => $args['orderby'] ?? 'date'];
if (!empty($args['include'])) { $query['include'] = $args['include']; }
$result = $args['result'] ?? \Agency\Modules\Commerce\ProductRepository::query($query);
$title = !empty($args['title']) ? $args['title'] : __('New arrivals', 'agency-block-theme');
?>
<section class="storefront-section"><div class="storefront-container"><div class="storefront-section-intro"><h2><?php echo esc_html($title); ?></h2><a href="<?php echo esc_url(home_url('/collections/')); ?>">Collections</a></div>
<?php if (!$result['items']) : echo agency_component('empty-state', ['title' => __('No products found', 'agency-block-theme'), 'description' => __('Try a different collection or remove some filters.', 'agency-block-theme')]); else : ?>
<ul class="storefront-product-grid" role="list"><?php foreach ($result['items'] as $product) : ?><li><?php echo agency_component('product-card', \Agency\Modules\Commerce\Templates::productCardArgs($product, ['variant' => 'storefront', 'mediaRatio' => '4 / 5', 'showWishlist' => false, 'showRating' => false, 'delivery' => '', 'stock' => '', 'priceOff' => ''])); ?></li><?php endforeach; ?></ul>
<?php endif; ?></div></section>
