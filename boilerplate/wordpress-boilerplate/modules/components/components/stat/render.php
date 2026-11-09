<?php
/**
 * Metric card render template.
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

$trend = (string) ($args['trend'] ?? 'flat');
$state = (string) ($args['state'] ?? 'current');
$busy = (bool) ($args['busy'] ?? false);
$iconName = (string) ($args['iconName'] ?? 'arrow-down');

$label = $text('label');
$value = $text('value');
$delta = $text('delta');
$note = $text('note');

$isBusy = $busy || $state === 'loading';
$showDelta = $delta !== '' && $state !== 'loading';
$showNote = $note !== '';
$displayValue = $state === 'loading' ? '—' : $value;

$arrow = '';
if ($showDelta) {
    if ($trend === 'flat') {
        $arrow = $icon('minus');
    } elseif ($iconName !== '') {
        $arrow = $icon($iconName);
    }
}

$attributes = $wrapper_attributes;
if ($isBusy) {
    $attributes .= ' aria-busy="true"';
}
?>
<dl <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by the renderer. ?>>
    <dt class="agency-ui-stat__label"><?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dt>
    <dd class="agency-ui-stat__value"><?php echo $displayValue; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text() or a literal em dash. ?></dd>

    <?php if ($showDelta || $showNote) : ?>
        <dd class="agency-ui-stat__meta">
            <?php if ($showDelta) : ?>
                <span class="agency-ui-stat__trend">
                    <?php if ($arrow !== '') : ?>
                        <span class="agency-ui-stat__arrow" aria-hidden="true"><?php echo $arrow; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                    <?php endif; ?>
                    <span class="agency-ui-stat__delta"><?php echo $delta; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                </span>
            <?php endif; ?>

            <?php if ($showNote) : ?>
                <span class="agency-ui-stat__note"><?php echo $note; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            <?php endif; ?>
        </dd>
    <?php endif; ?>
</dl>
