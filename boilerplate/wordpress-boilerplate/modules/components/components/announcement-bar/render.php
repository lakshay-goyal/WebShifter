<?php
/**
 * Announcement bar render template.
 *
 * @var array<string, mixed> $args
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? 'solid');
$tone = (string) ($args['tone'] ?? 'contrast');
$dismissible = (bool) ($args['dismissible'] ?? true);
$sticky = (bool) ($args['sticky'] ?? false);
$align = (string) ($args['align'] ?? 'center');
$iconName = (string) ($args['iconName'] ?? 'truck');

$message = $text('message');
$linkLabel = $text('linkLabel');
$linkUrl = trim((string) ($args['linkUrl'] ?? ''));
$closeLabel = $text('closeLabel');

$attributes = $wrapper_attributes . ' data-agency-commerce-announcement';
?>
<div <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <div class="agency-ui-announcement-bar__inner">
        <?php if ($iconName !== '' && $iconName !== 'none') : ?>
            <span class="agency-ui-announcement-bar__icon" aria-hidden="true">
                <?php echo $icon($iconName); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
            </span>
        <?php endif; ?>

        <p class="agency-ui-announcement-bar__message"><?php echo $message; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>

        <?php if ($linkLabel !== '' && $linkUrl !== '') : ?>
            <a class="agency-ui-announcement-bar__link" href="<?php echo esc_url($linkUrl); ?>">
                <?php echo $linkLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
            </a>
        <?php endif; ?>

        <?php if ($dismissible) : ?>
            <button
                class="agency-ui-announcement-bar__close"
                type="button"
                aria-label="<?php echo esc_attr(wp_strip_all_tags((string) ($args['closeLabel'] ?? ''))); ?>"
                data-agency-commerce-dismiss
            >
                <?php echo $icon('close'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
            </button>
        <?php endif; ?>
    </div>
</div>
