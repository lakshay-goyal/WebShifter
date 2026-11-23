<?php
if (!defined('ABSPATH')) { exit; }
?>
<div <?php echo $wrapper_attributes; ?>><?php foreach ($args['images'] as $image) : if (!is_array($image) || empty($image['src'])) continue; ?><figure><img src="<?php echo esc_url($image['src']); ?>" alt="<?php echo esc_attr($image['alt'] ?? ''); ?>" loading="lazy"><?php if (!empty($image['caption'])) : ?><figcaption><?php echo esc_html($image['caption']); ?></figcaption><?php endif; ?></figure><?php endforeach; ?></div>
