<?php
/**
 * Disclosure navigation render template.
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

$open = (bool) ($args['open'] ?? false);
$openPreview = (bool) ($args['openPreview'] ?? false);
$expanded = $open || $openPreview;
$iconName = (string) ($args['iconName'] ?? 'chevron-down');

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

$summary = $text('summary');
$ariaLabel = $text('ariaLabel');
$rawLinks = $resolveArray('links');

$links = [];
foreach ($rawLinks as $link) {
    if (!is_array($link)) {
        $link = ['label' => (string) $link];
    }
    $label = trim((string) ($link['label'] ?? ''));
    if ($label === '') {
        continue;
    }
    $links[] = [
        'label' => $label,
        'url' => (string) ($link['url'] ?? ''),
        'current' => (bool) ($link['current'] ?? false),
    ];
}

$GLOBALS['agency_ui_disclosure_nav_seq'] = (int) ($GLOBALS['agency_ui_disclosure_nav_seq'] ?? 0) + 1;
$panelId = 'agency-ui-disclosure-nav-panel-' . (int) $GLOBALS['agency_ui_disclosure_nav_seq'];
?>
<nav <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by Support::attributes(). ?> aria-label="<?php echo $ariaLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>">
    <div class="agency-ui-disclosure-nav__group">
        <button
            class="agency-ui-disclosure-nav__trigger"
            type="button"
            aria-expanded="<?php echo $expanded ? 'true' : 'false'; ?>"
            aria-controls="<?php echo esc_attr($panelId); ?>"
        >
            <span class="agency-ui-disclosure-nav__summary"><?php echo $summary; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            <span class="agency-ui-disclosure-nav__marker" aria-hidden="true"><?php echo $icon($iconName); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
        </button>

        <div class="agency-ui-disclosure-nav__panel" id="<?php echo esc_attr($panelId); ?>"<?php echo $expanded ? '' : ' hidden'; ?>>
            <?php if ($links !== []) : ?>
                <ul class="agency-ui-disclosure-nav__list">
                    <?php foreach ($links as $link) : ?>
                        <li class="agency-ui-disclosure-nav__item">
                            <?php if ($link['url'] !== '') : ?>
                                <a class="agency-ui-disclosure-nav__link" href="<?php echo esc_url((string) $link['url']); ?>"<?php echo $link['current'] ? ' aria-current="page"' : ''; ?>><?php echo esc_html((string) $link['label']); ?></a>
                            <?php else : ?>
                                <span class="agency-ui-disclosure-nav__link"<?php echo $link['current'] ? ' aria-current="page"' : ''; ?>><?php echo esc_html((string) $link['label']); ?></span>
                            <?php endif; ?>
                        </li>
                    <?php endforeach; ?>
                </ul>
            <?php endif; ?>
        </div>
    </div>
</nav>
