<?php
/**
 * Data table render template.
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

$cellLabel = (bool) ($args['cellLabel'] ?? true);
$numeric = (bool) ($args['numeric'] ?? true);
$rowHeader = (bool) ($args['rowHeader'] ?? true);

$caption = $text('caption');
$empty = $text('empty');
$scrollLabelRaw = trim((string) ($args['scrollLabel'] ?? ''));
if ($scrollLabelRaw === '') {
    $scrollLabelRaw = html_entity_decode(wp_strip_all_tags($caption), ENT_QUOTES, 'UTF-8');
}
if ($scrollLabelRaw === '') {
    $scrollLabelRaw = 'Data table';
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

$columns = $resolveArray('columns');
$rows = $resolveArray('rows');

$normalizedColumns = [];
foreach ($columns as $column) {
    if (is_array($column)) {
        $normalizedColumns[] = [
            'label' => isset($column['label']) ? (string) $column['label'] : '',
            'numeric' => !empty($column['numeric']),
        ];
    } else {
        $normalizedColumns[] = [
            'label' => is_scalar($column) ? (string) $column : '',
            'numeric' => false,
        ];
    }
}

if ($normalizedColumns === [] && $rows !== []) {
    $firstRow = $rows[0];
    $derivedCount = is_array($firstRow) ? count($firstRow) : 1;
    for ($index = 0; $index < $derivedCount; $index++) {
        $normalizedColumns[] = ['label' => '', 'numeric' => false];
    }
}

$columnCount = max(1, count($normalizedColumns));

$normalizeCell = static function (mixed $cell): array {
    if (is_array($cell)) {
        return $cell;
    }

    return ['text' => is_scalar($cell) ? (string) $cell : ''];
};

$renderCellContent = static function (array $cell): string {
    $plain = isset($cell['text']) ? (string) $cell['text'] : (isset($cell['value']) ? (string) $cell['value'] : '');
    $html = isset($cell['html']) ? (string) $cell['html'] : '';
    $url = isset($cell['url']) ? (string) $cell['url'] : '';
    $content = $html !== '' ? wp_kses_post($html) : esc_html($plain);

    if ($url !== '') {
        return '<a class="agency-ui-table__link" href="' . esc_url($url) . '">' . $content . '</a>';
    }

    return $content;
};
?>
<div <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by the renderer. ?>>
    <div
        class="agency-ui-table__scroll"
        role="region"
        aria-label="<?php echo esc_attr($scrollLabelRaw); ?>"
        tabindex="0"
    >
        <table class="agency-ui-table__table">
            <?php if ($caption !== '') : ?>
                <caption class="agency-ui-table__caption"><?php echo $caption; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></caption>
            <?php endif; ?>

            <?php if ($normalizedColumns !== []) : ?>
                <thead>
                    <tr>
                        <?php foreach ($normalizedColumns as $column) : ?>
                            <?php $headingClass = 'agency-ui-table__heading'; ?>
                            <?php if ($numeric && $column['numeric']) : ?>
                                <?php $headingClass .= ' agency-ui-table__numeric'; ?>
                            <?php endif; ?>
                            <th scope="col" class="<?php echo esc_attr($headingClass); ?>">
                                <?php echo esc_html($column['label']); ?>
                            </th>
                        <?php endforeach; ?>
                    </tr>
                </thead>
            <?php endif; ?>

            <tbody>
                <?php if ($rows === []) : ?>
                    <tr>
                        <td class="agency-ui-table__empty" colspan="<?php echo (int) $columnCount; ?>">
                            <?php echo $empty; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
                        </td>
                    </tr>
                <?php else : ?>
                    <?php foreach ($rows as $row) : ?>
                        <?php $cells = is_array($row) ? array_values($row) : [$row]; ?>
                        <tr>
                            <?php foreach ($cells as $index => $rawCell) : ?>
                                <?php
                                $cell = $normalizeCell($rawCell);
                                $column = $normalizedColumns[$index] ?? ['label' => '', 'numeric' => false];
                                $cellNumeric = array_key_exists('numeric', $cell) ? (bool) $cell['numeric'] : $column['numeric'];
                                $cellClass = 'agency-ui-table__cell';
                                if ($numeric && $cellNumeric) {
                                    $cellClass .= ' agency-ui-table__numeric';
                                }
                                $label = array_key_exists('label', $cell) ? (string) $cell['label'] : $column['label'];
                                ?>
                                <?php if ((int) $index === 0 && $rowHeader) : ?>
                                    <th scope="row" class="<?php echo esc_attr($cellClass . ' agency-ui-table__row-heading'); ?>">
                                        <?php echo $renderCellContent($cell); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped inside the closure. ?>
                                    </th>
                                <?php else : ?>
                                    <td
                                        class="<?php echo esc_attr($cellClass); ?>"
                                        <?php if ($cellLabel && $label !== '') : ?>
                                            data-label="<?php echo esc_attr($label); ?>"
                                        <?php endif; ?>
                                    >
                                        <?php echo $renderCellContent($cell); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped inside the closure. ?>
                                    </td>
                                <?php endif; ?>
                            <?php endforeach; ?>
                        </tr>
                    <?php endforeach; ?>
                <?php endif; ?>
            </tbody>
        </table>
    </div>
</div>
