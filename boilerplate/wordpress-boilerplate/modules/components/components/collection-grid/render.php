<?php
if (!defined('ABSPATH')) { exit; }
?>
<section <?php echo $wrapper_attributes; ?>><h2><?php echo $text('title'); ?></h2><ul class="agency-ui-collection-grid__items" role="list"><?php foreach ($args['items'] as $item) : if (!is_array($item)) continue; ?><li><a href="<?php echo esc_url($item['url'] ?? ''); ?>"><?php if (!empty($item['image'])) : ?><img src="<?php echo esc_url($item['image']); ?>" alt="" loading="lazy"><?php endif; ?><div><h3><?php echo esc_html($item['title'] ?? ''); ?></h3><p><?php echo esc_html($item['count'] ?? ''); ?></p></div></a></li><?php endforeach; ?></ul></section>
