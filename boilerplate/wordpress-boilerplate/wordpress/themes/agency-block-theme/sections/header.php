<?php
if (!defined('ABSPATH')) { exit; }
$urls = \Agency\Modules\Commerce\Settings::pageUrls();
$navigationId = absint($args['navigationId'] ?? 0);
$navigation = ['overlayMenu' => 'mobile', 'layout' => ['type' => 'flex', 'justifyContent' => 'left']];
if ($navigationId > 0) { $navigation['ref'] = $navigationId; }
$searchPlaceholder = (string) ($args['searchPlaceholder'] ?? __('Search products', 'agency-block-theme'));
$icon = static fn (string $name): string => \Agency\Modules\Components\Icons::svg($name);
?>
<header class="storefront-header"><div class="storefront-container storefront-header__bar">
<a class="storefront-brand" href="<?php echo esc_url(home_url('/')); ?>"><?php if (has_custom_logo()) { echo wp_get_attachment_image((int) get_theme_mod('custom_logo'), 'full'); } else { echo esc_html(get_bloginfo('name')); } ?></a>
<form class="storefront-search" role="search" method="get" action="<?php echo esc_url(home_url('/')); ?>"><?php echo $icon('search'); ?><input type="search" name="s" placeholder="<?php echo esc_attr($searchPlaceholder); ?>" aria-label="<?php echo esc_attr($searchPlaceholder); ?>" value="<?php echo esc_attr(get_search_query()); ?>"><input type="hidden" name="post_type" value="product"></form>
<div class="storefront-navigation"><?php echo do_blocks('<!-- wp:navigation ' . wp_json_encode($navigation) . ' /-->'); ?></div>
<div class="storefront-actions"><a class="storefront-search-link" href="<?php echo esc_url(home_url('/search/')); ?>" aria-label="Search"><?php echo $icon('search'); ?></a><a href="<?php echo esc_url($urls['account']); ?>" aria-label="Account"><?php echo $icon('user'); ?></a>
<?php echo do_blocks('<!-- wp:woocommerce/mini-cart {"miniCartIcon":"bag","hasHiddenPrice":true,"cartAndCheckoutRenderStyle":"link"} /-->'); ?>
</div></div></header>
