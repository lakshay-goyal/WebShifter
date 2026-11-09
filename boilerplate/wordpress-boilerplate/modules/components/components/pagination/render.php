<?php
/**
 * Pagination render template.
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

$variant = (string) ($args['variant'] ?? 'boxed');
$disabled = (bool) ($args['disabled'] ?? false);
$busy = (bool) ($args['busy'] ?? false);
$forceCurrent = (bool) ($args['current'] ?? false);
$currentPage = max(1, (int) ($args['currentPage'] ?? 1));

$ariaLabel = $text('ariaLabel');
$previousLabel = $text('previousLabel');
$previousUrl = $text('previousUrl');
$nextLabel = $text('nextLabel');
$nextUrl = $text('nextUrl');
$summary = $text('summary');
$summaryPlain = trim(wp_strip_all_tags(html_entity_decode($summary, ENT_QUOTES, 'UTF-8')));
$loadMoreLabel = $text('loadMoreLabel');
$loadMoreUrl = $text('loadMoreUrl');
$noscript = $text('noscript');
$noscriptPlain = trim(wp_strip_all_tags(html_entity_decode($noscript, ENT_QUOTES, 'UTF-8')));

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

$rawPages = $resolveArray('pages');
$pages = [];
$hasCurrent = false;
foreach ($rawPages as $page) {
    if (!is_array($page)) {
        $page = ['label' => (string) $page];
    }
    $label = trim((string) ($page['label'] ?? ''));
    if ($label === '') {
        continue;
    }
    $isEllipsis = !empty($page['ellipsis']) || $label === '…' || $label === '...';
    $entry = [
        'label' => $label,
        'url' => (string) ($page['url'] ?? ''),
        'current' => (bool) ($page['current'] ?? false),
        'ellipsis' => $isEllipsis,
    ];
    if ($entry['current'] && !$isEllipsis) {
        $hasCurrent = true;
    }
    $pages[] = $entry;
}

if ($forceCurrent) {
    foreach ($pages as $index => $page) {
        $pages[$index]['current'] = !$page['ellipsis'] && $page['label'] === (string) $currentPage;
    }
} elseif (!$hasCurrent) {
    foreach ($pages as $index => $page) {
        $pages[$index]['current'] = !$page['ellipsis'] && $page['label'] === (string) $currentPage;
    }
}

$hasPageCurrent = false;
foreach ($pages as $page) {
    if ($page['current'] && !$page['ellipsis']) {
        $hasPageCurrent = true;
        break;
    }
}
if (!$hasPageCurrent) {
    foreach ($pages as $index => $page) {
        if (!$page['ellipsis']) {
            $pages[$index]['current'] = true;
            break;
        }
    }
}

$showPrevious = !$disabled && $previousUrl !== '';
$showNext = !$disabled && $nextUrl !== '';
?>
<nav <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by Support::attributes(). ?> aria-label="<?php echo $ariaLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>">
    <?php if ($summaryPlain !== '') : ?>
        <p class="agency-ui-pagination__summary"><?php echo $summary; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>

    <?php if ($variant === 'load-more') : ?>
        <ul class="agency-ui-pagination__list agency-ui-pagination__list--load-more">
            <li class="agency-ui-pagination__item">
                <a class="agency-ui-pagination__load-more" href="<?php echo $loadMoreUrl; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>"<?php echo $busy ? ' aria-busy="true"' : ''; ?>>
                    <?php echo $loadMoreLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
                </a>
            </li>
        </ul>
        <?php if ($noscriptPlain !== '') : ?>
            <p class="agency-ui-pagination__noscript"><?php echo $noscript; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
        <?php endif; ?>
    <?php else : ?>
        <ul class="agency-ui-pagination__list">
            <li class="agency-ui-pagination__item agency-ui-pagination__item--step">
                <?php if ($showPrevious) : ?>
                    <a class="agency-ui-pagination__control" href="<?php echo $previousUrl; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>"><?php echo $previousLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></a>
                <?php else : ?>
                    <span class="agency-ui-pagination__control agency-ui-pagination__control--disabled"><?php echo $previousLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                <?php endif; ?>
            </li>

            <?php foreach ($pages as $page) : ?>
                <?php if ($page['ellipsis']) : ?>
                    <li class="agency-ui-pagination__item agency-ui-pagination__item--ellipsis">
                        <span class="agency-ui-pagination__ellipsis" aria-hidden="true">…</span>
                    </li>
                <?php else : ?>
                    <?php
                    $isCurrent = (bool) $page['current'];
                    $label = (string) $page['label'];
                    $url = (string) $page['url'];
                    $pageLabel = preg_match('/^\d+$/', $label) ? sprintf('Page %s', $label) : $label;
                    ?>
                    <li class="agency-ui-pagination__item agency-ui-pagination__item--page"<?php echo $isCurrent ? ' data-current="true"' : ''; ?>>
                        <?php if ($url !== '') : ?>
                            <a class="agency-ui-pagination__page" href="<?php echo esc_url($url); ?>" aria-label="<?php echo esc_attr($pageLabel); ?>"<?php echo $isCurrent ? ' aria-current="page"' : ''; ?>><?php echo esc_html($label); ?></a>
                        <?php else : ?>
                            <span class="agency-ui-pagination__page"<?php echo $isCurrent ? ' aria-current="page"' : ''; ?>><?php echo esc_html($label); ?></span>
                        <?php endif; ?>
                    </li>
                <?php endif; ?>
            <?php endforeach; ?>

            <li class="agency-ui-pagination__item agency-ui-pagination__item--step">
                <?php if ($showNext) : ?>
                    <a class="agency-ui-pagination__control" href="<?php echo $nextUrl; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>"><?php echo $nextLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></a>
                <?php else : ?>
                    <span class="agency-ui-pagination__control agency-ui-pagination__control--disabled"><?php echo $nextLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                <?php endif; ?>
            </li>
        </ul>
    <?php endif; ?>
</nav>
