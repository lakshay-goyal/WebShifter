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
$marquee_autoplay = (bool) ($args['autoplay'] ?? false);

/**
 * One list of items. The autoplay clone is aria-hidden and its links leave the
 * tab order, so assistive technology and keyboard users meet each item once.
 */
$marquee_list = static function (bool $clone) use ($marquee_items, $marquee_region_label, $args): string {
    $scrollable = !$clone && $args['variant'] !== 'static' && !($args['autoplay'] ?? false);
    $html = '<ul class="agency-ui-marquee__items' . ($clone ? ' agency-ui-marquee__items--clone' : '') . '" role="list"';
    if ($clone) {
        $html .= ' aria-hidden="true"';
    } elseif ($scrollable) {
        $html .= ' tabindex="0" aria-label="' . $marquee_region_label . '"';
    }
    $html .= '>';
    foreach ($marquee_items as $marquee_item) {
        $tag = $marquee_item['url'] !== '' ? 'a' : 'span';
        $html .= '<li class="agency-ui-marquee__item"><' . $tag . ' class="agency-ui-marquee__content"';
        if ($marquee_item['url'] !== '') {
            $html .= ' href="' . esc_url($marquee_item['url']) . '"' . ($clone ? ' tabindex="-1"' : '');
        }
        $html .= '>' . esc_html($marquee_item['label']) . '</' . $tag . '></li>';
    }

    return $html . '</ul>';
};
?>
<section <?php echo $wrapper_attributes; ?> aria-label="<?php echo $marquee_region_label; ?>">
<?php if ($marquee_autoplay) : $marquee_toggle_id = wp_unique_id('agency-ui-marquee-pause-'); ?>
    <input class="agency-ui-marquee__toggle" type="checkbox" id="<?php echo esc_attr($marquee_toggle_id); ?>">
    <label class="agency-ui-marquee__pause" for="<?php echo esc_attr($marquee_toggle_id); ?>"><?php echo $text('pauseLabel'); ?></label>
    <div class="agency-ui-marquee__viewport">
        <div class="agency-ui-marquee__track">
            <?php echo $marquee_list(false); ?>
            <?php echo $marquee_list(true); ?>
        </div>
    </div>
<?php else : ?>
    <?php echo $marquee_list(false); ?>
<?php endif; ?>
</section>
