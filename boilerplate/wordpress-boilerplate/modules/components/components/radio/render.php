<?php
/**
 * Radio group render template.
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

$legend = $text('legend');
$help = $text('help');
$error = $text('error');
$name = $attr('name', (string) ($args['name'] ?? ''));
$checked = (bool) ($args['checked'] ?? false);
$disabled = (bool) ($args['disabled'] ?? false);
$invalid = (bool) ($args['invalid'] ?? false);
$required = (bool) ($args['required'] ?? false);
$groupState = (string) ($args['state'] ?? 'default');
$groupState = in_array($groupState, ['default', 'sold-out'], true) ? $groupState : 'default';

$defaultOptions = [];
foreach ((array) ($manifest['props'] ?? []) as $propEntry) {
    if (isset($propEntry['name'], $propEntry['default']) && $propEntry['name'] === 'options' && is_array($propEntry['default'])) {
        $defaultOptions = $propEntry['default'];
        break;
    }
}

$rawOptions = is_array($args['options'] ?? null) ? $args['options'] : $defaultOptions;
$options = [];
foreach ($rawOptions as $rawOption) {
    if (is_string($rawOption) || is_numeric($rawOption)) {
        $rawOption = ['label' => (string) $rawOption, 'value' => (string) $rawOption];
    }
    if (is_array($rawOption)) {
        $options[] = $rawOption;
    }
}

$stateFor = static function (array $option) use ($groupState): string {
    $state = isset($option['state']) && is_scalar($option['state']) ? (string) $option['state'] : $groupState;

    return in_array($state, ['default', 'sold-out'], true) ? $state : 'default';
};

$selectedIndex = null;
foreach ($options as $index => $option) {
    if (!empty($option['checked'])) {
        $selectedIndex = $index;
        break;
    }
}
if ($selectedIndex === null && $checked) {
    foreach ($options as $index => $option) {
        $optionState = $stateFor($option);
        $isDisabled = $disabled || !empty($option['disabled']) || $optionState === 'sold-out';
        if (!$isDisabled) {
            $selectedIndex = $index;
            break;
        }
    }
}

$baseId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-radio-') : 'agency-ui-radio-' . uniqid();
$helpId = $baseId . '-help';
$errorId = $baseId . '-error';

$describedBy = [];
if ($has('help')) {
    $describedBy[] = $helpId;
}
if ($invalid && $has('error')) {
    $describedBy[] = $errorId;
}

$attributes = $wrapper_attributes;
if ($invalid) {
    $attributes .= ' aria-invalid="true"';
}
if ($describedBy !== []) {
    $attributes .= ' aria-describedby="' . esc_attr(implode(' ', $describedBy)) . '"';
}
?>
<fieldset <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <legend class="agency-ui-radio__legend"><?php echo $legend; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></legend>

    <?php foreach ($options as $index => $option) : ?>
        <?php
        $optionId = $baseId . '-' . ((int) $index + 1);
        $optionLabel = isset($option['label']) && is_scalar($option['label']) ? (string) $option['label'] : sprintf('Option %d', (int) $index + 1);
        $optionValue = isset($option['value']) && is_scalar($option['value']) ? (string) $option['value'] : 'option-' . ((int) $index + 1);
        $optionNote = isset($option['note']) && is_scalar($option['note']) ? (string) $option['note'] : '';
        $optionPrice = isset($option['price']) && is_scalar($option['price']) ? (string) $option['price'] : '';
        $optionState = $stateFor($option);
        $optionDisabled = $disabled || !empty($option['disabled']) || $optionState === 'sold-out';
        $optionChecked = $selectedIndex === $index;
        $optionAttributes = ' id="' . esc_attr($optionId) . '" class="agency-ui-radio__input" type="radio"';
        if ($name !== '') {
            $optionAttributes .= ' name="' . $name . '"';
        }
        $optionAttributes .= ' value="' . esc_attr($optionValue) . '"';
        if ($optionChecked) {
            $optionAttributes .= ' checked';
        }
        if ($optionDisabled) {
            $optionAttributes .= ' disabled';
        }
        if ($required) {
            $optionAttributes .= ' required';
        }
        ?>
        <label
            class="agency-ui-radio__option"
            for="<?php echo esc_attr($optionId); ?>"
            data-state="<?php echo esc_attr($optionState); ?>"
            <?php echo $optionChecked ? 'data-checked="true"' : ''; ?>
        >
            <input<?php echo $optionAttributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built and escaped above. ?>>
            <span class="agency-ui-radio__text">
                <span class="agency-ui-radio__label"><?php echo esc_html($optionLabel); ?></span>
                <?php if ($optionNote !== '') : ?>
                    <span class="agency-ui-radio__note"><?php echo esc_html($optionNote); ?></span>
                <?php endif; ?>
            </span>
            <?php if ($optionPrice !== '') : ?>
                <span class="agency-ui-radio__price"><?php echo esc_html($optionPrice); ?></span>
            <?php endif; ?>
        </label>
    <?php endforeach; ?>

    <?php if ($has('help')) : ?>
        <p class="agency-ui-radio__help" id="<?php echo esc_attr($helpId); ?>"><?php echo $help; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>

    <?php if ($invalid && $has('error')) : ?>
        <p class="agency-ui-radio__error" id="<?php echo esc_attr($errorId); ?>">
            <?php echo $icon('warning'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
            <span><?php echo $error; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        </p>
    <?php endif; ?>
</fieldset>
