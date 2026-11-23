<?php
/**
 * Switch render template.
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
 */

if (!defined('ABSPATH')) {
    exit;
}

$label = $text('label');
$note = $text('note');
$name = $attr('name', (string) ($args['name'] ?? ''));
$value = $attr('value', (string) ($args['value'] ?? ''));
$checked = (bool) ($args['checked'] ?? false);
$disabled = (bool) ($args['disabled'] ?? false);

$inputId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-switch-') : 'agency-ui-switch-' . uniqid();

$attributes = $wrapper_attributes;
$inputAttributes = ' id="' . esc_attr($inputId) . '" class="agency-ui-switch__input" type="checkbox" role="switch"';
if ($name !== '') {
    $inputAttributes .= ' name="' . $name . '"';
}
if ($value !== '') {
    $inputAttributes .= ' value="' . $value . '"';
}
if ($checked) {
    $inputAttributes .= ' checked';
}
if ($disabled) {
    $inputAttributes .= ' disabled';
}
?>
<label <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?> for="<?php echo esc_attr($inputId); ?>">
    <input<?php echo $inputAttributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built and escaped above. ?>>
    <span class="agency-ui-switch__track" aria-hidden="true"></span>
    <span class="agency-ui-switch__text">
        <span class="agency-ui-switch__label"><?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        <?php if ($has('note')) : ?>
            <span class="agency-ui-switch__note"><?php echo $note; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        <?php endif; ?>
    </span>
</label>
