<?php
/**
 * Cart item render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 * @var callable $component
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? 'row');
$state = (string) ($args['state'] ?? 'default');
$lineKey = (string) ($args['lineKey'] ?? '');
$quantity = (float) ($args['quantity'] ?? 1);
$min = (float) ($args['min'] ?? 1);
$max = (float) ($args['max'] ?? 10);
$savedForLater = (bool) ($args['savedForLater'] ?? false);
$options = is_array($args['options'] ?? null) ? $args['options'] : [];
$showQuantitySelector = (bool) ($args['showQuantitySelector'] ?? true);

$title = $text('title');
$titleRaw = trim(wp_strip_all_tags((string) ($args['title'] ?? '')));
$urlRaw = trim((string) ($args['url'] ?? ''));
$imageSrc = trim((string) ($args['imageSrc'] ?? ''));
$imageAlt = trim((string) ($args['imageAlt'] ?? ''));
$variantText = $text('variantText');
$unitPrice = $text('unitPrice');
$priceCurrentRaw = (string) ($args['priceCurrent'] ?? '');
$priceValueRaw = (string) ($args['priceValue'] ?? '');
$priceCompareRaw = (string) ($args['priceCompare'] ?? '');
$priceOffRaw = (string) ($args['priceOff'] ?? '');
$deliveryRaw = trim((string) ($args['delivery'] ?? ''));
$noteRaw = trim((string) ($args['note'] ?? ''));
$quantityPrefix = $text('quantityPrefix');
$quantityLabelRaw = trim((string) ($args['quantityLabel'] ?? 'Quantity'));
$saveLabel = $text('saveLabel');
$removeLabelRaw = trim((string) ($args['removeLabel'] ?? ''));

$formatNumber = static function (float $number): string {
    $formatted = rtrim(rtrim(number_format($number, 4, '.', ''), '0'), '.');

    return $formatted === '' || $formatted === '-' ? '0' : $formatted;
};

if ($max < $min) {
    $max = $min;
}

$productName = $titleRaw !== '' ? $titleRaw : 'this item';
$isMini = $variant === 'mini';
$isRemoved = $state === 'removed';
$isUnavailable = $state === 'unavailable';
$isUpdating = $state === 'updating';

$noteFallback = '';
if ($noteRaw === '') {
    $noteFallback = match ($state) {
        'unavailable' => 'No longer available — remove it to continue to checkout.',
        'failed' => 'We couldn’t update this line. Your cart still shows the previous quantity.',
        'removed' => 'Removed from your cart.',
        default => '',
    };
}
$noteText = $noteRaw !== '' ? $noteRaw : $noteFallback;

$removeAria = $removeLabelRaw !== '' ? $removeLabelRaw : sprintf('Remove %s from cart', $productName);
$lineKeyAttr = $lineKey !== '' ? ' data-line-key="' . esc_attr($lineKey) . '"' : '';

$attributes = $wrapper_attributes;
if ($isUpdating) {
    $attributes .= ' aria-busy="true"';
}

$priceMarkup = $component('price', [
    'variant' => 'compact',
    'state' => $isUnavailable ? 'unavailable' : 'default',
    'current' => $priceCurrentRaw,
    'currentValue' => $priceValueRaw,
    'compare' => $priceCompareRaw,
    'off' => $priceOffRaw,
    'showLabels' => true,
]);

$selectorDisabled = $isUnavailable || $isRemoved || $isUpdating;
$selectorMarkup = '';
if ($showQuantitySelector && !$isRemoved) {
    $fieldId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-cart-item-') : '';
    $selectorMarkup = $component('quantity-selector', [
        'variant' => 'inline',
        'size' => 'sm',
        'min' => $min,
        'max' => $max,
        'step' => 1,
        'value' => $quantity,
        'name' => $lineKey !== '' ? 'quantity[' . $lineKey . ']' : 'quantity',
        'fieldId' => $fieldId,
        'label' => $quantityLabelRaw,
        'hideLabel' => true,
        'help' => '',
        'error' => '',
        'busy' => $isUpdating,
        'disabled' => $selectorDisabled,
    ]);
}

$staticQuantity = '<span class="agency-ui-cart-item__quantity">'
    . $quantityPrefix . ' <data value="' . esc_attr($formatNumber($quantity)) . '">' . esc_html($formatNumber($quantity)) . '</data>'
    . '</span>';
?>
<article <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <div class="agency-ui-cart-item__media">
        <?php if ($imageSrc !== '') : ?>
            <img src="<?php echo esc_url($imageSrc); ?>" alt="<?php echo esc_attr($imageAlt); ?>" loading="lazy" decoding="async">
        <?php else : ?>
            <span class="agency-ui-cart-item__placeholder" aria-hidden="true"><?php echo $icon('package'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
        <?php endif; ?>
    </div>

    <div class="agency-ui-cart-item__details">
        <h3 class="agency-ui-cart-item__title">
            <?php if ($urlRaw !== '') : ?>
                <a href="<?php echo esc_url($urlRaw); ?>"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></a>
            <?php else : ?>
                <?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
            <?php endif; ?>
        </h3>

        <?php if ($options !== []) : ?>
            <dl class="agency-ui-cart-item__options">
                <?php foreach ($options as $option) : ?>
                    <?php
                    if (!is_array($option)) {
                        continue;
                    }
                    $optionLabel = isset($option['label']) && is_scalar($option['label']) ? trim((string) $option['label']) : '';
                    $optionValue = isset($option['value']) && is_scalar($option['value']) ? trim((string) $option['value']) : '';
                    if ($optionLabel === '' && $optionValue === '') {
                        continue;
                    }
                    ?>
                    <div>
                        <?php if ($optionLabel !== '') : ?>
                            <dt><?php echo esc_html($optionLabel); ?></dt>
                        <?php endif; ?>
                        <dd><?php echo esc_html($optionValue); ?></dd>
                    </div>
                <?php endforeach; ?>
            </dl>
        <?php elseif ($variantText !== '') : ?>
            <p class="agency-ui-cart-item__variant"><?php echo $variantText; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
        <?php endif; ?>

        <?php if ($isMini && $unitPrice !== '') : ?>
            <p class="agency-ui-cart-item__unit">
                <?php echo $quantityPrefix; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
                <data value="<?php echo esc_attr($formatNumber($quantity)); ?>"><?php echo esc_html($formatNumber($quantity)); ?></data>
                × <?php echo $unitPrice; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
            </p>
        <?php endif; ?>

        <?php if ($deliveryRaw !== '') : ?>
            <p class="agency-ui-cart-item__delivery">
                <span class="agency-ui-cart-item__meta-icon" aria-hidden="true"><?php echo $icon('truck'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                <span><?php echo esc_html($deliveryRaw); ?></span>
            </p>
        <?php endif; ?>

        <?php if ($noteText !== '') : ?>
            <p class="agency-ui-cart-item__note"><?php echo esc_html($noteText); ?></p>
        <?php endif; ?>

        <?php if (!$isMini && !$isRemoved) : ?>
            <div class="agency-ui-cart-item__price"><?php echo $priceMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the price component. ?></div>
        <?php endif; ?>
    </div>

    <div class="agency-ui-cart-item__actions">
        <?php if ($isMini && !$isRemoved) : ?>
            <div class="agency-ui-cart-item__price"><?php echo $priceMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the price component. ?></div>
        <?php endif; ?>

        <?php if ($selectorMarkup !== '') : ?>
            <div class="agency-ui-cart-item__quantity-control"><?php echo $selectorMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the quantity-selector component. ?></div>
        <?php else : ?>
            <?php echo $staticQuantity; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above. ?>
        <?php endif; ?>

        <?php if (!$savedForLater && !$isRemoved && !$isUnavailable) : ?>
            <button class="agency-ui-cart-item__save" type="button">
                <?php echo $saveLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
            </button>
        <?php endif; ?>

        <?php if (!$isRemoved) : ?>
            <button
                class="agency-ui-cart-item__remove"
                type="button"
                aria-label="<?php echo esc_attr($removeAria); ?>"
                <?php echo $lineKeyAttr; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above. ?>
            >
                <?php echo $icon('trash'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
            </button>
        <?php endif; ?>
    </div>
</article>
