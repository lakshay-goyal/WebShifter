<?php
if (!defined('ABSPATH')) { exit; }
$collection = !empty($args['collection']) ? \Agency\Modules\Commerce\Collections::find((string) $args['collection']) : (\Agency\Modules\Commerce\Collections::all(1)[0] ?? null);
$title = !empty($args['title']) ? $args['title'] : ($collection['title'] ?? get_bloginfo('name'));
$image = !empty($args['image']) ? $args['image'] : ($collection['image'] ?? '');
$description = !empty($args['description']) ? $args['description'] : ($collection['description'] ?? '');
$variant = $args['variant'] ?? 'auto';
if ($variant === 'auto') { $variant = $image ? 'overlay' : 'minimal'; }
$variant = in_array($variant, ['minimal', 'overlay', 'split'], true) ? $variant : 'minimal';
$align = ($args['align'] ?? 'start') === 'center' ? 'center' : 'start';
?>
<section class="storefront-hero storefront-hero--<?php echo esc_attr($variant); ?> storefront-hero--<?php echo esc_attr($align); ?>">
<?php if ($image && $variant !== 'minimal') : ?><img src="<?php echo esc_url($image); ?>" alt="<?php echo esc_attr($args['imageAlt'] ?? ''); ?>" fetchpriority="high" loading="eager"><?php endif; ?>
<div class="storefront-container"><h1><?php echo esc_html($title); ?></h1><?php if ($description !== '') : ?><p><?php echo esc_html($description); ?></p><?php endif; ?>
<?php echo agency_component('button', ['label' => !empty($args['actionLabel']) ? $args['actionLabel'] : __('Shop now', 'agency-block-theme'), 'url' => !empty($args['actionUrl']) ? $args['actionUrl'] : ($collection['url'] ?? home_url('/collections/')), 'size' => 'md']); ?></div></section>
