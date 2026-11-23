<?php
/**
 * Category navigation render template.
 *
 * @var array<string, mixed> $args
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 */

if (!defined('ABSPATH')) {
    exit;
}

$layout = (string) ($args['layout'] ?? 'bar');
$showIcons = (bool) ($args['showIcons'] ?? false);
$showCounts = (bool) ($args['showCounts'] ?? true);
$showImages = (bool) ($args['showImages'] ?? false);
$sticky = (bool) ($args['sticky'] ?? false);
$maxDepth = max(1, min(4, (int) ($args['depth'] ?? 2)));

$title = $text('title');
$moreLabel = $text('moreLabel');
$moreUrl = trim((string) ($args['moreUrl'] ?? ''));
$items = is_array($args['items'] ?? null) ? $args['items'] : [];

$renderItems = static function (array $entries, int $level) use (&$renderItems, $showIcons, $showCounts, $showImages, $maxDepth, $icon): string {
    if ($entries === [] || $level > $maxDepth) {
        return '';
    }

    ob_start();
    ?>
    <ul class="agency-ui-category-nav__list" data-level="<?php echo esc_attr((string) $level); ?>">
        <?php foreach ($entries as $entry) : ?>
            <?php
            if (!is_array($entry)) {
                continue;
            }
            $label = isset($entry['label']) && is_scalar($entry['label']) ? trim((string) $entry['label']) : '';
            if ($label === '') {
                continue;
            }
            $url = isset($entry['url']) && is_scalar($entry['url']) ? (string) $entry['url'] : '';
            $count = isset($entry['count']) && is_numeric($entry['count']) ? (int) $entry['count'] : 0;
            $iconName = isset($entry['icon']) && is_scalar($entry['icon']) ? (string) $entry['icon'] : '';
            $image = isset($entry['image']) && is_scalar($entry['image']) ? (string) $entry['image'] : '';
            $description = isset($entry['description']) && is_scalar($entry['description']) ? (string) $entry['description'] : '';
            $children = isset($entry['children']) && is_array($entry['children']) ? $entry['children'] : [];
            $childrenMarkup = $level < $maxDepth ? $renderItems($children, $level + 1) : '';
            $hasChildren = $childrenMarkup !== '';
            ?>
            <li class="agency-ui-category-nav__item" data-has-children="<?php echo $hasChildren ? 'true' : 'false'; ?>">
                <a class="agency-ui-category-nav__link" href="<?php echo esc_url($url); ?>">
                    <?php if ($showImages && $image !== '') : ?>
                        <img class="agency-ui-category-nav__image" src="<?php echo esc_url($image); ?>" alt="" width="40" height="40" loading="lazy" decoding="async">
                    <?php elseif ($showIcons && $iconName !== '') : ?>
                        <span class="agency-ui-category-nav__icon" aria-hidden="true"><?php echo $icon($iconName); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                    <?php endif; ?>

                    <span class="agency-ui-category-nav__copy">
                        <span class="agency-ui-category-nav__label"><?php echo esc_html($label); ?></span>
                        <?php if ($description !== '' && $level === 1) : ?>
                            <span class="agency-ui-category-nav__description"><?php echo esc_html($description); ?></span>
                        <?php endif; ?>
                    </span>

                    <?php if ($showCounts && $count > 0) : ?>
                        <span class="agency-ui-category-nav__count"><?php echo esc_html(number_format_i18n($count)); ?></span>
                    <?php endif; ?>

                    <?php if ($hasChildren) : ?>
                        <span class="agency-ui-category-nav__chevron" aria-hidden="true"><?php echo $icon('chevron-down'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                    <?php endif; ?>
                </a>

                <?php echo $childrenMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built by this template with escaped values. ?>
            </li>
        <?php endforeach; ?>
    </ul>
    <?php

    return (string) ob_get_clean();
};

$attributes = $wrapper_attributes . ' data-agency-commerce-category-nav';
$label = trim(wp_strip_all_tags((string) ($args['title'] ?? '')));
?>
<nav <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?> aria-label="<?php echo esc_attr($label !== '' ? $label : __('Shop categories', 'agency-components')); ?>">
    <?php if ($title !== '' && $layout !== 'bar') : ?>
        <h2 class="agency-ui-category-nav__title"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></h2>
    <?php endif; ?>

    <?php echo $renderItems($items, 1); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built by this template with escaped values. ?>

    <?php if ($moreLabel !== '' && $moreUrl !== '') : ?>
        <a class="agency-ui-category-nav__more" href="<?php echo esc_url($moreUrl); ?>">
            <?php echo $moreLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
            <?php echo $icon('arrow-right'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
        </a>
    <?php endif; ?>
</nav>
