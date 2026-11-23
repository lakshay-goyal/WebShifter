<?php
/**
 * Badge render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $values
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 * @var callable $has
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? $values['variant'] ?? 'soft');
$iconName = (string) ($args['iconName'] ?? $values['iconName'] ?? '');
$dot = (bool) ($args['dot'] ?? $values['dot'] ?? false);
$count = (int) ($args['count'] ?? $values['count'] ?? 0);
$max = (int) ($args['max'] ?? $values['max'] ?? 99);
$ariaLabel = trim((string) ($args['ariaLabel'] ?? $values['ariaLabel'] ?? ''));

$iconMarkup = ($iconName !== '' && $has('iconName')) ? $icon($iconName) : '';

if ($variant === 'count' && $count > 0) {
    $display = ($max > 0 && $count > $max) ? $max . '+' : (string) $count;
    $label = esc_html($display);
} else {
    $label = $text('label');
}

$attributes = $wrapper_attributes;
if ($ariaLabel !== '') {
    $attributes .= ' aria-label="' . esc_attr($ariaLabel) . '"';
}
?>
<span <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by Support::attributes(). ?>>
    <?php if ($dot) : ?>
        <span class="agency-ui-badge__dot" aria-hidden="true"></span>
    <?php endif; ?>

    <?php if ($iconMarkup !== '') : ?>
        <span class="agency-ui-badge__icon" aria-hidden="true"><?php echo $iconMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
    <?php endif; ?>

    <span class="agency-ui-badge__label"><?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above or by $text(). ?></span>
</span>
