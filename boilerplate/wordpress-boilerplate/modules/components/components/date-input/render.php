<?php
/**
 * Date input render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $text
 * @var callable $attr
 * @var callable $has
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? 'outline');
$size = (string) ($args['size'] ?? 'md');
$value = (string) ($args['value'] ?? '');
$min = (string) ($args['min'] ?? '');
$max = (string) ($args['max'] ?? '');
$invalid = (bool) ($args['invalid'] ?? false);
$disabled = (bool) ($args['disabled'] ?? false);
$required = (bool) ($args['required'] ?? false);

$label = $text('label');
$help = $text('help');
$error = $text('error');

$defaults = [];
foreach (['props', 'slots'] as $group) {
    foreach ((array) ($manifest[$group] ?? []) as $entry) {
        if (isset($entry['name'])) {
            $defaults[(string) $entry['name']] = $entry['default'] ?? null;
        }
    }
}
$inputId = (string) ($args['inputId'] ?? $defaults['inputId'] ?? '');
if ($inputId === '') {
    $inputId = function_exists('wp_unique_id')
        ? wp_unique_id('agency-ui-date-input-')
        : 'agency-ui-date-input-' . wp_rand(1000, 9999);
}

$helpId = $inputId !== '' ? $inputId . '-help' : '';
$errorId = $inputId !== '' ? $inputId . '-error' : '';

$describedBy = [];
if ($has('help') && $helpId !== '') {
    $describedBy[] = $helpId;
}
if ($invalid && $has('error') && $errorId !== '') {
    $describedBy[] = $errorId;
}

$inputAttributes = '';
if ($inputId !== '') {
    $inputAttributes .= ' id="' . esc_attr($inputId) . '"';
}
if ($has('name')) {
    $inputAttributes .= ' name="' . $attr('name') . '"';
}
if ($value !== '') {
    $inputAttributes .= ' value="' . esc_attr($value) . '"';
}
if ($min !== '') {
    $inputAttributes .= ' min="' . esc_attr($min) . '"';
}
if ($max !== '') {
    $inputAttributes .= ' max="' . esc_attr($max) . '"';
}
if ($describedBy !== []) {
    $inputAttributes .= ' aria-describedby="' . esc_attr(implode(' ', $describedBy)) . '"';
}
if ($invalid) {
    $inputAttributes .= ' aria-invalid="true"';
}
if ($required) {
    $inputAttributes .= ' required';
}
if ($disabled) {
    $inputAttributes .= ' disabled';
}
?>
<div <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <?php if ($has('label')) : ?>
        <label class="agency-ui-date-input__label"<?php echo $inputId !== '' ? ' for="' . esc_attr($inputId) . '"' : ''; ?>><?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
    <?php endif; ?>

    <input
        class="agency-ui-date-input__control"
        type="date"
        <?php echo $inputAttributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- each attribute is escaped above. ?>
    >

    <?php if ($has('help')) : ?>
        <p class="agency-ui-date-input__help"<?php echo $helpId !== '' ? ' id="' . esc_attr($helpId) . '"' : ''; ?>><?php echo $help; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>

    <?php if ($invalid && $has('error')) : ?>
        <p class="agency-ui-date-input__error"<?php echo $errorId !== '' ? ' id="' . esc_attr($errorId) . '"' : ''; ?>><?php echo $error; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>
</div>
