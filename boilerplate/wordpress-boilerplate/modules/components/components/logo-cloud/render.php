<?php
if (!defined('ABSPATH')) { exit; }

$logo_string = static function (mixed $value): string {
    return is_scalar($value) ? trim((string) $value) : '';
};
$logo_items = [];
foreach ($args['items'] as $logo_item) {
    if (!is_array($logo_item)) {
        continue;
    }

    $logo_name = $logo_string($logo_item['name'] ?? ($logo_item['title'] ?? ''));
    $logo_image = esc_url($logo_string($logo_item['image'] ?? ''));
    $logo_alt = $logo_string($logo_item['alt'] ?? '');
    if ($logo_alt === '') {
        $logo_alt = $logo_name;
    }
    $logo_url = esc_url($logo_string($logo_item['url'] ?? ''));
    $logo_link_label = $logo_string($logo_item['linkLabel'] ?? '');
    $logo_accessible_name = $logo_link_label !== '' ? $logo_link_label : $logo_alt;

    if ($logo_name === '' && $logo_image === '' && $logo_alt === '' && $logo_url === '' && $logo_link_label === '') {
        continue;
    }

    $logo_items[] = [
        'name' => $logo_name,
        'image' => $logo_image,
        'alt' => $logo_alt,
        'url' => $logo_accessible_name !== '' ? $logo_url : '',
        'linkLabel' => $logo_accessible_name,
    ];
}
$logo_region_label = $has('title') ? $attr('title') : esc_attr__('Logo list', 'agency-components');
?>
<section <?php echo $wrapper_attributes; ?>>
    <?php if ($has('title')) : ?><h2 class="agency-ui-logo-cloud__title"><?php echo $text('title'); ?></h2><?php endif; ?>
    <?php if ($logo_items !== []) : ?>
        <ul class="agency-ui-logo-cloud__items" role="list"<?php if ($args['variant'] === 'rail') : ?> tabindex="0" aria-label="<?php echo $logo_region_label; ?>"<?php endif; ?>>
            <?php foreach ($logo_items as $logo) : ?>
                <?php $logo_tag = $logo['url'] !== '' ? 'a' : 'div'; ?>
                <li class="agency-ui-logo-cloud__item">
                    <<?php echo esc_attr($logo_tag); ?> class="agency-ui-logo-cloud__logo"<?php if ($logo['url'] !== '') : ?> href="<?php echo esc_url($logo['url']); ?>" aria-label="<?php echo esc_attr($logo['linkLabel']); ?>"<?php endif; ?>>
                        <?php if ($logo['image'] !== '') : ?>
                            <img class="agency-ui-logo-cloud__image" src="<?php echo esc_url($logo['image']); ?>" alt="<?php echo esc_attr($logo['alt']); ?>" loading="lazy" decoding="async">
                        <?php elseif ($logo['name'] !== '') : ?>
                            <span class="agency-ui-logo-cloud__name"><?php echo esc_html($logo['name']); ?></span>
                        <?php endif; ?>
                    </<?php echo esc_attr($logo_tag); ?>>
                </li>
            <?php endforeach; ?>
        </ul>
    <?php elseif ($has('emptyText')) : ?>
        <p class="agency-ui-logo-cloud__empty"><?php echo $text('emptyText'); ?></p>
    <?php endif; ?>
</section>
