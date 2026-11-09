<?php
/**
 * Variant picker render template.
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

$variant = (string) ($args['variant'] ?? 'chips');
$size = (string) ($args['size'] ?? 'md');
$selected = (string) ($args['selected'] ?? '');
$name = (string) ($args['name'] ?? 'variant');
$disabledGroup = (bool) ($args['disabled'] ?? false);
$fallbackSwatch = (string) ($args['swatchColor'] ?? '');
$fallbackImage = (string) ($args['image'] ?? '');
$note = trim((string) ($args['note'] ?? ''));
$options = is_array($args['options'] ?? null) ? $args['options'] : [
    ['value' => 'xs', 'label' => 'XS'],
    ['value' => 's', 'label' => 'S', 'selected' => true],
    ['value' => 'm', 'label' => 'M'],
    ['value' => 'l', 'label' => 'L', 'stock' => 'Sold out', 'disabled' => true],
];

$legend = $text('legend');
$legendText = trim(wp_strip_all_tags((string) ($args['legend'] ?? '')));

$baseId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-variant-') : 'agency-ui-variant-' . substr(md5($name . $selected), 0, 8);

$sanitizeColor = static function (string $color): string {
    $color = trim($color);
    if ($color === '') {
        return '';
    }

    return preg_match('/^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,24}|(?:rgb|hsl)a?\([0-9.,%\s\/]+\))$/', $color) === 1
        ? $color
        : '';
};

$isChecked = static function (array $option) use ($selected): bool {
    $value = isset($option['value']) && is_scalar($option['value']) ? (string) $option['value'] : '';
    if ($selected !== '') {
        return $value === $selected;
    }

    return !empty($option['selected']);
};

$attributes = $wrapper_attributes;
if ($disabledGroup) {
    $attributes .= ' disabled';
}
?>
<fieldset <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <legend class="agency-ui-variant-picker__legend"><?php echo $legend; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></legend>

    <?php if ($variant === 'dropdown') : ?>
        <select
            class="agency-ui-variant-picker__select"
            id="<?php echo esc_attr($baseId . '-select'); ?>"
            name="<?php echo esc_attr($name); ?>"
            aria-label="<?php echo esc_attr($legendText !== '' ? $legendText : $name); ?>"
            <?php echo $disabledGroup ? 'disabled' : ''; ?>
        >
            <?php foreach ($options as $option) : ?>
                <?php
                if (!is_array($option)) {
                    continue;
                }
                $optionValue = isset($option['value']) && is_scalar($option['value']) ? (string) $option['value'] : '';
                $optionLabel = isset($option['label']) && is_scalar($option['label']) ? (string) $option['label'] : $optionValue;
                $optionStock = isset($option['stock']) && is_scalar($option['stock']) ? trim((string) $option['stock']) : '';
                if ($optionLabel === '') {
                    $optionLabel = $optionValue;
                }
                $optionText = $optionLabel;
                if ($optionStock !== '') {
                    $optionText .= ' — ' . $optionStock;
                }
                ?>
                <option
                    value="<?php echo esc_attr($optionValue); ?>"
                    <?php echo $isChecked($option) ? 'selected' : ''; ?>
                    <?php echo !empty($option['disabled']) ? 'disabled' : ''; ?>
                ><?php echo esc_html($optionText); ?></option>
            <?php endforeach; ?>
        </select>
    <?php else : ?>
        <div class="agency-ui-variant-picker__options">
            <?php foreach ($options as $option) : ?>
                <?php
                if (!is_array($option)) {
                    continue;
                }
                $optionValue = isset($option['value']) && is_scalar($option['value']) ? (string) $option['value'] : '';
                $optionLabel = isset($option['label']) && is_scalar($option['label']) ? (string) $option['label'] : $optionValue;
                if ($optionLabel === '') {
                    $optionLabel = $optionValue;
                }
                $optionStock = isset($option['stock']) && is_scalar($option['stock']) ? trim((string) $option['stock']) : '';
                $optionPrice = isset($option['price']) && is_scalar($option['price']) ? trim((string) $option['price']) : '';
                $optionDisabled = !empty($option['disabled']);
                $optionSwatch = isset($option['swatch']) && is_scalar($option['swatch']) ? $sanitizeColor((string) $option['swatch']) : '';
                if ($optionSwatch === '') {
                    $optionSwatch = $sanitizeColor($fallbackSwatch);
                }
                $optionImage = isset($option['image']) && is_scalar($option['image']) ? trim((string) $option['image']) : '';
                if ($optionImage === '') {
                    $optionImage = $fallbackImage;
                }
                $optionId = $baseId . '-' . (preg_replace('/[^A-Za-z0-9_-]/', '-', $optionValue) ?: 'option');
                ?>
                <label class="agency-ui-variant-picker__choice">
                    <input
                        class="agency-ui-variant-picker__radio"
                        type="radio"
                        name="<?php echo esc_attr($name); ?>"
                        value="<?php echo esc_attr($optionValue); ?>"
                        id="<?php echo esc_attr($optionId); ?>"
                        <?php echo $isChecked($option) ? 'checked' : ''; ?>
                        <?php echo $optionDisabled ? 'disabled' : ''; ?>
                    >

                    <?php if ($variant === 'swatches') : ?>
                        <span
                            class="agency-ui-variant-picker__swatch"
                            aria-hidden="true"
                            <?php echo $optionSwatch !== '' ? 'style="--agency-ui-variant-swatch-color:' . esc_attr($optionSwatch) . '"' : ''; ?>
                        ></span>
                    <?php elseif ($variant === 'image-swatches') : ?>
                        <span class="agency-ui-variant-picker__image" aria-hidden="true">
                            <?php if ($optionImage !== '') : ?>
                                <img src="<?php echo esc_url($optionImage); ?>" alt="" width="96" height="96" loading="lazy" decoding="async">
                            <?php endif; ?>
                        </span>
                    <?php endif; ?>

                    <span class="agency-ui-variant-picker__label"><?php echo esc_html($optionLabel); ?></span>

                    <?php if ($optionPrice !== '') : ?>
                        <span class="agency-ui-variant-picker__price"><?php echo esc_html($optionPrice); ?></span>
                    <?php endif; ?>

                    <?php if ($optionStock !== '') : ?>
                        <span class="agency-ui-variant-picker__stock"><?php echo esc_html($optionStock); ?></span>
                    <?php endif; ?>
                </label>
            <?php endforeach; ?>
        </div>
    <?php endif; ?>

    <?php if ($note !== '') : ?>
        <p class="agency-ui-variant-picker__note"><?php echo esc_html($note); ?></p>
    <?php endif; ?>
</fieldset>
