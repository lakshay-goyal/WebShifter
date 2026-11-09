<?php
/**
 * Icon render template.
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

$iconName = (string) ($args['iconName'] ?? $values['iconName'] ?? '');
$ariaLabel = (string) ($args['ariaLabel'] ?? $values['ariaLabel'] ?? '');

$svg = '';
if ($iconName !== '' && $has('iconName')) {
    $svg = $icon($iconName, [
        'class' => 'agency-ui-icon__svg',
        'label' => $ariaLabel,
    ]);
}
?>
<span <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by Support::attributes(). ?>>
    <?php if ($svg !== '') : ?>
        <?php echo $svg; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set escapes its own attributes. ?>
    <?php endif; ?>
</span>
