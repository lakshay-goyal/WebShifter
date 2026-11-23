<?php
/**
 * Toast render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 * @var callable $component
 */

if (!defined('ABSPATH')) {
    exit;
}

$title = $text('title');
$message = $text('message');
$price = $text('price');
$closeLabel = $text('closeLabel');
$tone = (string) ($args['tone'] ?? 'neutral');
$variant = (string) ($args['variant'] ?? 'surface');
$iconName = (string) ($args['iconName'] ?? '');
$hidden = (bool) ($args['hidden'] ?? false);
$mediaUrl = (string) ($args['mediaUrl'] ?? '');

$toneIcons = [
    'neutral' => 'info',
    'info' => 'info',
    'success' => 'success',
    'warning' => 'warning',
    'danger' => 'warning',
    'sale' => 'tag',
];
$variantIcons = [
    'success' => 'success',
    'promo' => 'tag',
];
$resolvedIcon = $iconName === '' ? ($variantIcons[$variant] ?? ($toneIcons[$tone] ?? 'info')) : $iconName;
$iconMarkup = ($mediaUrl === '' && $resolvedIcon !== 'none') ? $icon($resolvedIcon) : '';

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

$attributes = $wrapper_attributes;
if ($hidden) {
    $attributes .= ' hidden';
}
?>
<div <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <?php if ($mediaUrl !== '') : ?>
        <span class="agency-ui-toast__media" aria-hidden="true">
            <img src="<?php echo esc_url($mediaUrl); ?>" alt="" />
        </span>
    <?php elseif ($iconMarkup !== '') : ?>
        <span class="agency-ui-toast__icon" aria-hidden="true"><?php echo $iconMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
    <?php endif; ?>

    <div class="agency-ui-toast__body">
        <?php if ($has('title')) : ?>
            <p class="agency-ui-toast__title"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
        <?php endif; ?>

        <div class="agency-ui-toast__message" role="status" aria-live="polite" aria-atomic="true"><?php echo $message; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></div>

        <?php if ($has('price')) : ?>
            <p class="agency-ui-toast__price"><?php echo $price; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
        <?php endif; ?>

        <?php if ($actions !== []) : ?>
            <div class="agency-ui-toast__actions">
                <?php foreach ($actions as $action) : ?>
                    <?php
                    echo $component('button', [
                        'label' => $action['label'],
                        'url' => $action['url'],
                        'variant' => 'link',
                        'size' => 'sm',
                    ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- nested component escapes its own output.
                    ?>
                <?php endforeach; ?>
            </div>
        <?php endif; ?>
    </div>

    <button class="agency-ui-toast__close" type="button" aria-label="<?php echo $closeLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>">
        <?php echo $icon('close'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
    </button>
</div>
