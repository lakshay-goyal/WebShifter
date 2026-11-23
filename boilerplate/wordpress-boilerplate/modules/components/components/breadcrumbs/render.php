<?php
/**
 * Breadcrumbs render template.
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

$collapse = (string) ($args['collapse'] ?? 'none');
$forceCurrent = (bool) ($args['current'] ?? false);
$ariaLabel = $text('ariaLabel');
$backLabel = $text('backLabel');
$backUrl = (string) ($args['backUrl'] ?? '#');
$rawItems = $resolveArray('items');

$items = [];
foreach ($rawItems as $item) {
    if (!is_array($item)) {
        $item = ['label' => (string) $item];
    }
    $label = trim((string) ($item['label'] ?? ''));
    if ($label === '') {
        continue;
    }
    $items[] = [
        'label' => $label,
        'url' => (string) ($item['url'] ?? ''),
        'current' => (bool) ($item['current'] ?? false),
    ];
}

$lastIndex = count($items) - 1;
if ($forceCurrent && $lastIndex >= 0) {
    foreach ($items as $index => $item) {
        $items[$index]['current'] = $index === $lastIndex;
    }
} elseif ($lastIndex >= 0) {
    $hasCurrent = false;
    foreach ($items as $item) {
        if ($item['current']) {
            $hasCurrent = true;
            break;
        }
    }
    if (!$hasCurrent) {
        $items[$lastIndex]['current'] = true;
    }
}

$parent = null;
foreach ($items as $item) {
    if (!$item['current'] && $item['url'] !== '') {
        $parent = $item;
    }
}
if ($parent === null && $items !== []) {
    $parent = $items[0];
}
?>
<nav <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by Support::attributes(). ?> aria-label="<?php echo $ariaLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>">
    <ol class="agency-ui-breadcrumbs__list">
        <?php foreach ($items as $item) : ?>
            <?php
            $isCurrent = (bool) $item['current'];
            $label = (string) $item['label'];
            $url = (string) $item['url'];
            ?>
            <li class="agency-ui-breadcrumbs__item"<?php echo $isCurrent ? ' aria-current="page"' : ''; ?>>
                <?php if ($isCurrent) : ?>
                    <span class="agency-ui-breadcrumbs__current"><?php echo esc_html($label); ?></span>
                <?php elseif ($url !== '') : ?>
                    <a class="agency-ui-breadcrumbs__link" href="<?php echo esc_url($url); ?>"><?php echo esc_html($label); ?></a>
                <?php else : ?>
                    <span class="agency-ui-breadcrumbs__label"><?php echo esc_html($label); ?></span>
                <?php endif; ?>
            </li>
        <?php endforeach; ?>
    </ol>

    <?php if ($collapse === 'mobile') : ?>
        <?php
        $mobileLabel = $parent !== null && (string) $parent['label'] !== '' ? (string) $parent['label'] : trim(wp_strip_all_tags(html_entity_decode($backLabel, ENT_QUOTES, 'UTF-8')));
        $mobileUrl = $parent !== null && (string) $parent['url'] !== '' ? (string) $parent['url'] : $backUrl;
        ?>
        <span class="agency-ui-breadcrumbs__mobile">
            <a class="agency-ui-breadcrumbs__mobile-link" href="<?php echo esc_url($mobileUrl); ?>">
                <span class="agency-ui-breadcrumbs__mobile-icon" aria-hidden="true"><?php echo $icon('chevron-left'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                <span><?php echo esc_html($mobileLabel); ?></span>
            </a>
        </span>
    <?php endif; ?>
</nav>
