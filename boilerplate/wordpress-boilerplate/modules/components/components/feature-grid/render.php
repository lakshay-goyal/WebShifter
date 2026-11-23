<?php
if (!defined('ABSPATH')) { exit; }
?>
<section <?php echo $wrapper_attributes; ?>><h2><?php echo $text('title'); ?></h2><ul role="list"><?php foreach ($args['items'] as $item) : if (!is_array($item)) continue; ?><li><?php echo $icon((string) ($item['icon'] ?? 'package')); ?><h3><?php echo esc_html($item['title'] ?? ''); ?></h3><p><?php echo esc_html($item['description'] ?? ''); ?></p></li><?php endforeach; ?></ul></section>
