<?php
/**
 * Link render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 * @var callable $attr
 */

if (!defined('ABSPATH')) {
    exit;
}

$label = $text('label');
$href = $text('href');
$ariaLabel = $attr('ariaLabel');
$iconStart = (string) ($args['iconStart'] ?? '');
$iconEnd = (string) ($args['iconEnd'] ?? '');
$target = (string) ($args['target'] ?? '_self');
$current = (bool) ($args['current'] ?? false);
$disabled = (bool) ($args['disabled'] ?? false);

$attributes = $wrapper_attributes;
$attributes .= ' href="' . $href . '"';

if ($target === '_blank') {
    $attributes .= ' target="_blank" rel="noopener noreferrer"';
}

if ($current) {
    $attributes .= ' aria-current="page"';
}

if ($disabled) {
    $attributes .= ' aria-disabled="true"';
}

if ($ariaLabel !== '') {
    $attributes .= ' aria-label="' . $ariaLabel . '"';
}
?>
<a <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <?php if ($iconStart !== '') : ?>
        <?php echo $icon($iconStart, ['class' => 'agency-ui-link__icon agency-ui-link__icon--start']); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
    <?php endif; ?>

    <span class="agency-ui-link__label"><?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>

    <?php if ($iconEnd !== '') : ?>
        <?php echo $icon($iconEnd, ['class' => 'agency-ui-link__icon agency-ui-link__icon--end']); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
    <?php endif; ?>
</a>
