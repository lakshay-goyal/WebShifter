<?php
/**
 * Accordion render template.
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
 * @var callable $component
 */

if (!defined('ABSPATH')) {
    exit;
}

$resolveArray = static function (string $name) use ($args, $manifest): array {
    $raw = $args[$name] ?? null;
    if (is_string($raw)) {
        $decoded = json_decode($raw, true);
        $raw = is_array($decoded) ? $decoded : null;
    }
    if (is_array($raw)) {
        return array_values($raw);
    }
    foreach ((array) ($manifest['slots'] ?? []) as $entry) {
        if (is_array($entry) && (string) ($entry['name'] ?? '') === $name) {
            $default = $entry['default'] ?? [];

            return is_array($default) ? array_values($default) : [];
        }
    }

    return [];
};

$items = $resolveArray('items');
$open = (bool) ($args['open'] ?? false);
$sign = (string) ($args['sign'] ?? 'default');
$signIcon = trim((string) ($args['iconName'] ?? 'chevron-down'));
if ($signIcon === '') {
    $signIcon = 'chevron-down';
}
$ariaLabel = (string) ($args['ariaLabel'] ?? '');

$attributes = $wrapper_attributes;
if ($ariaLabel !== '') {
    $attributes .= ' role="group" aria-label="' . esc_attr($ariaLabel) . '"';
}

$signMarkup = '';
if ($sign === 'chevron') {
    $signMarkup = '<span class="agency-ui-accordion__sign" data-sign="chevron" aria-hidden="true">'
        . $icon($signIcon)
        . '</span>';
} elseif ($sign === 'plus') {
    $signMarkup = '<span class="agency-ui-accordion__sign" data-sign="plus" aria-hidden="true"></span>';
}

$summaryClass = 'agency-ui-accordion__summary';
if ($signMarkup !== '') {
    $summaryClass .= ' agency-ui-accordion__summary--sign';
}
?>
<div <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by the renderer. ?>>
    <?php foreach ($items as $index => $item) : ?>
        <?php
        if (is_array($item)) {
            $summary = isset($item['summary']) ? (string) $item['summary'] : '';
            $content = isset($item['content']) ? (string) $item['content'] : '';
            $itemOpen = array_key_exists('open', $item) ? (bool) $item['open'] : ((int) $index === 0 && $open);
        } else {
            $summary = (string) $item;
            $content = '';
            $itemOpen = ((int) $index === 0 && $open);
        }
        ?>
        <details<?php echo $itemOpen ? ' open' : ''; ?>>
            <summary class="<?php echo esc_attr($summaryClass); ?>">
                <span class="agency-ui-accordion__summary-text"><?php echo esc_html($summary); ?></span>
                <?php if ($signMarkup !== '') : ?>
                    <?php echo $signMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set and static markup. ?>
                <?php endif; ?>
            </summary>
            <?php if ($content !== '') : ?>
                <div class="agency-ui-accordion__content">
                    <?php echo wp_kses_post($content); ?>
                </div>
            <?php endif; ?>
        </details>
    <?php endforeach; ?>
</div>
