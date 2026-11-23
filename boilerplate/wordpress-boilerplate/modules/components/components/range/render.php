<?php
/**
 * Range slider render template.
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
$help = $text('help');
$fromLabel = $text('fromLabel');
$toLabel = $text('toLabel');
$name = $attr('name', (string) ($args['name'] ?? ''));
$variant = (string) ($args['variant'] ?? 'standard');
$variant = in_array($variant, ['standard', 'panel', 'minimal', 'dual'], true) ? $variant : 'standard';
$isDual = $variant === 'dual';
$min = (float) ($args['min'] ?? 0);
$max = (float) ($args['max'] ?? 100);
if ($max < $min) {
    [$min, $max] = [$max, $min];
}
$step = (float) ($args['step'] ?? 1);
if ($step <= 0) {
    $step = 1.0;
}
$value = (float) ($args['value'] ?? 50);
$value = max($min, min($max, $value));
$valueMax = (float) ($args['valueMax'] ?? 80);
$valueMax = max($min, min($max, $valueMax));
if ($isDual && $valueMax < $value) {
    [$value, $valueMax] = [$valueMax, $value];
}
$decimals = (int) ($args['decimals'] ?? 0);
$decimals = max(0, min(4, $decimals));
$prefix = isset($args['prefix']) && is_scalar($args['prefix']) ? (string) $args['prefix'] : '';
$unit = isset($args['unit']) && is_scalar($args['unit']) ? (string) $args['unit'] : '%';
$readout = (string) ($args['readout'] ?? 'plain');
$readout = in_array($readout, ['plain', 'chip'], true) ? $readout : 'plain';
$outputOverride = isset($args['output']) && is_scalar($args['output']) ? (string) $args['output'] : '';
$disabled = (bool) ($args['disabled'] ?? false);
$updating = (bool) ($args['updating'] ?? false);

$format = static function (float $number) use ($decimals, $prefix, $unit): string {
    return $prefix . number_format($number, $decimals, '.', '') . $unit;
};

$range = $max - $min;
$percent = static function (float $number) use ($min, $range): float {
    if ($range <= 0) {
        return 0.0;
    }

    return max(0.0, min(100.0, (($number - $min) / $range) * 100));
};

$readoutText = $outputOverride !== ''
    ? $outputOverride
    : ($isDual ? $format($value) . ' – ' . $format($valueMax) : $format($value));

$baseId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-range-') : 'agency-ui-range-' . uniqid();
$inputId = $baseId . '-input';
$minInputId = $baseId . '-min';
$maxInputId = $baseId . '-max';
$outputId = $baseId . '-value';
$helpId = $baseId . '-help';
$titleId = $baseId . '-title';

$outputFor = $isDual ? $minInputId . ' ' . $maxInputId : $inputId;
$describedBy = $has('help') ? ' aria-describedby="' . esc_attr($helpId) . '"' : '';

$attributes = $wrapper_attributes;
if ($isDual) {
    $attributes .= ' role="group" aria-labelledby="' . esc_attr($titleId) . '"';
}
if ($updating) {
    $attributes .= ' aria-busy="true"';
}

$readoutClass = 'agency-ui-range__output' . ($readout === 'chip' ? ' agency-ui-range__output--chip' : '');
$numberFormat = static function (float $number): string {
    $formatted = number_format($number, 4, '.', '');

    return rtrim(rtrim($formatted, '0'), '.');
};
?>
<div <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <div class="agency-ui-range__row">
        <?php if ($isDual) : ?>
            <span class="agency-ui-range__label" id="<?php echo esc_attr($titleId); ?>"><?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        <?php else : ?>
            <label class="agency-ui-range__label" for="<?php echo esc_attr($inputId); ?>"><?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
        <?php endif; ?>
        <output
            class="<?php echo esc_attr($readoutClass); ?>"
            id="<?php echo esc_attr($outputId); ?>"
            for="<?php echo esc_attr($outputFor); ?>"
            <?php echo $updating ? 'aria-live="polite"' : ''; ?>
        ><?php echo esc_html($readoutText); ?></output>
    </div>

    <?php if ($isDual) : ?>
        <div
            class="agency-ui-range__dual-track"
            aria-hidden="true"
            style="--agency-ui-range-dual-start:<?php echo esc_attr($numberFormat($percent($value))); ?>%;--agency-ui-range-dual-end:<?php echo esc_attr($numberFormat($percent($valueMax))); ?>%"
        ></div>
        <div class="agency-ui-range__dual-inputs">
            <label class="agency-ui-range__dual-field">
                <span><?php echo $fromLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                <input
                    class="agency-ui-range__number"
                    type="number"
                    inputmode="numeric"
                    id="<?php echo esc_attr($minInputId); ?>"
                    <?php echo $name !== '' ? 'name="' . $name . '-min"' : ''; ?>
                    min="<?php echo esc_attr($numberFormat($min)); ?>"
                    max="<?php echo esc_attr($numberFormat($max)); ?>"
                    step="<?php echo esc_attr($numberFormat($step)); ?>"
                    value="<?php echo esc_attr($numberFormat($value)); ?>"
                    <?php echo $disabled ? 'disabled' : ''; ?>
                    <?php echo $describedBy; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above. ?>
                >
            </label>
            <label class="agency-ui-range__dual-field">
                <span><?php echo $toLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                <input
                    class="agency-ui-range__number"
                    type="number"
                    inputmode="numeric"
                    id="<?php echo esc_attr($maxInputId); ?>"
                    <?php echo $name !== '' ? 'name="' . $name . '-max"' : ''; ?>
                    min="<?php echo esc_attr($numberFormat($min)); ?>"
                    max="<?php echo esc_attr($numberFormat($max)); ?>"
                    step="<?php echo esc_attr($numberFormat($step)); ?>"
                    value="<?php echo esc_attr($numberFormat($valueMax)); ?>"
                    <?php echo $disabled ? 'disabled' : ''; ?>
                    <?php echo $describedBy; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above. ?>
                >
            </label>
        </div>
    <?php else : ?>
        <input
            class="agency-ui-range__input"
            type="range"
            id="<?php echo esc_attr($inputId); ?>"
            <?php echo $name !== '' ? 'name="' . $name . '"' : ''; ?>
            min="<?php echo esc_attr($numberFormat($min)); ?>"
            max="<?php echo esc_attr($numberFormat($max)); ?>"
            step="<?php echo esc_attr($numberFormat($step)); ?>"
            value="<?php echo esc_attr($numberFormat($value)); ?>"
            <?php echo $disabled ? 'disabled' : ''; ?>
            <?php echo $describedBy; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above. ?>
        >
    <?php endif; ?>

    <?php if ($has('help')) : ?>
        <p class="agency-ui-range__help" id="<?php echo esc_attr($helpId); ?>"><?php echo $help; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>
</div>
