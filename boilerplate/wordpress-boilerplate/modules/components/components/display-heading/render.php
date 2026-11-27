<?php
/**
 * Display heading render template.
 *
 * The real element carries the text once. The overlap echo is aria-hidden so
 * screen readers never announce the headline twice.
 *
 * @var array<string, mixed> $args
 * @var string $wrapper_attributes
 * @var callable $text
 * @var callable $has
 */

if (!defined('ABSPATH')) {
    exit;
}

$display_heading_level = in_array($args['level'] ?? 'h2', ['h1', 'h2', 'h3', 'h4', 'p'], true) ? (string) $args['level'] : 'h2';
$display_heading_text = $text('text');
if ($display_heading_text === '') {
    return;
}
$display_heading_overlap = ($args['treatment'] ?? 'solid') === 'overlap';
?>
<div <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by the renderer. ?>>
    <?php if ($has('eyebrow')) : ?>
        <p class="agency-ui-display-heading__eyebrow"><?php echo $text('eyebrow'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>
    <div class="agency-ui-display-heading__stack">
        <?php if ($display_heading_overlap) : ?>
            <span class="agency-ui-display-heading__echo" aria-hidden="true"><?php echo $display_heading_text; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        <?php endif; ?>
        <<?php echo esc_attr($display_heading_level); ?> class="agency-ui-display-heading__text"><?php echo $display_heading_text; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></<?php echo esc_attr($display_heading_level); ?>>
    </div>
</div>
