<?php
if (!defined('ABSPATH')) { exit; }
// titleAs is normalized against the manifest enum before this template runs.
$heading = $args['titleAs'];
// A page-level (h1) hero is the LCP candidate: load eagerly with high priority.
$hero_lcp = $heading === 'h1';
$hero_media = '';
$hero_image_id = max(0, (int) ($args['imageId'] ?? 0));
if ($hero_image_id > 0 && function_exists('wp_get_attachment_image')) {
    $hero_media = (string) wp_get_attachment_image($hero_image_id, 'full', false, array_filter([
        'class' => 'agency-ui-hero__media',
        'alt' => (string) ($args['imageAlt'] ?? ''),
        'loading' => $hero_lcp ? 'eager' : 'lazy',
        'fetchpriority' => $hero_lcp ? 'high' : null,
        'decoding' => 'async',
        'sizes' => '100vw',
    ], static fn ($value): bool => $value !== null));
}
?>
<section <?php echo $wrapper_attributes; ?>>
<div class="agency-ui-hero__layout">
<div class="agency-ui-hero__content">
<?php if ($has('eyebrow')) : ?><p class="agency-ui-hero__eyebrow"><?php echo $text('eyebrow'); ?></p><?php endif; ?>
<<?php echo esc_attr($heading); ?> class="agency-ui-hero__title"><?php echo $text('title'); ?></<?php echo esc_attr($heading); ?>>
<?php if ($has('description')) : ?><p class="agency-ui-hero__description"><?php echo $text('description'); ?></p><?php endif; ?>
<?php if ($has('actionLabel') || $has('secondaryActionLabel')) : ?>
<div class="agency-ui-hero__actions">
<?php if ($has('actionLabel')) { echo $component('button', ['label' => $args['actionLabel'], 'url' => $args['actionUrl']]); } ?>
<?php if ($has('secondaryActionLabel')) { echo $component('button', ['label' => $args['secondaryActionLabel'], 'url' => $args['secondaryActionUrl'], 'variant' => 'outline']); } ?>
</div>
<?php endif; ?>
</div>
<?php if ($hero_media !== '') : echo $hero_media; elseif ($has('image')) : ?><img class="agency-ui-hero__media" src="<?php echo $text('image'); ?>" alt="<?php echo $attr('imageAlt'); ?>" decoding="async"<?php echo $hero_lcp ? ' loading="eager" fetchpriority="high"' : ' loading="lazy"'; ?>><?php endif; ?>
</div>
</section>
