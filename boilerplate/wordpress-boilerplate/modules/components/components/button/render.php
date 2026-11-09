<?php
/**
 * Button render template.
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

$label = $text('label');
$successLabel = $text('successLabel');
$url = (string) ($args['url'] ?? '');
$ariaLabel = (string) ($args['ariaLabel'] ?? '');
$iconName = (string) ($args['iconName'] ?? '');
$iconPosition = (string) ($args['iconPosition'] ?? 'none');
$buttonType = (string) ($args['buttonType'] ?? 'button');
$target = (string) ($args['target'] ?? '_self');
$loading = (bool) ($args['loading'] ?? false);
$disabled = (bool) ($args['disabled'] ?? false);
$iconOnly = (bool) ($args['iconOnly'] ?? false);
$state = (string) ($args['state'] ?? 'default');

$isLink = $url !== '';
$tag = $isLink ? 'a' : 'button';
$hasIcon = $iconName !== '' && $iconPosition !== 'none';
$iconMarkup = $hasIcon ? $icon($iconName) : '';

$attributes = $wrapper_attributes;

if ($isLink) {
    $attributes .= ' href="' . esc_url($url) . '"';
    if ($target === '_blank') {
        $attributes .= ' target="_blank" rel="noopener noreferrer"';
    }
    if ($disabled) {
        $attributes .= ' aria-disabled="true" tabindex="-1"';
    }
} else {
    $attributes .= ' type="' . esc_attr(in_array($buttonType, ['button', 'submit', 'reset'], true) ? $buttonType : 'button') . '"';
    if ($disabled) {
        $attributes .= ' disabled';
    }
}

if ($loading) {
    $attributes .= ' aria-busy="true"';
}

if ($ariaLabel !== '') {
    $attributes .= ' aria-label="' . esc_attr($ariaLabel) . '"';
} elseif ($iconOnly && $hasIcon) {
    $attributes .= ' aria-label="' . esc_attr(wp_strip_all_tags($label)) . '"';
}
?>
<<?php echo $tag; ?> <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <?php if ($loading) : ?>
        <span class="agency-ui-button__spinner" aria-hidden="true"></span>
    <?php endif; ?>

    <?php if ($hasIcon && $iconPosition === 'start') : ?>
        <span class="agency-ui-button__icon" aria-hidden="true"><?php echo $iconMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
    <?php endif; ?>

    <span class="agency-ui-button__label"><?php echo $label; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>

    <?php if ($hasIcon && $iconPosition === 'end') : ?>
        <span class="agency-ui-button__icon" aria-hidden="true"><?php echo $iconMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
    <?php endif; ?>

    <?php if ($state === 'success') : ?>
        <span class="agency-ui-button__success">
            <?php echo $icon('check'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
            <span class="agency-ui-button__success-label"><?php echo $successLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        </span>
    <?php endif; ?>
</<?php echo $tag; ?>>
