<?php
if (!defined('ABSPATH')) { exit; }

$marquee_string = static function (mixed $value): string {
    return is_scalar($value) ? trim((string) $value) : '';
};
$marquee_items = [];
foreach ($args['items'] as $marquee_item) {
    if (is_array($marquee_item)) {
        $marquee_label = $marquee_string($marquee_item['label'] ?? ($marquee_item['text'] ?? ''));
        $marquee_url = esc_url($marquee_string($marquee_item['url'] ?? ''));
    } else {
        $marquee_label = $marquee_string($marquee_item);
        $marquee_url = '';
    }

    if ($marquee_label === '') {
        continue;
    }
    $marquee_items[] = ['label' => $marquee_label, 'url' => $marquee_url];
}

if ($marquee_items === []) {
    return;
}

$marquee_region_label = $has('label') ? $attr('label') : esc_attr__('Highlights', 'agency-components');
?>
<section <?php echo $wrapper_attributes; ?> aria-label="<?php echo $marquee_region_label; ?>">
    <ul class="agency-ui-marquee__items" role="list"<?php if ($args['variant'] !== 'static') : ?> tabindex="0" aria-label="<?php echo $marquee_region_label; ?>"<?php endif; ?>>
        <?php foreach ($marquee_items as $marquee_item) : ?>
            <?php $marquee_tag = $marquee_item['url'] !== '' ? 'a' : 'span'; ?>
            <li class="agency-ui-marquee__item">
                <<?php echo esc_attr($marquee_tag); ?> class="agency-ui-marquee__content"<?php if ($marquee_item['url'] !== '') : ?> href="<?php echo esc_url($marquee_item['url']); ?>"<?php endif; ?>><?php echo esc_html($marquee_item['label']); ?></<?php echo esc_attr($marquee_tag); ?>>
            </li>
        <?php endforeach; ?>
    </ul>
</section>
