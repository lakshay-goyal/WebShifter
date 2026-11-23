<?php
/**
 * Alert render template.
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

$title = $text('title');
$message = $text('message');
$dismissLabel = $text('dismissLabel');
$tone = (string) ($args['tone'] ?? 'info');
$iconName = (string) ($args['iconName'] ?? '');
$dismissible = (bool) ($args['dismissible'] ?? false);
$live = (string) ($args['live'] ?? 'auto');

$toneIcons = [
    'info' => 'info',
    'neutral' => 'info',
    'success' => 'success',
    'warning' => 'warning',
    'danger' => 'warning',
    'sale' => 'tag',
];
$resolvedIcon = $iconName === '' ? ($toneIcons[$tone] ?? 'info') : $iconName;
$iconMarkup = $resolvedIcon === 'none' ? '' : $icon($resolvedIcon);

$assertive = $live === 'assertive' || ($live === 'auto' && $tone === 'danger');
$bodyRole = '';
$bodyLive = '';
if ($live !== 'off') {
    $bodyRole = $assertive ? 'alert' : 'status';
    $bodyLive = $assertive ? 'assertive' : 'polite';
}

$bodyAttributes = '';
if ($bodyRole !== '') {
    $bodyAttributes = ' role="' . esc_attr($bodyRole) . '" aria-live="' . esc_attr($bodyLive) . '" aria-atomic="true"';
}

$actions = [];
if (isset($args['actions']) && is_array($args['actions'])) {
    foreach ($args['actions'] as $action) {
        if (!is_array($action)) {
            continue;
        }
        $actionLabel = isset($action['label']) && is_scalar($action['label']) ? trim((string) $action['label']) : '';
        if ($actionLabel === '') {
            continue;
        }
        $actionUrl = isset($action['url']) && is_scalar($action['url']) ? (string) $action['url'] : '';
        $actions[] = ['label' => $actionLabel, 'url' => $actionUrl];
    }
}
?>
<div <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <?php if ($iconMarkup !== '') : ?>
        <span class="agency-ui-alert__icon" aria-hidden="true"><?php echo $iconMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
    <?php endif; ?>

    <div class="agency-ui-alert__body"<?php echo $bodyAttributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above. ?>>
        <?php if ($has('title')) : ?>
            <p class="agency-ui-alert__title"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
        <?php endif; ?>

        <?php if ($has('message')) : ?>
            <div class="agency-ui-alert__message"><?php echo $message; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></div>
        <?php endif; ?>

        <?php if ($actions !== []) : ?>
            <div class="agency-ui-alert__actions">
                <?php foreach ($actions as $action) : ?>
                    <?php if ($action['url'] !== '') : ?>
                        <a href="<?php echo esc_url($action['url']); ?>"><?php echo esc_html($action['label']); ?></a>
                    <?php else : ?>
                        <span><?php echo esc_html($action['label']); ?></span>
                    <?php endif; ?>
                <?php endforeach; ?>
            </div>
        <?php endif; ?>
    </div>

    <?php if ($dismissible) : ?>
        <button class="agency-ui-alert__close" type="button" aria-label="<?php echo $dismissLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>">
            <?php echo $icon('close'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
        </button>
    <?php endif; ?>
</div>
