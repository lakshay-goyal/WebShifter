<?php
/**
 * Drawer render template.
 *
 * A server-rendered visual fixture. The application owns opening, focus
 * trapping, Escape dismissal, focus return and swipe behavior.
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

$variant = (string) ($args['variant'] ?? 'end');
$openDialog = (string) ($args['openDialog'] ?? '');
$showClose = (bool) ($args['showClose'] ?? true);
$closeIcon = (string) ($args['closeIcon'] ?? 'close');

$title = $text('title');
$description = $text('description');
$body = $text('body');
$itemTitle = $text('itemTitle');
$itemMeta = $text('itemMeta');
$itemPrice = $text('itemPrice');
$itemMediaAlt = $text('itemMediaAlt');
$itemMediaUrl = (string) ($args['itemMediaUrl'] ?? '');
$summaryLabel = $text('summaryLabel');
$summaryValue = $text('summaryValue');
$totalLabel = $text('totalLabel');
$totalValue = $text('totalValue');
$note = $text('note');
$nav = $text('nav');

$primaryLabel = (string) ($args['primaryLabel'] ?? 'Checkout');
$secondaryLabel = (string) ($args['secondaryLabel'] ?? 'Continue shopping');
$closeLabel = (string) ($args['closeLabel'] ?? 'Close drawer');

$isBottom = $variant === 'bottom';
$isCart = $variant === 'cart';
$isNav = $variant === 'start' || $variant === 'full';

if ($title === '') {
    $title = 'Drawer';
}

$uid = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-drawer-') : uniqid('agency-ui-drawer-');
$titleId = $uid . '-title';
$descriptionId = $uid . '-description';

$attributes = $wrapper_attributes;
$attributes .= ' role="dialog" aria-modal="true" aria-labelledby="' . esc_attr($titleId) . '"';
if ($description !== '') {
    $attributes .= ' aria-describedby="' . esc_attr($descriptionId) . '"';
}
if ($openDialog !== '') {
    $attributes .= ' id="' . esc_attr($openDialog) . '"';
}

$closeMarkup = '';
if ($showClose) {
    $closeMarkup = $component('button', [
        'label' => $closeLabel !== '' ? $closeLabel : 'Close drawer',
        'iconName' => $closeIcon,
        'iconPosition' => 'start',
        'iconOnly' => true,
        'variant' => 'ghost',
        'size' => 'sm',
        'attrs' => [
            'data-dialog-close' => true,
            'class' => 'agency-ui-drawer__close',
        ],
    ]);
}

$footerMarkup = '';
if ($isCart || $primaryLabel !== '' || $secondaryLabel !== '') {
    ob_start();
    ?>
    <div class="agency-ui-drawer__footer">
        <?php if ($isCart) : ?>
            <div class="agency-ui-drawer__summary">
                <div class="agency-ui-drawer__summary-row">
                    <span><?php echo $summaryLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                    <span><?php echo $summaryValue; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                </div>
                <div class="agency-ui-drawer__summary-row agency-ui-drawer__summary-row--total">
                    <span><?php echo $totalLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                    <span><?php echo $totalValue; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                </div>
            </div>
        <?php endif; ?>
        <?php if ($primaryLabel !== '') : ?>
            <?php
            echo $component('button', [
                'label' => $primaryLabel,
                'variant' => 'primary',
                'block' => true,
            ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- nested component output.
            ?>
        <?php endif; ?>
        <?php if ($secondaryLabel !== '') : ?>
            <?php
            echo $component('button', [
                'label' => $secondaryLabel,
                'variant' => 'ghost',
                'block' => true,
                'attrs' => [
                    'data-dialog-close' => true,
                ],
            ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- nested component output.
            ?>
        <?php endif; ?>
    </div>
    <?php
    $footerMarkup = (string) ob_get_clean();
}
?>
<div <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <?php if ($isBottom) : ?>
        <span class="agency-ui-drawer__handle" aria-hidden="true"></span>
    <?php endif; ?>

    <div class="agency-ui-drawer__header">
        <div class="agency-ui-drawer__heading">
            <h2 class="agency-ui-drawer__title" id="<?php echo esc_attr($titleId); ?>"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></h2>
            <?php if ($description !== '') : ?>
                <p class="agency-ui-drawer__description" id="<?php echo esc_attr($descriptionId); ?>"><?php echo $description; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
            <?php endif; ?>
        </div>
        <?php echo $closeMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- nested component output. ?>
    </div>

    <div class="agency-ui-drawer__body">
        <?php if ($isNav && $nav !== '') : ?>
            <nav class="agency-ui-drawer__nav" aria-label="Drawer navigation">
                <?php echo $nav; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text() with wp_kses_post. ?>
            </nav>
        <?php endif; ?>

        <?php echo $body; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>

        <?php if ($isCart) : ?>
            <ul class="agency-ui-drawer__items">
                <li class="agency-ui-drawer__item">
                    <span class="agency-ui-drawer__item-media">
                        <?php if ($itemMediaUrl !== '') : ?>
                            <img src="<?php echo esc_url($itemMediaUrl); ?>" alt="<?php echo $itemMediaAlt; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>" width="64" height="64">
                        <?php else : ?>
                            <?php echo $icon('bag'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                        <?php endif; ?>
                    </span>
                    <span class="agency-ui-drawer__item-copy">
                        <span class="agency-ui-drawer__item-title"><?php echo $itemTitle; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                        <span class="agency-ui-drawer__item-meta"><?php echo $itemMeta; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                    </span>
                    <span class="agency-ui-drawer__item-price"><?php echo $itemPrice; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                </li>
            </ul>
            <?php if ($note !== '') : ?>
                <p class="agency-ui-drawer__note"><?php echo $note; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
            <?php endif; ?>
        <?php endif; ?>
    </div>

    <?php echo $footerMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- template markup escaped above. ?>
</div>
