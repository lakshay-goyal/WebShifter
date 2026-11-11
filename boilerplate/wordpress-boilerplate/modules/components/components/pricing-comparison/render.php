<?php
if (!defined('ABSPATH') || empty($args['plans'])) { return; }
?>
<section <?php echo $wrapper_attributes; ?>><?php if ($args['title'] !== '') : ?><h2><?php echo $text('title'); ?></h2><?php endif; ?><ul role="list">
<?php foreach (array_slice($args['plans'], 0, 24) as $plan) : if (!is_array($plan)) continue; ?>
<li data-highlighted="<?php echo !empty($plan['highlighted']) ? 'true' : 'false'; ?>"><h3><?php echo esc_html($plan['title'] ?? ''); ?></h3><p class="agency-ui-pricing-comparison__price"><?php echo esc_html($plan['price'] ?? ''); ?></p><p><?php echo esc_html($plan['description'] ?? ''); ?></p><ul><?php foreach (array_slice((array) ($plan['features'] ?? []), 0, 30) as $feature) : if (!is_scalar($feature)) continue; ?><li><?php echo esc_html((string) $feature); ?></li><?php endforeach; ?></ul>
<?php if (!empty($plan['actionUrl']) && !empty($plan['actionLabel'])) { echo $component('button', ['label' => $plan['actionLabel'], 'url' => $plan['actionUrl'], 'variant' => !empty($plan['highlighted']) ? 'primary' : 'outline']); } ?></li>
<?php endforeach; ?></ul></section>
