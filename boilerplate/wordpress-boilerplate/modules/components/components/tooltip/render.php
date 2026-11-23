<?php
/**
 * Tooltip render template.
 *
 * A server-rendered visual fixture. The application owns pointer, focus and
 * Escape handling; this template only supplies the correct roles and wiring.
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

$visible = (bool) ($args['visible'] ?? true);
$triggerIcon = (string) ($args['triggerIcon'] ?? '');

$triggerLabel = (string) ($args['triggerLabel'] ?? 'Shipping estimate');
$description = $text('description');

$uid = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-tooltip-') : uniqid('agency-ui-tooltip-');
$bubbleId = $uid . '-bubble';

$attributes = $wrapper_attributes . ' data-tooltip';

$trigger = $component('button', [
    'label' => $triggerLabel !== '' ? $triggerLabel : 'More information',
    'variant' => 'outline',
    'size' => 'md',
    'iconName' => $triggerIcon,
    'iconPosition' => $triggerIcon !== '' ? 'start' : 'none',
    'attrs' => [
        'aria-describedby' => $bubbleId,
    ],
]);
?>
<span <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <?php echo $trigger; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- nested component output. ?>
    <span class="agency-ui-tooltip__bubble" id="<?php echo esc_attr($bubbleId); ?>" role="tooltip"<?php echo $visible ? '' : ' hidden'; ?>><?php echo $description; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
</span>
