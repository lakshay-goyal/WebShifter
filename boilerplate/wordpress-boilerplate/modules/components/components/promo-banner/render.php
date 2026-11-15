<?php
if (!defined('ABSPATH')) { exit; }

$promo_image = esc_url((string) ($args['image'] ?? ''));
$promo_primary_url = esc_url((string) ($args['actionUrl'] ?? ''));
$promo_secondary_url = esc_url((string) ($args['secondaryActionUrl'] ?? ''));
$promo_has_primary = $has('actionLabel') && $promo_primary_url !== '';
$promo_has_secondary = $has('secondaryActionLabel') && $promo_secondary_url !== '';
?>
<section <?php echo $wrapper_attributes; ?>>
    <div class="agency-ui-promo-banner__layout">
        <div class="agency-ui-promo-banner__content">
            <?php if ($has('eyebrow')) : ?><p class="agency-ui-promo-banner__eyebrow"><?php echo $text('eyebrow'); ?></p><?php endif; ?>
            <?php if ($has('title')) : ?><h2 class="agency-ui-promo-banner__title"><?php echo $text('title'); ?></h2><?php endif; ?>
            <?php if ($has('offer')) : ?><p class="agency-ui-promo-banner__offer"><strong><?php echo $text('offer'); ?></strong></p><?php endif; ?>
            <?php if ($has('description')) : ?><p class="agency-ui-promo-banner__description"><?php echo $text('description'); ?></p><?php endif; ?>
            <?php if ($promo_has_primary || $promo_has_secondary) : ?>
                <div class="agency-ui-promo-banner__actions">
                    <?php if ($promo_has_primary) { echo $component('button', ['label' => $args['actionLabel'], 'url' => $promo_primary_url]); } ?>
                    <?php if ($promo_has_secondary) { echo $component('button', ['label' => $args['secondaryActionLabel'], 'url' => $promo_secondary_url, 'variant' => 'outline']); } ?>
                </div>
            <?php endif; ?>
            <?php if ($has('legal')) : ?><div class="agency-ui-promo-banner__legal"><?php echo $text('legal'); ?></div><?php endif; ?>
        </div>
        <?php if ($promo_image !== '') : ?>
            <img class="agency-ui-promo-banner__media" src="<?php echo esc_url($promo_image); ?>" alt="<?php echo $attr('imageAlt'); ?>" loading="lazy" decoding="async">
        <?php endif; ?>
    </div>
</section>
