<?php
/**
 * Sticker render template.
 *
 * @var array<string, mixed> $args
 * @var string $wrapper_attributes
 * @var callable $text
 * @var callable $has
 */

if (!defined('ABSPATH')) {
    exit;
}

if (!$has('label') && !$has('value')) {
    return;
}
$sticker_rotate = max(-25, min(25, (int) ($args['rotate'] ?? -8)));
// Merge the tilt into any existing style attribute instead of printing a second one.
$sticker_style = '--agency-ui-sticker-rotate: ' . $sticker_rotate . 'deg;';
$sticker_attributes = preg_match('/\sstyle="/', $wrapper_attributes)
    ? (string) preg_replace('/\sstyle="/', ' style="' . esc_attr($sticker_style), $wrapper_attributes, 1)
    : $wrapper_attributes . ' style="' . esc_attr($sticker_style) . '"';
?>
<span <?php echo $sticker_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by the renderer; the tilt is an integer. ?>>
    <span class="agency-ui-sticker__body">
        <?php if ($has('value')) : ?>
            <span class="agency-ui-sticker__value"><?php echo $text('value'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        <?php endif; ?>
        <?php if ($has('label')) : ?>
            <span class="agency-ui-sticker__label"><?php echo $text('label'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        <?php endif; ?>
    </span>
</span>
