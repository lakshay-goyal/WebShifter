<?php
/**
 * Progress indicator render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $text
 */

if (!defined('ABSPATH')) {
    exit;
}

$labelRaw = (string) ($args['label'] ?? '');
$label = $text('label');
$valueTextRaw = (string) ($args['value'] ?? '');
$valueText = $text('value');
$message = $text('message');
$ariaLabelRaw = (string) ($args['ariaLabel'] ?? '');
$ariaLabel = $text('ariaLabel');
$state = (string) ($args['state'] ?? 'determinate');
$currentValue = (int) ($args['currentValue'] ?? 0);
$max = max(1, (int) ($args['max'] ?? 100));

$indeterminate = $state === 'indeterminate';
$complete = $state === 'complete';
$now = $complete ? $max : max(0, min($max, $currentValue));

if ($complete) {
    $percent = 100.0;
} elseif ($indeterminate) {
    $percent = 35.0;
} else {
    $percent = $max > 0 ? ($now / $max) * 100 : 0.0;
}
$percent = max(0.0, min(100.0, $percent));
$percentText = rtrim(rtrim(number_format($percent, 2, '.', ''), '0'), '.');
$percentText = $percentText === '' ? '0' : $percentText;

$progressId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-progress-') : 'agency-ui-progress-' . uniqid('', false);
$hasLabel = trim($labelRaw) !== '';
$valueTextPlain = trim(wp_strip_all_tags($valueTextRaw));
$ariaLabelPlain = trim(wp_strip_all_tags($ariaLabelRaw));

$trackAttributes = ' role="progressbar" aria-valuemin="0" aria-valuemax="' . esc_attr((string) $max) . '"';
if ($hasLabel) {
    $trackAttributes .= ' aria-labelledby="' . esc_attr($progressId) . '"';
} elseif ($ariaLabelPlain !== '') {
    $trackAttributes .= ' aria-label="' . esc_attr($ariaLabelPlain) . '"';
}

if ($indeterminate) {
    if ($valueTextPlain !== '') {
        $trackAttributes .= ' aria-valuetext="' . esc_attr($valueTextPlain) . '"';
    }
} else {
    $trackAttributes .= ' aria-valuenow="' . esc_attr((string) $now) . '"';
    if ($valueTextPlain !== '') {
        $trackAttributes .= ' aria-valuetext="' . esc_attr($valueTextPlain) . '"';
    }
}

$fillStyle = $indeterminate ? '' : ' style="inline-size:' . esc_attr($percentText) . '%"';
?>
<div <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <?php if ($hasLabel || $has('value')) : ?>
        <div class="agency-ui-progress__header">
            <?php if ($hasLabel) : ?>
                <span class="agency-ui-progress__label" id="<?php echo esc_attr($progressId); ?>"><?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            <?php endif; ?>

            <?php if ($has('value')) : ?>
                <span class="agency-ui-progress__value"><?php echo $valueText; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            <?php endif; ?>
        </div>
    <?php endif; ?>

    <div class="agency-ui-progress__track"<?php echo $trackAttributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above. ?>>
        <div class="agency-ui-progress__fill"<?php echo $fillStyle; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- width is a formatted number. ?>></div>
    </div>

    <?php if ($has('message')) : ?>
        <p class="agency-ui-progress__message"><?php echo $message; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>
</div>
