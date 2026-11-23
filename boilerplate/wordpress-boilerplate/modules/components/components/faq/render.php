<?php
if (!defined('ABSPATH')) { exit; }
?>
<section <?php echo $wrapper_attributes; ?>><h2><?php echo $text('title'); ?></h2><div class="agency-ui-faq__items"><?php foreach ($args['items'] as $item) : if (!is_array($item)) continue; ?><details><summary><?php echo esc_html($item['question'] ?? ''); ?></summary><p><?php echo esc_html($item['answer'] ?? ''); ?></p></details><?php endforeach; ?></div></section>
