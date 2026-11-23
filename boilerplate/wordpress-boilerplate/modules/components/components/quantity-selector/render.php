<?php
/**
 * Quantity selector render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? 'outline');
$size = (string) ($args['size'] ?? 'md');
$state = (string) ($args['state'] ?? 'default');
$min = (float) ($args['min'] ?? 1);
$max = (float) ($args['max'] ?? 10);
$step = (float) ($args['step'] ?? 1);
$value = (float) ($args['value'] ?? 1);
$name = (string) ($args['name'] ?? 'quantity');
$fieldId = (string) ($args['fieldId'] ?? '');
$disabled = (bool) ($args['disabled'] ?? false);
$busy = (bool) ($args['busy'] ?? false);
$hideLabel = (bool) ($args['hideLabel'] ?? false);

$label = $text('label');
$help = $text('help');
$error = $text('error');

if ($max < $min) {
    $max = $min;
}
if ($step <= 0) {
    $step = 1;
}

$formatNumber = static function (float $number): string {
    $formatted = rtrim(rtrim(number_format($number, 4, '.', ''), '0'), '.');

    return $formatted === '' || $formatted === '-' ? '0' : $formatted;
};

$fieldId = preg_replace('/[^A-Za-z0-9_-]/', '-', $fieldId) ?? '';
if ($fieldId === '') {
    $fieldId = function_exists('wp_unique_id')
        ? wp_unique_id('agency-ui-quantity-')
        : 'agency-ui-quantity-' . substr(md5((string) wp_json_encode([$value, $min, $max, $name])), 0, 8);
}

$helpId = $fieldId . '-help';
$errorId = $fieldId . '-error';
$labelId = $fieldId . '-label';

$isInvalid = $state === 'invalid';
if ($isInvalid && trim(wp_strip_all_tags((string) ($args['error'] ?? ''))) === '') {
    $error = esc_html(sprintf('Enter a quantity between %s and %s.', $formatNumber($min), $formatNumber($max)));
}

$describedBy = [];
if ($help !== '') {
    $describedBy[] = $helpId;
}
if ($error !== '') {
    $describedBy[] = $errorId;
}
$describedByAttr = $describedBy === [] ? '' : ' aria-describedby="' . esc_attr(implode(' ', $describedBy)) . '"';

$attributes = $wrapper_attributes;
if ($busy) {
    $attributes .= ' aria-busy="true"';
}

$atMin = $value <= $min;
$atMax = $value >= $max;
$decreaseDisabled = $disabled || $atMin;
$increaseDisabled = $disabled || $atMax;

$commonInputAttributes = ' name="' . esc_attr($name) . '"'
    . ' id="' . esc_attr($fieldId) . '"'
    . $describedByAttr
    . ($disabled ? ' disabled' : '')
    . ($isInvalid ? ' aria-invalid="true"' : '');

$optionCount = (int) floor(($max - $min) / $step) + 1;
$optionCount = min(200, max(1, $optionCount));
?>
<div <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <?php if ($label !== '') : ?>
        <label class="agency-ui-quantity-selector__label<?php echo $hideLabel ? ' agency-ui-sr-only' : ''; ?>" for="<?php echo esc_attr($fieldId); ?>" id="<?php echo esc_attr($labelId); ?>">
            <?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
        </label>
    <?php endif; ?>

    <div class="agency-ui-quantity-selector__frame">
        <?php if ($variant === 'select') : ?>
            <select
                class="agency-ui-quantity-selector__select"
                <?php echo $commonInputAttributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from escaped values. ?>
            >
                <?php for ($index = 0; $index < $optionCount; $index++) : ?>
                    <?php $optionValue = $min + ($index * $step); ?>
                    <option value="<?php echo esc_attr($formatNumber($optionValue)); ?>" <?php echo abs($optionValue - $value) < 0.000001 ? 'selected' : ''; ?>>
                        <?php echo esc_html($formatNumber($optionValue)); ?>
                    </option>
                <?php endfor; ?>
            </select>
        <?php else : ?>
            <button
                class="agency-ui-quantity-selector__button"
                type="button"
                data-step="-1"
                aria-label="<?php echo esc_attr('Decrease quantity'); ?>"
                <?php echo $decreaseDisabled ? 'disabled' : ''; ?>
            >
                <?php echo $icon('minus'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
            </button>

            <input
                class="agency-ui-quantity-selector__input"
                type="number"
                min="<?php echo esc_attr($formatNumber($min)); ?>"
                max="<?php echo esc_attr($formatNumber($max)); ?>"
                step="<?php echo esc_attr($formatNumber($step)); ?>"
                value="<?php echo esc_attr($formatNumber($value)); ?>"
                <?php echo $commonInputAttributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from escaped values. ?>
            >

            <button
                class="agency-ui-quantity-selector__button"
                type="button"
                data-step="1"
                aria-label="<?php echo esc_attr('Increase quantity'); ?>"
                <?php echo $increaseDisabled ? 'disabled' : ''; ?>
            >
                <?php echo $icon('plus'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
            </button>
        <?php endif; ?>
    </div>

    <?php if ($help !== '') : ?>
        <p class="agency-ui-quantity-selector__help" id="<?php echo esc_attr($helpId); ?>"><?php echo $help; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>

    <?php if ($error !== '') : ?>
        <p class="agency-ui-quantity-selector__error" id="<?php echo esc_attr($errorId); ?>" role="alert"><?php echo $error; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text() or esc_html(). ?></p>
    <?php endif; ?>
</div>
