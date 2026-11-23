<?php
/**
 * Divider render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 * @var callable $attr
 * @var callable $has
 * @var callable $component
 */

if (!defined('ABSPATH')) {
    exit;
}

$orientation = (string) ($args['orientation'] ?? 'horizontal');
$decorative = (bool) ($args['decorative'] ?? false);
$label = $text('label');
$hasLabel = $label !== '' && $orientation === 'horizontal';

$attributes = $wrapper_attributes;

if ($hasLabel) {
    $attributes .= ' data-labeled="true"';
}

if ($orientation === 'vertical') {
    $tag = 'div';
} elseif ($hasLabel) {
    $tag = 'div';
} else {
    $tag = 'hr';
}

if ($decorative) {
    $attributes .= ' aria-hidden="true"';
} elseif ($orientation === 'horizontal') {
    if ($tag === 'div') {
        $attributes .= ' role="separator" aria-orientation="horizontal"';
    } else {
        $attributes .= ' aria-orientation="horizontal"';
    }
} else {
    $attributes .= ' role="separator" aria-orientation="vertical"';
}
?>
<?php if ($tag === 'hr') : ?>
    <hr <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by the renderer. ?>>
<?php else : ?>
    <div <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by the renderer. ?>>
        <?php if ($hasLabel) : ?>
            <span class="agency-ui-divider__label"><?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        <?php endif; ?>
    </div>
<?php endif; ?>
