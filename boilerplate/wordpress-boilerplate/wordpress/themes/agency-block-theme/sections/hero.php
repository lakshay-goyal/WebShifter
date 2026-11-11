<?php
if (!defined('ABSPATH')) { exit; }
$collection = \Agency\Modules\Commerce\Collections::all(1)[0] ?? null;
$title = !empty($args['title']) ? $args['title'] : ($collection['title'] ?? get_bloginfo('name'));
$image = $collection['image'] ?? '';
?>
<section class="storefront-hero <?php echo $image ? 'storefront-hero--overlay' : ''; ?>">
<?php if ($image) : ?><img src="<?php echo esc_url($image); ?>" alt="" fetchpriority="high" loading="eager"><?php endif; ?>
<div class="storefront-container"><h1><?php echo esc_html($title); ?></h1><?php if (!empty($collection['description'])) : ?><p><?php echo esc_html($collection['description']); ?></p><?php endif; ?>
<?php echo agency_component('button', ['label' => __('Shop now', 'agency-block-theme'), 'url' => $collection['url'] ?? home_url('/collections/'), 'size' => 'md']); ?></div></section>
