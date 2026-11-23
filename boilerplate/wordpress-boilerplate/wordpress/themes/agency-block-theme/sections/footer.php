<?php
if (!defined('ABSPATH')) { exit; }
$urls = \Agency\Modules\Commerce\Settings::pageUrls();
$groups = $args['groups'] ?? [['title' => __('Customer care', 'agency-block-theme'), 'links' => [['label' => __('Search', 'agency-block-theme'), 'url' => home_url('/search/')], ['label' => __('Account', 'agency-block-theme'), 'url' => $urls['account']]]]];
?>
<footer class="storefront-footer"><div class="storefront-container"><div class="storefront-footer__top"><a class="storefront-brand" href="<?php echo esc_url(home_url('/')); ?>"><?php echo esc_html(get_bloginfo('name')); ?></a><div class="storefront-footer__groups">
<?php foreach (array_slice((array) $groups, 0, 6) as $group) : if (!is_array($group)) continue; ?><nav aria-label="<?php echo esc_attr($group['title'] ?? ''); ?>"><h2><?php echo esc_html($group['title'] ?? ''); ?></h2><?php foreach (array_slice((array) ($group['links'] ?? []), 0, 20) as $link) : if (!is_array($link)) continue; ?><a href="<?php echo esc_url($link['url'] ?? ''); ?>"><?php echo esc_html($link['label'] ?? ''); ?></a><?php endforeach; ?></nav><?php endforeach; ?>
</div></div><div class="storefront-footer__bottom"><small>© <?php echo esc_html(wp_date('Y') . ' ' . get_bloginfo('name')); ?></small></div></div></footer>
