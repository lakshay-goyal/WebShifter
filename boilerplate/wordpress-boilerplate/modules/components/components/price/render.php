<?php
/**
 * Price render template.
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

$variant = (string) ($args['variant'] ?? 'standard');
$state = (string) ($args['state'] ?? 'default');
$as = (string) ($args['as'] ?? 'p');
$currentValue = (string) ($args['currentValue'] ?? '');
$compareValue = (string) ($args['compareValue'] ?? '');
$showLabels = (bool) ($args['showLabels'] ?? true);

$tag = in_array($as, ['p', 'div', 'span'], true) ? $as : 'p';

$current = $text('current');
$compare = $text('compare');
$off = $text('off');
$save = $text('save');
$emi = $text('emi');
$free = $text('free');
$note = $text('note');

$hasCurrent = $current !== '';
$hasCompare = $compare !== '';
$hasFree = $free !== '';
$hasLabels = $showLabels && $hasCurrent && $hasCompare && !$hasFree;

/* Only numeric-looking machine values become a <data> element. */
$currentData = preg_match('/^[0-9][0-9.,]*$/', $currentValue) === 1 ? $currentValue : '';
$compareData = preg_match('/^[0-9][0-9.,]*$/', $compareValue) === 1 ? $compareValue : '';
?>
<<?php echo $tag; ?> <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <?php if ($hasLabels) : ?>
        <span class="agency-ui-sr-only"><?php echo $text('saleLabel'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
    <?php endif; ?>

    <?php if ($hasFree) : ?>
        <span class="agency-ui-price__free"><?php echo $free; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
    <?php elseif ($hasCurrent) : ?>
        <span class="agency-ui-price__current">
            <?php if ($currentData !== '') : ?>
                <data value="<?php echo esc_attr($currentData); ?>"><?php echo $current; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></data>
            <?php else : ?>
                <?php echo $current; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
            <?php endif; ?>
        </span>
    <?php endif; ?>

    <?php if ($hasCompare) : ?>
        <?php if ($hasLabels) : ?>
            <span class="agency-ui-sr-only"><?php echo $text('regularLabel'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
        <?php endif; ?>
        <s class="agency-ui-price__compare">
            <?php if ($compareData !== '') : ?>
                <data value="<?php echo esc_attr($compareData); ?>"><?php echo $compare; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></data>
            <?php else : ?>
                <?php echo $compare; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
            <?php endif; ?>
        </s>
    <?php endif; ?>

    <?php if ($off !== '') : ?>
        <span class="agency-ui-price__off"><?php echo $off; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
    <?php endif; ?>

    <?php if ($save !== '') : ?>
        <span class="agency-ui-price__save"><?php echo $save; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
    <?php endif; ?>

    <?php if ($emi !== '') : ?>
        <span class="agency-ui-price__emi"><?php echo $emi; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text() with the html format. ?></span>
    <?php endif; ?>

    <?php if ($note !== '') : ?>
        <span class="agency-ui-price__note"><?php echo $note; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
    <?php endif; ?>
</<?php echo $tag; ?>>
