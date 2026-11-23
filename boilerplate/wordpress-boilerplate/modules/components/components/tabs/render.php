<?php
/**
 * Tabs render template.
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

$variant = (string) ($args['variant'] ?? 'underline');
$scroll = (bool) ($args['scroll'] ?? false);
$selected = (bool) ($args['selected'] ?? false);
$selectedPreview = (bool) ($args['selectedPreview'] ?? false);
$selectedIndex = max(0, (int) ($args['selectedIndex'] ?? 0));

$ariaLabel = $text('ariaLabel');
$scrollHint = $text('scrollHint');
$scrollHintPlain = trim(wp_strip_all_tags(html_entity_decode($scrollHint, ENT_QUOTES, 'UTF-8')));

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

$rawTabs = $resolveArray('tabs');
$tabs = [];
foreach ($rawTabs as $tab) {
    if (!is_array($tab)) {
        $tab = ['label' => (string) $tab];
    }
    $label = trim((string) ($tab['label'] ?? ''));
    if ($label === '') {
        continue;
    }
    $tabs[] = [
        'label' => $label,
        'panel' => (string) ($tab['panel'] ?? ''),
    ];
}

$count = count($tabs);
if ($count > 0 && $selectedIndex > $count - 1) {
    $selectedIndex = $count - 1;
}
$showScrollHint = ($scroll || $variant === 'chips') && $scrollHintPlain !== '';
$emitSelected = $selected || $selectedPreview;

$GLOBALS['agency_ui_tabs_seq'] = (int) ($GLOBALS['agency_ui_tabs_seq'] ?? 0) + 1;
$baseId = 'agency-ui-tabs-' . (int) $GLOBALS['agency_ui_tabs_seq'];
?>
<div <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by Support::attributes(). ?>>
    <?php if ($count > 0) : ?>
        <div class="agency-ui-tabs__list" role="tablist" aria-label="<?php echo $ariaLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>">
            <?php foreach ($tabs as $index => $tab) : ?>
                <?php
                $isSelected = $index === $selectedIndex;
                $tabId = $baseId . '-tab-' . ($index + 1);
                $panelId = $baseId . '-panel-' . ($index + 1);
                ?>
                <button
                    class="agency-ui-tabs__tab"
                    type="button"
                    role="tab"
                    id="<?php echo esc_attr($tabId); ?>"
                    aria-selected="<?php echo $isSelected ? 'true' : 'false'; ?>"
                    aria-controls="<?php echo esc_attr($panelId); ?>"
                    tabindex="<?php echo $isSelected ? '0' : '-1'; ?>"
                    <?php echo $isSelected && $emitSelected ? 'data-selected="true"' : ''; ?>
                ><?php echo esc_html((string) $tab['label']); ?></button>
            <?php endforeach; ?>
        </div>

        <?php foreach ($tabs as $index => $tab) : ?>
            <?php
            $isSelected = $index === $selectedIndex;
            $tabId = $baseId . '-tab-' . ($index + 1);
            $panelId = $baseId . '-panel-' . ($index + 1);
            $panel = trim((string) $tab['panel']);
            ?>
            <section
                class="agency-ui-tabs__panel"
                role="tabpanel"
                id="<?php echo esc_attr($panelId); ?>"
                aria-labelledby="<?php echo esc_attr($tabId); ?>"
                tabindex="0"
                <?php echo $isSelected ? '' : 'hidden'; ?>
            >
                <h3 class="agency-ui-tabs__panel-title"><?php echo esc_html((string) $tab['label']); ?></h3>
                <?php if ($panel !== '') : ?>
                    <div class="agency-ui-tabs__panel-body"><?php echo wp_kses_post($panel); ?></div>
                <?php endif; ?>
            </section>
        <?php endforeach; ?>

        <?php if ($showScrollHint) : ?>
            <p class="agency-ui-tabs__scroll-hint"><?php echo $scrollHint; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
        <?php endif; ?>
    <?php endif; ?>
</div>
