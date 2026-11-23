<?php
/**
 * Rating render template.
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

$variant = (string) ($args['variant'] ?? 'stars');
$state = (string) ($args['state'] ?? 'default');
$tone = (string) ($args['tone'] ?? 'success');
$value = (float) ($args['value'] ?? 4.6);
$max = max(1, (int) ($args['max'] ?? 5));
$name = (string) ($args['name'] ?? 'rating');
$histogram = is_array($args['histogram'] ?? null) ? $args['histogram'] : [
    ['stars' => 5, 'count' => 22, 'href' => ''],
    ['stars' => 4, 'count' => 3, 'href' => ''],
    ['stars' => 3, 'count' => 1, 'href' => ''],
    ['stars' => 2, 'count' => 1, 'href' => ''],
    ['stars' => 1, 'count' => 1, 'href' => ''],
];

$score = $text('score');
$count = $text('count');
$countShort = $text('countShort');
$title = $text('title');
$legend = $text('legend');
$emptyLabel = $text('emptyLabel');
$ariaOverride = (string) ($args['ariaLabel'] ?? '');

$scoreRaw = trim(wp_strip_all_tags((string) ($args['score'] ?? '4.6')));
$countRaw = trim(wp_strip_all_tags((string) ($args['count'] ?? '28 ratings')));

$percent = $max > 0 ? max(0.0, min(100.0, ($value / $max) * 100)) : 0.0;
$percentLabel = rtrim(rtrim(number_format($percent, 2, '.', ''), '0'), '.');
$percentLabel = $percentLabel !== '' ? $percentLabel : '0';

$isInput = $variant === 'input';
$isPanel = $variant === 'panel';
$isEmpty = $state === 'empty' && !$isInput;

if ($ariaOverride !== '') {
    $accessibleLabel = $ariaOverride;
} elseif ($isEmpty) {
    $accessibleLabel = wp_strip_all_tags($emptyLabel);
} else {
    $accessibleLabel = sprintf('Rated %s out of %s', $scoreRaw !== '' ? $scoreRaw : '0', (string) $max);
    if ($countRaw !== '') {
        $accessibleLabel .= ' from ' . $countRaw;
    }
}

$tag = $isPanel ? 'div' : ($isInput ? 'fieldset' : 'span');

$attributes = $wrapper_attributes;
if (!$isPanel && !$isInput) {
    $attributes .= ' role="img" aria-label="' . esc_attr($accessibleLabel) . '"';
}

$starRow = static function (string $iconName) use ($icon, $max): string {
    $output = '';
    for ($index = 0; $index < $max; $index++) {
        $output .= $icon($iconName);
    }

    return $output;
};

$histogramTotal = 0;
foreach ($histogram as $row) {
    if (is_array($row)) {
        $histogramTotal += max(0, (int) ($row['count'] ?? 0));
    }
}
$histogramTotal = max(1, $histogramTotal);
?>
<<?php echo $tag; ?> <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <?php if ($isInput) : ?>
        <legend class="agency-ui-rating__legend"><?php echo $legend; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></legend>
        <div class="agency-ui-rating__input-stars">
            <?php for ($step = $max; $step >= 1; $step--) : ?>
                <?php $checked = (int) round($value) === $step; ?>
                <label class="agency-ui-rating__input-label">
                    <input
                        class="agency-ui-rating__input-radio"
                        type="radio"
                        name="<?php echo esc_attr($name); ?>"
                        value="<?php echo esc_attr((string) $step); ?>"
                        <?php echo $checked ? 'checked' : ''; ?>
                    >
                    <span class="agency-ui-rating__input-star" aria-hidden="true"><?php echo $icon('star-filled'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                    <span class="agency-ui-sr-only"><?php echo esc_html(sprintf('%s out of %s', (string) $step, (string) $max)); ?></span>
                </label>
            <?php endfor; ?>
        </div>
    <?php elseif ($isPanel) : ?>
        <?php if ($title !== '') : ?>
            <h3 class="agency-ui-rating__panel-heading"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></h3>
        <?php endif; ?>

        <div class="agency-ui-rating__panel-summary">
            <?php if ($isEmpty) : ?>
                <span class="agency-ui-rating__empty-label"><?php echo $emptyLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            <?php else : ?>
                <span class="agency-ui-rating__panel-score"><?php echo $score; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                <span class="agency-ui-rating__stars" aria-hidden="true" style="--agency-ui-rating-value:<?php echo esc_attr($percentLabel); ?>%">
                    <span class="agency-ui-rating__stars-empty"><?php echo $starRow('star'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                    <span class="agency-ui-rating__stars-fill"><?php echo $starRow('star-filled'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                </span>
                <?php if ($count !== '') : ?>
                    <span class="agency-ui-rating__panel-meta"><?php echo $count; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                <?php endif; ?>
            <?php endif; ?>
        </div>

        <?php if (!$isEmpty && $histogram !== []) : ?>
            <ul class="agency-ui-rating__bars">
                <?php foreach ($histogram as $row) : ?>
                    <?php
                    if (!is_array($row)) {
                        continue;
                    }
                    $rowStars = max(1, (int) ($row['stars'] ?? 0));
                    $rowCount = max(0, (int) ($row['count'] ?? 0));
                    $rowHref = isset($row['href']) && is_scalar($row['href']) ? trim((string) $row['href']) : '';
                    $rowPercent = rtrim(rtrim(number_format(min(100, ($rowCount / $histogramTotal) * 100), 2, '.', ''), '0'), '.');
                    $rowPercent = $rowPercent !== '' ? $rowPercent : '0';
                    $rowTag = $rowHref !== '' ? 'a' : 'div';
                    ?>
                    <li class="agency-ui-rating__bar-row">
                        <<?php echo $rowTag; ?> class="agency-ui-rating__bar-link"
                            <?php echo $rowHref !== '' ? 'href="' . esc_url($rowHref) . '"' : ''; ?>
                        >
                            <span class="agency-ui-rating__bar-label"><?php echo esc_html(sprintf('%d★', $rowStars)); ?></span>
                            <span class="agency-ui-rating__bar-track">
                                <span class="agency-ui-rating__bar-fill" style="--agency-ui-rating-value:<?php echo esc_attr($rowPercent); ?>%"></span>
                            </span>
                            <span class="agency-ui-rating__bar-count"><?php echo esc_html((string) $rowCount); ?></span>
                        </<?php echo $rowTag; ?>>
                    </li>
                <?php endforeach; ?>
            </ul>
        <?php endif; ?>
    <?php elseif ($variant === 'chip') : ?>
        <span class="agency-ui-rating__chip-score" aria-hidden="true"><?php echo $score; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        <span class="agency-ui-rating__chip-star" aria-hidden="true"><?php echo $icon('star-filled'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
        <?php if ($countShort !== '') : ?>
            <span class="agency-ui-rating__chip-count" aria-hidden="true"><?php echo $countShort; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        <?php endif; ?>
    <?php elseif ($isEmpty) : ?>
        <span class="agency-ui-rating__empty-label"><?php echo $emptyLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
    <?php else : ?>
        <span class="agency-ui-rating__stars" aria-hidden="true" style="--agency-ui-rating-value:<?php echo esc_attr($percentLabel); ?>%">
            <span class="agency-ui-rating__stars-empty"><?php echo $starRow('star'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
            <span class="agency-ui-rating__stars-fill"><?php echo $starRow('star-filled'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
        </span>
        <span class="agency-ui-rating__text" aria-hidden="true"><?php echo $score; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        <?php if ($variant === 'compact' && $countShort !== '') : ?>
            <span class="agency-ui-rating__count" aria-hidden="true">(<?php echo $countShort; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>)</span>
        <?php elseif ($count !== '') : ?>
            <span class="agency-ui-rating__count" aria-hidden="true"><?php echo $count; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        <?php endif; ?>
    <?php endif; ?>
</<?php echo $tag; ?>>
