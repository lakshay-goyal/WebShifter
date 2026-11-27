<?php
/**
 * Shape divider render template.
 *
 * Every path fills the lower part of a 1440x80 box; CSS mirrors it for the top
 * position, so the fill always belongs to the section on the flat side.
 *
 * @var array<string, mixed> $args
 * @var string $wrapper_attributes
 */

if (!defined('ABSPATH')) {
    exit;
}

$shape_divider_zigzag = 'M0 80V60';
for ($shape_divider_x = 0; $shape_divider_x < 1440; $shape_divider_x += 80) {
    $shape_divider_zigzag .= 'L' . ($shape_divider_x + 40) . ' 20L' . ($shape_divider_x + 80) . ' 60';
}
$shape_divider_zigzag .= 'V80Z';

$shape_divider_paths = [
    'wave' => 'M0 40C120 64 240 64 360 48S600 8 720 16S960 64 1080 64S1320 32 1440 24V80H0Z',
    'drip' => 'M0 24c12 0 20 26 50 26s34-26 70-26H292c30 0 34 48 64 48s34-48 64-48H624c36 0 36 32 68 32s32-32 68-32H1026c30 0 30 52 62 52s32-52 62-52H1286c38 0 40 44 74 44s40-44 80-44V80H0Z',
    'blob' => 'M0 56C80 20 180 12 260 36S420 76 520 52S700 0 820 24S1000 72 1120 56S1320 8 1440 40V80H0Z',
    'zigzag' => $shape_divider_zigzag,
    'curve' => 'M0 80C360 0 1080 0 1440 80Z',
];
$shape_divider_shape = (string) ($args['shape'] ?? 'wave');
$shape_divider_path = $shape_divider_paths[$shape_divider_shape] ?? $shape_divider_paths['wave'];
?>
<div <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by the renderer. ?> aria-hidden="true">
    <svg class="agency-ui-shape-divider__svg" viewBox="0 0 1440 80" preserveAspectRatio="none" focusable="false" xmlns="http://www.w3.org/2000/svg"><path d="<?php echo esc_attr($shape_divider_path); ?>"/></svg>
</div>
