<?php
if (!defined('ABSPATH') || empty($args['plans'])) { return; }
?>
<section <?php echo $wrapper_attributes; ?>><?php if ($args['title'] !== '') : ?><h2><?php echo $text('title'); ?></h2><?php endif; ?>
<?php if ($args['variant'] === 'table') : ?>
<div class="agency-ui-pricing-comparison__table-wrap" role="region" aria-label="<?php echo esc_attr__('Plan comparison', 'agency-components'); ?>" tabindex="0">
<table class="agency-ui-pricing-comparison__table">
    <caption><?php echo esc_html__('Plan comparison', 'agency-components'); ?></caption>
    <thead><tr><?php foreach (['Plan', 'Price', 'Features', 'Action'] as $label) : ?><th scope="col"><?php echo esc_html($label); ?></th><?php endforeach; ?></tr></thead>
    <tbody>
    <?php foreach (array_slice($args['plans'], 0, 24) as $plan) : if (!is_array($plan)) continue; ?>
        <tr data-highlighted="<?php echo !empty($plan['highlighted']) ? 'true' : 'false'; ?>">
            <th scope="row"><?php echo esc_html($plan['title'] ?? ''); ?><p><?php echo esc_html($plan['description'] ?? ''); ?></p></th>
            <td><?php echo esc_html($plan['price'] ?? ''); ?></td>
            <td><ul><?php foreach (array_slice((array) ($plan['features'] ?? []), 0, 30) as $feature) : if (!is_scalar($feature)) continue; ?><li><?php echo esc_html((string) $feature); ?></li><?php endforeach; ?></ul></td>
            <td><?php if (!empty($plan['actionUrl']) && !empty($plan['actionLabel'])) { echo $component('button', ['label' => $plan['actionLabel'], 'url' => $plan['actionUrl'], 'variant' => !empty($plan['highlighted']) ? 'primary' : 'outline']); } ?></td>
        </tr>
    <?php endforeach; ?>
    </tbody>
</table></div>
<?php else : ?><ul role="list">
<?php foreach (array_slice($args['plans'], 0, 24) as $plan) : if (!is_array($plan)) continue; ?>
<li data-highlighted="<?php echo !empty($plan['highlighted']) ? 'true' : 'false'; ?>"><h3><?php echo esc_html($plan['title'] ?? ''); ?></h3><p class="agency-ui-pricing-comparison__price"><?php echo esc_html($plan['price'] ?? ''); ?></p><p><?php echo esc_html($plan['description'] ?? ''); ?></p><ul><?php foreach (array_slice((array) ($plan['features'] ?? []), 0, 30) as $feature) : if (!is_scalar($feature)) continue; ?><li><?php echo esc_html((string) $feature); ?></li><?php endforeach; ?></ul>
<?php if (!empty($plan['actionUrl']) && !empty($plan['actionLabel'])) { echo $component('button', ['label' => $plan['actionLabel'], 'url' => $plan['actionUrl'], 'variant' => !empty($plan['highlighted']) ? 'primary' : 'outline']); } ?></li>
<?php endforeach; ?></ul><?php endif; ?></section>
