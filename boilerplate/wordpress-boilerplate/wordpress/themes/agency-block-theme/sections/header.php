<?php
if (!defined('ABSPATH')) { exit; }
$urls = \Agency\Modules\Commerce\Settings::pageUrls();
$icon = static fn (string $name): string => \Agency\Modules\Components\Icons::svg($name);
?>
<header class="storefront-header"><div class="storefront-container storefront-header__bar">
<details class="storefront-mobile-nav"><summary aria-label="Menu"><?php echo $icon('menu'); ?></summary><nav aria-label="Mobile navigation"><a href="<?php echo esc_url(home_url('/collections/')); ?>">Collections</a><a href="<?php echo esc_url($urls['shop']); ?>">Shop all</a><a href="<?php echo esc_url($urls['account']); ?>">Account</a><a href="<?php echo esc_url(home_url('/wishlist/')); ?>">Wishlist</a></nav></details>
<a class="storefront-brand" href="<?php echo esc_url(home_url('/')); ?>"><?php if (has_custom_logo()) { echo wp_get_attachment_image((int) get_theme_mod('custom_logo'), 'full'); } else { echo esc_html(get_bloginfo('name')); } ?></a>
<form class="storefront-search" role="search" method="get" action="<?php echo esc_url(home_url('/')); ?>"><?php echo $icon('search'); ?><input type="search" name="s" placeholder="Search products" aria-label="Search products" value="<?php echo esc_attr(get_search_query()); ?>"><input type="hidden" name="post_type" value="product"></form>
<nav class="storefront-main-nav" aria-label="Main navigation"><a href="<?php echo esc_url(home_url('/collections/')); ?>">Collections</a></nav>
<div class="storefront-actions"><a class="storefront-search-link" href="<?php echo esc_url(home_url('/search/')); ?>" aria-label="Search"><?php echo $icon('search'); ?></a><a href="<?php echo esc_url($urls['account']); ?>" aria-label="Account"><?php echo $icon('user'); ?></a>
<?php echo do_blocks('<!-- wp:woocommerce/mini-cart {"miniCartIcon":"bag","hasHiddenPrice":true,"cartAndCheckoutRenderStyle":"link"} /-->'); ?>
</div></div></header>
