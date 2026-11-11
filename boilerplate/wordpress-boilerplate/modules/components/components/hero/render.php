<?php
if (!defined('ABSPATH')) { exit; }
// titleAs is normalized against the manifest enum before this template runs.
$heading = $args['titleAs'];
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
<?php if ($has('image')) : ?><img class="agency-ui-hero__media" src="<?php echo $text('image'); ?>" alt="<?php echo $attr('imageAlt'); ?>"><?php endif; ?>
</div>
</section>
