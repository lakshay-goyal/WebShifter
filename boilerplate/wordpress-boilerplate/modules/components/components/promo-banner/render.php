<?php
if (!defined('ABSPATH')) { exit; }
?>
<section <?php echo $wrapper_attributes; ?>><h2><?php echo $text('title'); ?></h2><p><?php echo $text('description'); ?></p><?php echo $component('button',['label'=>$args['actionLabel'],'url'=>$args['actionUrl']]); ?></section>
