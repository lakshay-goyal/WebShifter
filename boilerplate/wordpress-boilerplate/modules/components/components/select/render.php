<?php
/**
 * Select render template.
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
$multiple = (bool) ($args['multiple'] ?? false);
$required = (bool) ($args['required'] ?? false);
$empty = (bool) ($args['empty'] ?? false);
$success = (bool) ($args['success'] ?? false);
$invalid = (bool) ($args['invalid'] ?? false);
$disabled = (bool) ($args['disabled'] ?? false);

$label = $text('label');
$placeholder = $text('placeholder');
$help = $text('help');
$error = $text('error');
$successMessage = $text('successMessage');

$defaults = [];
foreach (['props', 'slots'] as $group) {
    foreach ((array) ($manifest[$group] ?? []) as $entry) {
        if (isset($entry['name'])) {
            $defaults[(string) $entry['name']] = $entry['default'] ?? null;
        }
    }
}
$selectId = (string) ($args['selectId'] ?? $defaults['selectId'] ?? '');
if ($selectId === '') {
    $selectId = function_exists('wp_unique_id')
        ? wp_unique_id('agency-ui-select-')
        : 'agency-ui-select-' . wp_rand(1000, 9999);
}
$selectName = (string) ($args['name'] ?? $defaults['name'] ?? '');
$selectedValue = (string) ($args['value'] ?? $defaults['value'] ?? '');
$rawOptions = $args['options'] ?? $defaults['options'] ?? [];
if (is_string($rawOptions)) {
    $decodedOptions = json_decode($rawOptions, true);
    $rawOptions = is_array($decodedOptions) ? $decodedOptions : [];
}
$options = is_array($rawOptions) ? $rawOptions : [];

if ($multiple && $selectName !== '' && !str_ends_with($selectName, '[]')) {
    $selectName .= '[]';
}

$selectedValues = $multiple && $selectedValue !== ''
    ? array_values(array_filter(array_map('trim', explode(',', $selectedValue)), static fn (string $item): bool => $item !== ''))
    : [$selectedValue];

$helpId = $selectId !== '' ? $selectId . '-help' : '';
$errorId = $selectId !== '' ? $selectId . '-error' : '';
$successId = $selectId !== '' ? $selectId . '-success' : '';

$describedBy = [];
if ($has('help') && $helpId !== '') {
    $describedBy[] = $helpId;
}
if ($invalid && $has('error') && $errorId !== '') {
    $describedBy[] = $errorId;
}
if ($success && $has('successMessage') && $successId !== '') {
    $describedBy[] = $successId;
}

$renderOption = static function (array $option) use ($selectedValues): string {
    $value = array_key_exists('value', $option) ? (string) $option['value'] : (string) ($option['label'] ?? '');
    $optionLabel = (string) ($option['label'] ?? $value);
    if ($value === '' && $optionLabel === '') {
        return '';
    }
    $selected = in_array($value, $selectedValues, true);

    return '<option value="' . esc_attr($value) . '"' . ($selected ? ' selected' : '') . '>' . esc_html($optionLabel) . '</option>';
};

$optionsMarkup = '';
if ($empty) {
    $placeholderSelected = !$multiple && $selectedValue === '';
    $optionsMarkup .= '<option value=""' . ($placeholderSelected ? ' selected' : '') . '>' . $placeholder . '</option>';
}

foreach ($options as $option) {
    if (!is_array($option)) {
        continue;
    }
    if (isset($option['options']) && is_array($option['options'])) {
        $groupLabel = (string) ($option['label'] ?? '');
        $optionsMarkup .= '<optgroup label="' . esc_attr($groupLabel) . '">';
        foreach ($option['options'] as $child) {
            if (is_array($child)) {
                $optionsMarkup .= $renderOption($child);
            }
        }
        $optionsMarkup .= '</optgroup>';
        continue;
    }
    $optionsMarkup .= $renderOption($option);
}

$selectAttributes = '';
if ($selectId !== '') {
    $selectAttributes .= ' id="' . esc_attr($selectId) . '"';
}
if ($selectName !== '') {
    $selectAttributes .= ' name="' . esc_attr($selectName) . '"';
}
if ($describedBy !== []) {
    $selectAttributes .= ' aria-describedby="' . esc_attr(implode(' ', $describedBy)) . '"';
}
if ($invalid) {
    $selectAttributes .= ' aria-invalid="true"';
}
if ($success) {
    $selectAttributes .= ' data-state="success"';
}
if ($multiple) {
    $selectAttributes .= ' multiple';
}
if ($required) {
    $selectAttributes .= ' required';
}
if ($disabled) {
    $selectAttributes .= ' disabled';
}
?>
<div <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <?php if ($has('label')) : ?>
        <label class="agency-ui-select__label"<?php echo $selectId !== '' ? ' for="' . esc_attr($selectId) . '"' : ''; ?>><?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
    <?php endif; ?>

    <select class="agency-ui-select__control" <?php echo $selectAttributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- each attribute is escaped above. ?>>
        <?php echo $optionsMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- each option is escaped above. ?>
    </select>

    <?php if ($has('help')) : ?>
        <p class="agency-ui-select__help"<?php echo $helpId !== '' ? ' id="' . esc_attr($helpId) . '"' : ''; ?>><?php echo $help; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>

    <?php if ($invalid && $has('error')) : ?>
        <p class="agency-ui-select__error"<?php echo $errorId !== '' ? ' id="' . esc_attr($errorId) . '"' : ''; ?>><?php echo $error; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>

    <?php if ($success && $has('successMessage')) : ?>
        <p class="agency-ui-select__success"<?php echo $successId !== '' ? ' id="' . esc_attr($successId) . '"' : ''; ?>><?php echo $successMessage; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>
</div>
