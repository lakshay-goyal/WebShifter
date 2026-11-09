<?php
/**
 * Structured list render template.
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

$variant = (string) ($args['variant'] ?? 'divided');
$root = (string) ($args['root'] ?? 'dl');
$benefitList = (bool) ($args['benefitList'] ?? false);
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

$tag = $benefitList ? 'ul' : (in_array($root, ['ul', 'ol'], true) ? $root : 'dl');
$isList = $tag !== 'dl';
$checkMode = $benefitList || $variant === 'check';
$tick = $icon('check');

$attributes = $wrapper_attributes;
if ($isList) {
    $attributes .= ' role="list"';
}
?>
<<?php echo $tag; ?> <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by the renderer. ?>>
    <?php foreach ($items as $rawItem) : ?>
        <?php
        if (is_array($rawItem)) {
            $term = isset($rawItem['term']) ? (string) $rawItem['term'] : '';
            $value = isset($rawItem['value']) ? (string) $rawItem['value'] : '';
            $url = isset($rawItem['url']) ? (string) $rawItem['url'] : '';
        } else {
            $term = '';
            $value = is_scalar($rawItem) ? (string) $rawItem : '';
            $url = '';
        }

        $itemText = $value !== '' ? $value : $term;
        ?>
        <?php if ($isList) : ?>
            <li class="agency-ui-list__item<?php echo $checkMode ? ' agency-ui-list__item--check' : ''; ?>">
                <?php if ($checkMode) : ?>
                    <span class="agency-ui-list__tick" aria-hidden="true"><?php echo $tick; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                <?php endif; ?>
                <span class="agency-ui-list__item-text">
                    <?php if ($url !== '') : ?>
                        <a class="agency-ui-list__link" href="<?php echo esc_url($url); ?>"><?php echo esc_html($itemText); ?></a>
                    <?php else : ?>
                        <?php echo esc_html($itemText); ?>
                    <?php endif; ?>
                </span>
            </li>
        <?php else : ?>
            <div class="agency-ui-list__row">
                <dt class="agency-ui-list__term">
                    <?php if ($checkMode) : ?>
                        <span class="agency-ui-list__tick" aria-hidden="true"><?php echo $tick; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                    <?php endif; ?>
                    <span class="agency-ui-list__term-text"><?php echo esc_html($term); ?></span>
                </dt>
                <dd class="agency-ui-list__value">
                    <?php if ($url !== '') : ?>
                        <a class="agency-ui-list__link" href="<?php echo esc_url($url); ?>"><?php echo esc_html($value); ?></a>
                    <?php else : ?>
                        <?php echo esc_html($value); ?>
                    <?php endif; ?>
                </dd>
            </div>
        <?php endif; ?>
    <?php endforeach; ?>
</<?php echo $tag; ?>>
