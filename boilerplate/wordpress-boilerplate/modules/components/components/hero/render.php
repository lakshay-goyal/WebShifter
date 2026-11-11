<?php
if (!defined('ABSPATH')) { exit; }
?>
<section <?php echo $wrapper_attributes; ?>>
<?php if ($args['image'] !== '') : ?><img class="agency-ui-hero__media" src="<?php echo $text('image'); ?>" alt="<?php echo $attr('imageAlt'); ?>"><?php endif; ?>
<div class="agency-ui-hero__content"><h2><?php echo $text('title'); ?></h2><p><?php echo $text('description'); ?></p><?php echo $component('button',['label'=>$args['actionLabel'],'url'=>$args['actionUrl']]); ?></div></section>
