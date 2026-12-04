<?php
if (!defined('ABSPATH')) { exit; }
$urls = \Agency\Modules\Commerce\Settings::pageUrls();
$navigationId = absint($args['navigationId'] ?? 0);
$navigation = ['overlayMenu' => 'mobile', 'layout' => ['type' => 'flex', 'justifyContent' => 'left']];
if ($navigationId > 0) { $navigation['ref'] = $navigationId; }
$searchPlaceholder = (string) ($args['searchPlaceholder'] ?? __('Search products', 'agency-block-theme'));
$icon = static fn (string $name): string => \Agency\Modules\Components\Icons::svg($name);
// Search as you type: enhances every form.storefront-search; the plain GET form is the fallback.
if (!is_admin() && !wp_script_is('agency-search', 'enqueued')) {
    wp_enqueue_style('agency-search', get_theme_file_uri('/assets/search.css'), [], (string) filemtime(get_theme_file_path('/assets/search.css')));
    wp_enqueue_script('agency-search', get_theme_file_uri('/assets/search.js'), [], (string) filemtime(get_theme_file_path('/assets/search.js')), ['in_footer' => true, 'strategy' => 'defer']);
    wp_localize_script('agency-search', 'agencySearch', [
        'endpoint' => esc_url_raw(rest_url('agency/v1/search/suggest')),
        'i18n' => [
            'label' => __('Search suggestions', 'agency-block-theme'),
            'products' => __('Products', 'agency-block-theme'),
            'categories' => __('Categories', 'agency-block-theme'),
            'more' => __('More', 'agency-block-theme'),
            /* translators: %term% is what the shopper typed. */
            'viewAll' => __('View all results for “%term%”', 'agency-block-theme'),
            /* translators: %term% is what the shopper typed. */
            'none' => __('No suggestions for “%term%”', 'agency-block-theme'),
            /* translators: %count% is a number, %term% is what the shopper typed. */
            'one' => __('%count% suggestion for “%term%”', 'agency-block-theme'),
            /* translators: %count% is a number, %term% is what the shopper typed. */
            'many' => __('%count% suggestions for “%term%”', 'agency-block-theme'),
            'soldOut' => __('Sold out', 'agency-block-theme'),
        ],
    ]);
}
?>
<header class="storefront-header"><div class="storefront-container storefront-header__bar">
<a class="storefront-brand" href="<?php echo esc_url(home_url('/')); ?>"><?php if (has_custom_logo()) { echo wp_get_attachment_image((int) get_theme_mod('custom_logo'), 'full'); } else { echo esc_html(get_bloginfo('name')); } ?></a>
<form class="storefront-search" role="search" method="get" action="<?php echo esc_url(home_url('/')); ?>"><?php echo $icon('search'); ?><input type="search" name="s" placeholder="<?php echo esc_attr($searchPlaceholder); ?>" aria-label="<?php echo esc_attr($searchPlaceholder); ?>" value="<?php echo esc_attr(get_search_query()); ?>"><input type="hidden" name="post_type" value="product"></form>
<div class="storefront-navigation"><?php echo do_blocks('<!-- wp:navigation ' . wp_json_encode($navigation) . ' /-->'); ?></div>
<div class="storefront-actions"><a class="storefront-search-link" href="<?php echo esc_url(home_url('/search/')); ?>" aria-label="Search"><?php echo $icon('search'); ?></a><a href="<?php echo esc_url($urls['account']); ?>" aria-label="Account"><?php echo $icon('user'); ?></a>
<?php echo do_blocks('<!-- wp:woocommerce/mini-cart {"miniCartIcon":"bag","hasHiddenPrice":true,"cartAndCheckoutRenderStyle":"link"} /-->'); ?>
</div></div></header>
