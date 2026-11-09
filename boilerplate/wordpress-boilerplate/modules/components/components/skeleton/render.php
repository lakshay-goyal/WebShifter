<?php
/**
 * Skeleton render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $text
 */

if (!defined('ABSPATH')) {
    exit;
}

$label = $text('label');
$variant = (string) ($args['variant'] ?? 'text');
$width = (string) ($args['width'] ?? 'medium');
$size = (string) ($args['size'] ?? 'text');
$lines = max(1, min(8, (int) ($args['lines'] ?? 3)));
$busy = (bool) ($args['busy'] ?? true);

$variant = in_array($variant, ['text', 'product', 'row', 'detail', 'media'], true) ? $variant : 'text';
$width = in_array($width, ['full', 'long', 'medium', 'short', 'tiny'], true) ? $width : 'medium';
$size = in_array($size, ['text', 'heading'], true) ? $size : 'text';

$bodyLineWidths = [];
for ($index = 0; $index < $lines; $index++) {
    if ($index === $lines - 1 && $lines > 1) {
        $bodyLineWidths[] = 'short';
    } elseif ($index % 3 === 2) {
        $bodyLineWidths[] = 'long';
    } else {
        $bodyLineWidths[] = 'full';
    }
}

$attributes = $wrapper_attributes;
if ($busy) {
    $attributes .= ' aria-busy="true"';
}
?>
<div <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <?php if ($has('label')) : ?>
        <span class="agency-ui-skeleton__label agency-ui-sr-only"><?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
    <?php endif; ?>

    <div class="agency-ui-skeleton__body" aria-hidden="true">
        <?php if ($variant === 'media') : ?>
            <div class="agency-ui-skeleton__media"></div>
        <?php elseif ($variant === 'row') : ?>
            <div class="agency-ui-skeleton__media"></div>
            <div class="agency-ui-skeleton__line" data-width="long" data-size="<?php echo esc_attr($size); ?>"></div>
            <div class="agency-ui-skeleton__line" data-width="<?php echo esc_attr($width); ?>" data-size="<?php echo esc_attr($size); ?>"></div>
        <?php elseif ($variant === 'product') : ?>
            <div class="agency-ui-skeleton__media"></div>
            <div class="agency-ui-skeleton__line" data-width="<?php echo esc_attr($width); ?>" data-size="<?php echo esc_attr($size); ?>"></div>
            <div class="agency-ui-skeleton__line" data-width="medium" data-size="<?php echo esc_attr($size); ?>"></div>
            <div class="agency-ui-skeleton__line" data-width="short" data-size="<?php echo esc_attr($size); ?>"></div>
        <?php else : ?>
            <?php if ($variant === 'detail') : ?>
                <div class="agency-ui-skeleton__media"></div>
            <?php endif; ?>

            <div class="agency-ui-skeleton__line" data-width="<?php echo esc_attr($width); ?>" data-size="heading"></div>

            <div class="agency-ui-skeleton__lines">
                <?php foreach ($bodyLineWidths as $bodyLineWidth) : ?>
                    <div class="agency-ui-skeleton__line" data-width="<?php echo esc_attr($bodyLineWidth); ?>" data-size="<?php echo esc_attr($size); ?>"></div>
                <?php endforeach; ?>
            </div>

            <?php if ($variant === 'detail') : ?>
                <div class="agency-ui-skeleton__block" data-width="medium"></div>
            <?php endif; ?>
        <?php endif; ?>
    </div>
</div>
