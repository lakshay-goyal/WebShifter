<?php
if (!defined('ABSPATH')) { exit; }

$collection_string = static function (mixed $value): string {
    return is_scalar($value) ? trim((string) $value) : '';
};
$collection_items = [];
foreach ($args['items'] as $collection_item) {
    if (!is_array($collection_item)) {
        continue;
    }

    $collection_title = $collection_string($collection_item['title'] ?? '');
    $collection_count = $collection_string($collection_item['count'] ?? '');
    $collection_description = $collection_string($collection_item['description'] ?? '');
    $collection_alt = $collection_string($collection_item['alt'] ?? ($collection_item['imageAlt'] ?? ''));
    $collection_url = esc_url($collection_string($collection_item['url'] ?? ''));
    $collection_image = esc_url($collection_string($collection_item['image'] ?? ''));
    $collection_image_id = is_numeric($collection_item['imageId'] ?? null) ? max(0, (int) $collection_item['imageId']) : 0;

    if ($collection_title === '' && $collection_count === '' && $collection_description === '' && $collection_alt === '' && $collection_url === '' && $collection_image === '' && $collection_image_id === 0) {
        continue;
    }

    $collection_items[] = [
        'title' => $collection_title,
        'count' => $collection_count,
        'description' => $collection_description,
        'alt' => $collection_alt,
        'url' => $collection_url,
        'image' => $collection_image,
        'imageId' => $collection_image_id,
    ];
}
// Attachment IDs render through wp_get_attachment_image() so srcset/sizes are emitted.
$collection_media = static function (array $item): string {
    if ($item['imageId'] > 0 && function_exists('wp_get_attachment_image')) {
        $html = (string) wp_get_attachment_image($item['imageId'], 'large', false, [
            'class' => 'agency-ui-collection-grid__media',
            'alt' => $item['alt'],
            'loading' => 'lazy',
            'decoding' => 'async',
            'sizes' => '(min-width: 64rem) 33vw, (min-width: 40rem) 50vw, 100vw',
        ]);
        if ($html !== '') {
            return $html;
        }
    }
    if ($item['image'] === '') {
        return '';
    }

    return '<img class="agency-ui-collection-grid__media" src="' . esc_url($item['image']) . '" alt="' . esc_attr($item['alt']) . '" loading="lazy" decoding="async">';
};
$collection_action_url = esc_url($collection_string($args['actionUrl'] ?? ''));
$collection_has_action = $has('actionLabel') && $collection_action_url !== '';
?>
<section <?php echo $wrapper_attributes; ?>>
    <?php if ($has('title') || $has('description') || $collection_has_action) : ?>
        <header class="agency-ui-collection-grid__header">
            <div class="agency-ui-collection-grid__heading">
                <?php if ($has('title')) : ?><h2 class="agency-ui-collection-grid__title"><?php echo $text('title'); ?></h2><?php endif; ?>
                <?php if ($has('description')) : ?><p class="agency-ui-collection-grid__description"><?php echo $text('description'); ?></p><?php endif; ?>
            </div>
            <?php if ($collection_has_action) : ?>
                <div class="agency-ui-collection-grid__action"><?php echo $component('button', ['label' => $args['actionLabel'], 'url' => $collection_action_url, 'variant' => 'outline']); ?></div>
            <?php endif; ?>
        </header>
    <?php endif; ?>

    <?php if ($collection_items !== []) : ?>
        <ul class="agency-ui-collection-grid__items" role="list">
            <?php foreach ($collection_items as $collection_item) : ?>
                <?php $collection_tag = $collection_item['url'] !== '' ? 'a' : 'div'; ?>
                <li class="agency-ui-collection-grid__item">
                    <<?php echo esc_attr($collection_tag); ?> class="agency-ui-collection-grid__link"<?php if ($collection_item['url'] !== '') : ?> href="<?php echo esc_url($collection_item['url']); ?>"<?php endif; ?>>
                        <?php echo $collection_media($collection_item); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by wp_get_attachment_image() or the helper. ?>
                        <?php if ($collection_item['title'] !== '' || $collection_item['count'] !== '' || $collection_item['description'] !== '') : ?>
                            <div class="agency-ui-collection-grid__content">
                                <?php if ($collection_item['title'] !== '') : ?><h3 class="agency-ui-collection-grid__item-title"><?php echo esc_html($collection_item['title']); ?></h3><?php endif; ?>
                                <?php if ($collection_item['count'] !== '') : ?><p class="agency-ui-collection-grid__count"><?php echo esc_html($collection_item['count']); ?></p><?php endif; ?>
                                <?php if ($collection_item['description'] !== '') : ?><p class="agency-ui-collection-grid__item-description"><?php echo esc_html($collection_item['description']); ?></p><?php endif; ?>
                            </div>
                        <?php endif; ?>
                    </<?php echo esc_attr($collection_tag); ?>>
                </li>
            <?php endforeach; ?>
        </ul>
    <?php elseif ($has('emptyText')) : ?>
        <p class="agency-ui-collection-grid__empty"><?php echo $text('emptyText'); ?></p>
    <?php endif; ?>
</section>
