<?php
/**
 * Purchase options render template.
 *
 * This template renders native form state only. It never starts a subscription,
 * adds a product to cart or asserts billing, renewal or availability behavior.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $component
 * @var callable $text
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? 'radio-cards');
$name = (string) ($args['name'] ?? 'purchase_option');
$options = is_array($args['options'] ?? null) ? $args['options'] : [];
$selected = (string) ($args['selected'] ?? '');
$disabledGroup = (bool) ($args['disabled'] ?? false);
$required = (bool) ($args['required'] ?? false);
$showDescription = (bool) ($args['showDescription'] ?? true);
$showPrice = (bool) ($args['showPrice'] ?? true);
$showMeta = (bool) ($args['showMeta'] ?? true);
$showBadge = (bool) ($args['showBadge'] ?? true);

$legend = $text('legend');
$note = $text('note');
$emptyLabel = $text('emptyLabel');
$baseId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-purchase-option-') : 'agency-ui-purchase-option';

$cleanOptions = [];
foreach ($options as $option) {
    if (!is_array($option) || !isset($option['value']) || !is_scalar($option['value'])) {
        continue;
    }
    $value = (string) $option['value'];
    if ($value === '') {
        continue;
    }
    $label = isset($option['label']) && is_scalar($option['label']) ? trim((string) $option['label']) : '';
    if ($label === '') {
        $label = $value;
    }
    $type = isset($option['type']) && is_scalar($option['type']) ? (string) $option['type'] : 'custom';
    if (!in_array($type, ['one-time', 'subscription', 'bundle', 'custom'], true)) {
        $type = 'custom';
    }
    $cleanOptions[] = [
        'value' => $value,
        'label' => $label,
        'type' => $type,
        'description' => isset($option['description']) && is_scalar($option['description']) ? (string) $option['description'] : '',
        'price' => isset($option['price']) && is_scalar($option['price']) ? (string) $option['price'] : '',
        'priceValue' => isset($option['priceValue']) && is_scalar($option['priceValue']) ? (string) $option['priceValue'] : '',
        'comparePrice' => isset($option['comparePrice']) && is_scalar($option['comparePrice']) ? (string) $option['comparePrice'] : '',
        'comparePriceValue' => isset($option['comparePriceValue']) && is_scalar($option['comparePriceValue']) ? (string) $option['comparePriceValue'] : '',
        'priceNote' => isset($option['priceNote']) && is_scalar($option['priceNote']) ? (string) $option['priceNote'] : '',
        'meta' => isset($option['meta']) && is_scalar($option['meta']) ? (string) $option['meta'] : '',
        'badge' => isset($option['badge']) && is_scalar($option['badge']) ? (string) $option['badge'] : '',
        'badgeTone' => isset($option['badgeTone']) && is_scalar($option['badgeTone']) ? (string) $option['badgeTone'] : 'neutral',
        'disabled' => !empty($option['disabled']),
    ];
}

$attributes = $wrapper_attributes;
if ($disabledGroup) {
    $attributes .= ' disabled';
}
$selectionRendered = false;
?>
<fieldset <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <legend class="agency-ui-purchase-options__legend"><?php echo $legend; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></legend>

    <?php if ($cleanOptions === []) : ?>
        <p class="agency-ui-purchase-options__empty"><?php echo $emptyLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php else : ?>
        <div class="agency-ui-purchase-options__list">
            <?php foreach ($cleanOptions as $index => $option) : ?>
                <?php
                $optionId = $baseId . '-' . $index;
                $descriptionId = $optionId . '-description';
                $metaId = $optionId . '-meta';
                $checked = !$selectionRendered && $selected !== '' && $selected === $option['value'];
                if ($checked) {
                    $selectionRendered = true;
                }
                $describedBy = [];
                if ($showDescription && $option['description'] !== '') {
                    $describedBy[] = $descriptionId;
                }
                if ($showMeta && $option['meta'] !== '') {
                    $describedBy[] = $metaId;
                }
                ?>
                <label class="agency-ui-purchase-options__option" data-option-type="<?php echo esc_attr($option['type']); ?>" for="<?php echo esc_attr($optionId); ?>">
                    <input
                        class="agency-ui-purchase-options__radio"
                        type="radio"
                        id="<?php echo esc_attr($optionId); ?>"
                        name="<?php echo esc_attr($name); ?>"
                        value="<?php echo esc_attr($option['value']); ?>"
                        <?php echo $checked ? 'checked' : ''; ?>
                        <?php echo ($disabledGroup || $option['disabled']) ? 'disabled' : ''; ?>
                        <?php echo $required ? 'required' : ''; ?>
                        <?php echo $describedBy !== [] ? 'aria-describedby="' . esc_attr(implode(' ', $describedBy)) . '"' : ''; ?>
                    >

                    <span class="agency-ui-purchase-options__content">
                        <span class="agency-ui-purchase-options__heading">
                            <span class="agency-ui-purchase-options__label"><?php echo esc_html($option['label']); ?></span>
                            <?php if ($showBadge && $option['badge'] !== '') : ?>
                                <?php
                                echo $component('badge', [
                                    'label' => $option['badge'],
                                    'tone' => $option['badgeTone'],
                                    'variant' => 'soft',
                                    'size' => 'xs',
                                ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the badge component.
                                ?>
                            <?php endif; ?>
                        </span>

                        <?php if ($showDescription && $option['description'] !== '') : ?>
                            <span class="agency-ui-purchase-options__description" id="<?php echo esc_attr($descriptionId); ?>"><?php echo esc_html($option['description']); ?></span>
                        <?php endif; ?>

                        <?php if ($showMeta && $option['meta'] !== '') : ?>
                            <span class="agency-ui-purchase-options__meta" id="<?php echo esc_attr($metaId); ?>"><?php echo esc_html($option['meta']); ?></span>
                        <?php endif; ?>
                    </span>

                    <?php if ($showPrice && ($option['price'] !== '' || $option['comparePrice'] !== '' || $option['priceNote'] !== '')) : ?>
                        <span class="agency-ui-purchase-options__price">
                            <?php
                            echo $component('price', [
                                'variant' => 'standard',
                                'as' => 'span',
                                'current' => $option['price'],
                                'currentValue' => $option['priceValue'],
                                'compare' => $option['comparePrice'],
                                'compareValue' => $option['comparePriceValue'],
                                'note' => $option['priceNote'],
                                'showLabels' => true,
                            ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the price component.
                            ?>
                        </span>
                    <?php endif; ?>
                </label>
            <?php endforeach; ?>
        </div>
    <?php endif; ?>

    <?php if ($note !== '') : ?>
        <div class="agency-ui-purchase-options__note"><?php echo $note; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text() with wp_kses_post. ?></div>
    <?php endif; ?>
</fieldset>
