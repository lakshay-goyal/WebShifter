<?php
/**
 * Checkbox render template.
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
$error = $text('error');
$name = $attr('name', (string) ($args['name'] ?? ''));
$value = $attr('value', (string) ($args['value'] ?? ''));
$checked = (bool) ($args['checked'] ?? false);
$indeterminate = (bool) ($args['indeterminate'] ?? false);
$disabled = (bool) ($args['disabled'] ?? false);
$invalid = (bool) ($args['invalid'] ?? false);
$required = (bool) ($args['required'] ?? false);

$inputId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-checkbox-') : 'agency-ui-checkbox-' . uniqid();
$errorId = $inputId . '-error';

$attributes = $wrapper_attributes;
$inputAttributes = ' id="' . esc_attr($inputId) . '" type="checkbox" class="agency-ui-checkbox__input"';
if ($name !== '') {
    $inputAttributes .= ' name="' . $name . '"';
}
if ($value !== '') {
    $inputAttributes .= ' value="' . $value . '"';
}
if ($checked) {
    $inputAttributes .= ' checked';
}
if ($indeterminate) {
    $inputAttributes .= ' aria-checked="mixed"';
}
if ($disabled) {
    $inputAttributes .= ' disabled';
}
if ($required) {
    $inputAttributes .= ' required';
}
if ($invalid) {
    $inputAttributes .= ' aria-invalid="true" aria-describedby="' . esc_attr($errorId) . '"';
}
?>
<div <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <label class="agency-ui-checkbox__row" for="<?php echo esc_attr($inputId); ?>">
        <input<?php echo $inputAttributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built and escaped above. ?>>
        <span class="agency-ui-checkbox__text">
            <span class="agency-ui-checkbox__label"><?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            <?php if ($has('note')) : ?>
                <span class="agency-ui-checkbox__note"><?php echo $note; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            <?php endif; ?>
        </span>
    </label>

    <?php if ($invalid && $has('error')) : ?>
        <p class="agency-ui-checkbox__error" id="<?php echo esc_attr($errorId); ?>">
            <?php echo $icon('warning'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
            <span><?php echo $error; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        </p>
    <?php endif; ?>
</div>
