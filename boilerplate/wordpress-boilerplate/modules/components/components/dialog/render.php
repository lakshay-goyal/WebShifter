<?php
/**
 * Dialog render template.
 *
 * A server-rendered visual fixture. The application owns opening, focus
 * trapping, Escape dismissal and focus return.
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

$variant = (string) ($args['variant'] ?? 'standard');
$iconName = (string) ($args['iconName'] ?? 'warning');
$closeIcon = (string) ($args['closeIcon'] ?? 'close');
$showClose = (bool) ($args['showClose'] ?? true);

$eyebrow = $text('eyebrow');
$title = $text('title');
$description = $text('description');
$body = $text('body');
$price = $text('price');
$comparePrice = $text('comparePrice');
$meta = $text('meta');
$mediaAlt = $text('mediaAlt');
$mediaUrl = (string) ($args['mediaUrl'] ?? '');

$primaryLabel = (string) ($args['primaryLabel'] ?? 'Got it');
$secondaryLabel = (string) ($args['secondaryLabel'] ?? 'Cancel');
$closeLabel = (string) ($args['closeLabel'] ?? 'Close dialog');

$isMedia = $variant === 'media';
$isConfirm = $variant === 'confirm';

if ($title === '') {
    $title = 'Dialog';
}

$uid = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-dialog-') : uniqid('agency-ui-dialog-');
$titleId = $uid . '-title';
$descriptionId = $uid . '-description';

$attributes = $wrapper_attributes;
$attributes .= ' role="dialog" aria-modal="true" aria-labelledby="' . esc_attr($titleId) . '"';
if ($description !== '') {
    $attributes .= ' aria-describedby="' . esc_attr($descriptionId) . '"';
}

$closeMarkup = '';
if ($showClose) {
    $closeMarkup = $component('button', [
        'label' => $closeLabel !== '' ? $closeLabel : 'Close dialog',
        'iconName' => $closeIcon,
        'iconPosition' => 'start',
        'iconOnly' => true,
        'variant' => 'ghost',
        'size' => 'sm',
        'attrs' => [
            'data-dialog-close' => true,
            'class' => 'agency-ui-dialog__close',
        ],
    ]);
}

$headerMarkup = static function () use ($eyebrow, $title, $titleId, $description, $descriptionId, $closeMarkup, $isConfirm, $iconName, $icon): string {
    ob_start();
    ?>
    <div class="agency-ui-dialog__header">
        <div class="agency-ui-dialog__heading">
            <?php if ($eyebrow !== '') : ?>
                <p class="agency-ui-dialog__eyebrow"><?php echo $eyebrow; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
            <?php endif; ?>
            <?php if ($isConfirm && $iconName !== '') : ?>
                <span class="agency-ui-dialog__icon" aria-hidden="true"><?php echo $icon($iconName); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
            <?php endif; ?>
            <h2 class="agency-ui-dialog__title" id="<?php echo esc_attr($titleId); ?>"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></h2>
            <?php if ($description !== '') : ?>
                <p class="agency-ui-dialog__description" id="<?php echo esc_attr($descriptionId); ?>"><?php echo $description; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
            <?php endif; ?>
        </div>
        <?php echo $closeMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- nested component output. ?>
    </div>
    <?php
    return (string) ob_get_clean();
};

$bodyMarkup = static function () use ($price, $comparePrice, $meta, $body): string {
    ob_start();
    ?>
    <div class="agency-ui-dialog__body">
        <?php if ($price !== '') : ?>
            <p class="agency-ui-dialog__price">
                <span><?php echo $price; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                <?php if ($comparePrice !== '') : ?>
                    <del><?php echo $comparePrice; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></del>
                <?php endif; ?>
            </p>
        <?php endif; ?>
        <?php if ($meta !== '') : ?>
            <p class="agency-ui-dialog__meta"><?php echo $meta; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
        <?php endif; ?>
        <?php echo $body; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
    </div>
    <?php
    return (string) ob_get_clean();
};

$footerMarkup = '';
if ($primaryLabel !== '' || $secondaryLabel !== '') {
    ob_start();
    ?>
    <div class="agency-ui-dialog__footer">
        <?php if ($secondaryLabel !== '') : ?>
            <?php
            echo $component('button', [
                'label' => $secondaryLabel,
                'variant' => 'outline',
                'attrs' => [
                    'data-dialog-close' => true,
                ],
            ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- nested component output.
            ?>
        <?php endif; ?>
        <?php if ($primaryLabel !== '') : ?>
            <?php
            echo $component('button', [
                'label' => $primaryLabel,
                'variant' => $isConfirm ? 'danger' : 'primary',
            ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- nested component output.
            ?>
        <?php endif; ?>
    </div>
    <?php
    $footerMarkup = (string) ob_get_clean();
}
?>
<div <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by WordPress or Support::attributes(). ?>>
    <?php if ($isMedia) : ?>
        <div class="agency-ui-dialog__media">
            <div class="agency-ui-dialog__media-visual">
                <?php if ($mediaUrl !== '') : ?>
                    <img src="<?php echo esc_url($mediaUrl); ?>" alt="<?php echo $mediaAlt; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>" width="640" height="480">
                <?php else : ?>
                    <span class="agency-ui-dialog__media-placeholder" aria-hidden="true"><?php echo $icon('bag'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                <?php endif; ?>
            </div>
            <div class="agency-ui-dialog__media-content">
                <?php echo $headerMarkup(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- template markup escaped above. ?>
                <?php echo $bodyMarkup(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- template markup escaped above. ?>
                <?php echo $footerMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- template markup escaped above. ?>
            </div>
        </div>
    <?php else : ?>
        <?php echo $headerMarkup(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- template markup escaped above. ?>
        <?php echo $bodyMarkup(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- template markup escaped above. ?>
        <?php echo $footerMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- template markup escaped above. ?>
    <?php endif; ?>
</div>
