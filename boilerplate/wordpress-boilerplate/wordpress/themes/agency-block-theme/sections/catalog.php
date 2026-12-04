<?php
if (!defined('ABSPATH')) { exit; }
use Agency\Modules\Commerce\Filters;
use Agency\Modules\Commerce\ProductRepository;
$filters = Filters::fromRequest();
$term = get_queried_object();
if ($term instanceof WP_Term && $term->taxonomy === 'product_cat') { $filters['category'] = [$term->slug]; }
if ($term instanceof WP_Term && $term->taxonomy === 'product_tag') { $filters['tag'] = [$term->slug]; }
if ($term instanceof WP_Term && str_starts_with($term->taxonomy, 'pa_')) { $filters['attribute'][$term->taxonomy] = [$term->slug]; }
$filters['page'] = max(1, (int) get_query_var('paged'), $filters['page']);
$result = ProductRepository::query(Filters::queryArgs($filters));
$title = is_search() ? sprintf(__('Search results for “%s”', 'agency-block-theme'), get_search_query()) : ($term instanceof WP_Term ? $term->name : __('Shop all', 'agency-block-theme'));
$showTitle = (bool) ($args['showTitle'] ?? true);
$showFilters = (bool) ($args['filters'] ?? true);
$gridArgs = ['title' => __('Products', 'agency-block-theme'), 'result' => $result, 'eagerCount' => 3];
if (!empty($args['columns'])) { $gridArgs['columns'] = max(2, min(4, (int) $args['columns'])); }
if (!empty($args['cardTone'])) { $gridArgs['cardTone'] = (string) $args['cardTone']; }
?>
<section class="storefront-section storefront-container storefront-catalog-section<?php echo $showFilters ? '' : ' storefront-catalog-section--no-filters'; ?>" data-collection-module="products">
<?php if ($showTitle) : ?><h1><?php echo esc_html($title); ?></h1><?php endif; ?>
<?php if (is_page('search')) : ?><form class="storefront-search storefront-search--page" action="<?php echo esc_url(home_url('/')); ?>" role="search"><input name="s" type="search" aria-label="Search products" placeholder="Search products"><input type="hidden" name="post_type" value="product"><button type="submit">Search</button></form><?php endif; ?>
<div class="storefront-catalog"><?php if ($showFilters) : ?><aside aria-label="Product filters"><?php echo \Agency\Modules\Commerce\Templates::filters(); ?></aside><?php endif; ?><div class="storefront-results">
<?php echo \Agency\Modules\Commerce\Templates::toolbar(); ?>
<?php echo agency_storefront_render('product-grid', $gridArgs); ?>
<nav class="storefront-pagination" aria-label="Product pages"><?php echo paginate_links(['total' => $result['pages'], 'current' => $filters['page'], 'prev_text' => __('Previous', 'agency-block-theme'), 'next_text' => __('Next', 'agency-block-theme')]); ?></nav>
</div></div></section>
