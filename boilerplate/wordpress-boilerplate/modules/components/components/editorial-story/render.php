<?php
if (!defined('ABSPATH')) { exit; }

$story_string = static function (mixed $value): string {
    return is_scalar($value) ? trim((string) $value) : '';
};
$story_items = [];
foreach ($args['items'] as $story_item) {
    if (!is_array($story_item)) {
        continue;
    }

    $story = [
        'eyebrow' => $story_string($story_item['eyebrow'] ?? ''),
        'title' => $story_string($story_item['title'] ?? ''),
        'body' => $story_string($story_item['body'] ?? ''),
        'image' => esc_url($story_string($story_item['image'] ?? '')),
        'alt' => $story_string($story_item['alt'] ?? ''),
        'actionLabel' => $story_string($story_item['actionLabel'] ?? ''),
        'actionUrl' => esc_url($story_string($story_item['actionUrl'] ?? '')),
    ];

    if ($story === ['eyebrow' => '', 'title' => '', 'body' => '', 'image' => '', 'alt' => '', 'actionLabel' => '', 'actionUrl' => '']) {
        continue;
    }
    $story_items[] = $story;
}
?>
<section <?php echo $wrapper_attributes; ?>>
    <?php if ($has('title') || $has('description')) : ?>
        <header class="agency-ui-editorial-story__header">
            <?php if ($has('title')) : ?><h2 class="agency-ui-editorial-story__title"><?php echo $text('title'); ?></h2><?php endif; ?>
            <?php if ($has('description')) : ?><p class="agency-ui-editorial-story__description"><?php echo $text('description'); ?></p><?php endif; ?>
        </header>
    <?php endif; ?>

    <?php if ($story_items !== []) : ?>
        <ul class="agency-ui-editorial-story__items" role="list">
            <?php foreach ($story_items as $story) : ?>
                <li class="agency-ui-editorial-story__item">
                    <article class="agency-ui-editorial-story__story">
                        <div class="agency-ui-editorial-story__content">
                            <?php if ($story['eyebrow'] !== '') : ?><p class="agency-ui-editorial-story__eyebrow"><?php echo esc_html($story['eyebrow']); ?></p><?php endif; ?>
                            <?php if ($story['title'] !== '') : ?><h3 class="agency-ui-editorial-story__story-title"><?php echo esc_html($story['title']); ?></h3><?php endif; ?>
                            <?php if ($story['body'] !== '') : ?><p class="agency-ui-editorial-story__body"><?php echo esc_html($story['body']); ?></p><?php endif; ?>
                            <?php if ($story['actionLabel'] !== '' && $story['actionUrl'] !== '') : ?>
                                <div class="agency-ui-editorial-story__action"><?php echo $component('button', ['label' => $story['actionLabel'], 'url' => $story['actionUrl'], 'variant' => 'outline']); ?></div>
                            <?php endif; ?>
                        </div>
                        <?php if ($story['image'] !== '') : ?>
                            <img class="agency-ui-editorial-story__media" src="<?php echo esc_url($story['image']); ?>" alt="<?php echo esc_attr($story['alt']); ?>" loading="lazy" decoding="async">
                        <?php endif; ?>
                    </article>
                </li>
            <?php endforeach; ?>
        </ul>
    <?php elseif ($has('emptyText')) : ?>
        <p class="agency-ui-editorial-story__empty"><?php echo $text('emptyText'); ?></p>
    <?php endif; ?>
</section>
