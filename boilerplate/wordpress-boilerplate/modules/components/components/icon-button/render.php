<?php
/**
 * Icon button render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 * @var callable $attr
 */

if (!defined('ABSPATH')) {
    exit;
}

$ariaLabel = $attr('ariaLabel');
$iconName = (string) ($args['iconName'] ?? '');
$pressed = (bool) ($args['pressed'] ?? false);
$toggle = (bool) ($args['toggle'] ?? false);
$loading = (bool) ($args['loading'] ?? false);
$disabled = (bool) ($args['disabled'] ?? false);
$buttonType = (string) ($args['buttonType'] ?? 'button');

$badgeRaw = trim(wp_strip_all_tags((string) ($args['badge'] ?? '')));
$badge = '';
if ($badgeRaw !== '') {
    if (is_numeric($badgeRaw)) {
        $count = (int) $badgeRaw;
        if ($count > 0) {
            $badge = $count > 99 ? '99+' : esc_html((string) $count);
        }
    } else {
        $badge = $text('badge');
    }
}

$attributes = $wrapper_attributes;
$attributes .= ' type="' . esc_attr(in_array($buttonType, ['button', 'submit', 'reset'], true) ? $buttonType : 'button') . '"';

if ($toggle) {
    $attributes .= ' aria-pressed="' . ($pressed ? 'true' : 'false') . '"';
}

if ($loading) {
    $attributes .= ' aria-busy="true"';
}

if ($disabled) {
    $attributes .= ' disabled';
}

if ($ariaLabel === '') {
    $ariaLabel = esc_attr(ucfirst(str_replace('-', ' ', $iconName !== '' ? $iconName : 'action')));
}
$attributes .= ' aria-label="' . $ariaLabel . '"';

$iconMarkup = $iconName !== '' ? $icon($iconName) : '';
?>
<button <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <?php if ($iconMarkup !== '') : ?>
        <span class="agency-ui-icon-button__icon" aria-hidden="true"><?php echo $iconMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
    <?php endif; ?>

    <?php if ($loading) : ?>
        <span class="agency-ui-icon-button__spinner" aria-hidden="true"></span>
    <?php endif; ?>

    <?php if ($badge !== '') : ?>
        <span class="agency-ui-icon-button__badge" aria-hidden="true"><?php echo $badge; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above or by $text(). ?></span>
    <?php endif; ?>
</button>
