<?php
if (!defined('ABSPATH')) { exit; }

$newsletter_image = esc_url((string) ($args['image'] ?? ''));
?>
<section <?php echo $wrapper_attributes; ?>>
    <div class="agency-ui-newsletter__layout">
        <div class="agency-ui-newsletter__content">
            <?php if ($has('title')) : ?><h2 class="agency-ui-newsletter__title"><?php echo $text('title'); ?></h2><?php endif; ?>
            <?php if ($has('description')) : ?><p class="agency-ui-newsletter__description"><?php echo $text('description'); ?></p><?php endif; ?>
        </div>
        <?php if ($has('form')) : ?><div class="agency-ui-newsletter__form"><?php echo $text('form'); ?></div><?php endif; ?>
    </div>
    <?php if ($newsletter_image !== '') : ?>
        <img class="agency-ui-newsletter__media" src="<?php echo esc_url($newsletter_image); ?>" alt="<?php echo $attr('imageAlt'); ?>" loading="lazy" decoding="async">
    <?php endif; ?>
</section>
