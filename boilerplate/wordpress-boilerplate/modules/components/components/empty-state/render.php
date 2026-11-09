<?php
/**
 * Empty state render template.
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
$description = $text('description');
$variant = (string) ($args['variant'] ?? 'plain');
$iconName = (string) ($args['iconName'] ?? 'search');
$titleLevel = (string) ($args['titleLevel'] ?? 'h3');
$actionLabelRaw = (string) ($args['actionLabel'] ?? '');
$actionUrl = (string) ($args['actionUrl'] ?? '');
$secondaryLabelRaw = (string) ($args['secondaryLabel'] ?? '');
$secondaryUrl = (string) ($args['secondaryUrl'] ?? '');

$titleTag = in_array($titleLevel, ['h2', 'h3', 'p'], true) ? $titleLevel : 'h3';
$iconMarkup = $iconName === 'none' ? '' : $icon($iconName);

$suggestions = [];
if (isset($args['suggestions']) && is_array($args['suggestions'])) {
    foreach ($args['suggestions'] as $suggestion) {
        if (!is_array($suggestion)) {
            continue;
        }
        $suggestionLabel = isset($suggestion['label']) && is_scalar($suggestion['label']) ? trim((string) $suggestion['label']) : '';
        $suggestionUrl = isset($suggestion['url']) && is_scalar($suggestion['url']) ? (string) $suggestion['url'] : '';
        if ($suggestionLabel === '' || $suggestionUrl === '') {
            continue;
        }
        $suggestions[] = ['label' => $suggestionLabel, 'url' => $suggestionUrl];
    }
}

$actions = [];
if (trim($actionLabelRaw) !== '') {
    $actions[] = $component('button', [
        'label' => $actionLabelRaw,
        'url' => $actionUrl,
        'variant' => $variant === 'inline' ? 'secondary' : 'primary',
    ]);
}
if (trim($secondaryLabelRaw) !== '') {
    $actions[] = $component('button', [
        'label' => $secondaryLabelRaw,
        'url' => $secondaryUrl,
        'variant' => 'secondary',
    ]);
}
?>
<div <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <?php if ($iconMarkup !== '') : ?>
        <span class="agency-ui-empty-state__icon" aria-hidden="true"><?php echo $iconMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
    <?php endif; ?>

    <?php if ($has('title')) : ?>
        <<?php echo $titleTag; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- whitelisted heading tag. ?> class="agency-ui-empty-state__title"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></<?php echo $titleTag; ?>>
    <?php endif; ?>

    <?php if ($has('description')) : ?>
        <p class="agency-ui-empty-state__description"><?php echo $description; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>

    <?php if ($suggestions !== []) : ?>
        <ul class="agency-ui-empty-state__suggestions">
            <?php foreach ($suggestions as $suggestion) : ?>
                <li><a href="<?php echo esc_url($suggestion['url']); ?>"><?php echo esc_html($suggestion['label']); ?></a></li>
            <?php endforeach; ?>
        </ul>
    <?php endif; ?>

    <?php if ($actions !== []) : ?>
        <div class="agency-ui-empty-state__actions">
            <?php
            echo implode('', $actions); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- nested components escape their own output.
            ?>
        </div>
    <?php endif; ?>
</div>
