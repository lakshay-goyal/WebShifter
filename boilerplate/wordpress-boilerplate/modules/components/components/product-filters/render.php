<?php
/**
 * Product filters render template.
 *
 * @var array<string, mixed> $args
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 */

if (!defined('ABSPATH')) {
    exit;
}

$layout = (string) ($args['layout'] ?? 'sidebar');
$collapsible = (bool) ($args['collapsible'] ?? true);
$showCounts = (bool) ($args['showCounts'] ?? true);
$showPrice = (bool) ($args['showPrice'] ?? true);
$showRating = (bool) ($args['showRating'] ?? true);
$showStock = (bool) ($args['showStock'] ?? true);
$showCategories = (bool) ($args['showCategories'] ?? true);
$showAttributes = (bool) ($args['showAttributes'] ?? true);
$showActive = (bool) ($args['showActive'] ?? true);
$showSort = (bool) ($args['showSort'] ?? false);
$openFirst = (bool) ($args['openFirst'] ?? true);
$sticky = (bool) ($args['sticky'] ?? false);

$actionUrl = trim((string) ($args['actionUrl'] ?? ''));
$heading = $text('heading');
$resultLabel = $text('resultLabel');
$groups = is_array($args['groups'] ?? null) ? $args['groups'] : [];
$active = is_array($args['active'] ?? null) ? $args['active'] : [];
$clearUrl = trim((string) ($args['clearUrl'] ?? ''));
$applyLabel = $text('applyLabel');
$clearLabel = $text('clearLabel');
$sortLabel = $text('sortLabel');
$sortOptions = is_array($args['sortOptions'] ?? null) ? $args['sortOptions'] : [];
$hiddenFields = is_array($args['hiddenFields'] ?? null) ? $args['hiddenFields'] : [];
$emptyLabel = $text('emptyLabel');

$sortId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-filters-sort-') : 'agency-ui-filters-sort';
$renderedGroups = 0;

$shouldRender = static function (array $group) use ($showPrice, $showRating, $showStock, $showCategories, $showAttributes): bool {
    $id = (string) ($group['id'] ?? '');
    $type = (string) ($group['type'] ?? 'checkbox');

    if ($id === 'price' || $type === 'range') {
        return $showPrice;
    }
    if ($id === 'rating' || $type === 'rating') {
        return $showRating;
    }
    if ($id === 'stock') {
        return $showStock;
    }
    if ($id === 'category') {
        return $showCategories;
    }
    if (str_starts_with($id, 'attribute_')) {
        return $showAttributes;
    }

    return true;
};

$attributes = $wrapper_attributes . ' data-agency-commerce-filters-panel';
?>
<form <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?> method="get" action="<?php echo esc_url($actionUrl); ?>" data-agency-commerce-filters>
    <div class="agency-ui-product-filters__header">
        <?php if ($heading !== '') : ?>
            <h2 class="agency-ui-product-filters__heading"><?php echo $heading; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></h2>
        <?php endif; ?>
        <?php if ($resultLabel !== '') : ?>
            <p class="agency-ui-product-filters__result"><?php echo $resultLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
        <?php endif; ?>
    </div>

    <?php foreach ($hiddenFields as $field) : ?>
        <?php
        if (!is_array($field) || !isset($field['name'])) {
            continue;
        }
        $fieldName = (string) $field['name'];
        $fieldValue = isset($field['value']) && is_scalar($field['value']) ? (string) $field['value'] : '';
        if ($fieldName === '') {
            continue;
        }
        ?>
        <input type="hidden" name="<?php echo esc_attr($fieldName); ?>" value="<?php echo esc_attr($fieldValue); ?>">
    <?php endforeach; ?>

    <?php if ($showActive && $active !== []) : ?>
        <div class="agency-ui-product-filters__active">
            <?php foreach ($active as $chip) : ?>
                <?php
                if (!is_array($chip)) {
                    continue;
                }
                $chipLabel = (string) ($chip['label'] ?? '');
                $removeUrl = (string) ($chip['removeUrl'] ?? '');
                if ($chipLabel === '') {
                    continue;
                }
                ?>
                <a class="agency-ui-product-filters__chip" href="<?php echo esc_url($removeUrl); ?>" aria-label="<?php echo esc_attr(sprintf(__('Remove %s filter', 'agency-components'), $chipLabel)); ?>">
                    <span><?php echo esc_html($chipLabel); ?></span>
                    <?php echo $icon('close'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                </a>
            <?php endforeach; ?>
        </div>
    <?php endif; ?>

    <?php if ($showSort && $sortOptions !== []) : ?>
        <div class="agency-ui-product-filters__sort">
            <label class="agency-ui-product-filters__legend" for="<?php echo esc_attr($sortId); ?>"><?php echo $sortLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
            <select class="agency-ui-product-filters__select" id="<?php echo esc_attr($sortId); ?>" name="orderby">
                <?php foreach ($sortOptions as $option) : ?>
                    <?php
                    if (!is_array($option)) {
                        continue;
                    }
                    $value = (string) ($option['value'] ?? '');
                    $label = (string) ($option['label'] ?? $value);
                    ?>
                    <option value="<?php echo esc_attr($value); ?>" <?php echo !empty($option['selected']) ? 'selected' : ''; ?>><?php echo esc_html($label); ?></option>
                <?php endforeach; ?>
            </select>
        </div>
    <?php endif; ?>

    <?php foreach ($groups as $group) : ?>
        <?php
        if (!is_array($group) || !$shouldRender($group)) {
            continue;
        }

        $groupId = (string) ($group['id'] ?? '');
        $groupLabel = (string) ($group['label'] ?? '');
        $groupType = (string) ($group['type'] ?? 'checkbox');
        $groupName = (string) ($group['name'] ?? $groupId);
        $options = is_array($group['options'] ?? null) ? $group['options'] : [];

        if ($groupLabel === '' || ($groupType !== 'range' && $options === [])) {
            continue;
        }

        $isOpen = $openFirst && $renderedGroups === 0;
        $renderedGroups++;

        ob_start();
        ?>
        <?php if ($groupType === 'range') : ?>
            <div class="agency-ui-product-filters__range">
                <div class="agency-ui-product-filters__range-fields">
                    <label class="agency-ui-product-filters__range-label">
                        <span><?php echo esc_html((string) ($group['minLabel'] ?? __('Min', 'agency-components'))); ?></span>
                        <input
                            class="agency-ui-product-filters__number"
                            type="number"
                            name="min_price"
                            value="<?php echo esc_attr((string) ($group['selectedMin'] ?? '')); ?>"
                            min="<?php echo esc_attr((string) ($group['min'] ?? 0)); ?>"
                            max="<?php echo esc_attr((string) ($group['max'] ?? 0)); ?>"
                            step="<?php echo esc_attr((string) ($group['step'] ?? 1)); ?>"
                            inputmode="decimal"
                        >
                    </label>
                    <label class="agency-ui-product-filters__range-label">
                        <span><?php echo esc_html((string) ($group['maxLabel'] ?? __('Max', 'agency-components'))); ?></span>
                        <input
                            class="agency-ui-product-filters__number"
                            type="number"
                            name="max_price"
                            value="<?php echo esc_attr((string) ($group['selectedMax'] ?? '')); ?>"
                            min="<?php echo esc_attr((string) ($group['min'] ?? 0)); ?>"
                            max="<?php echo esc_attr((string) ($group['max'] ?? 0)); ?>"
                            step="<?php echo esc_attr((string) ($group['step'] ?? 1)); ?>"
                            inputmode="decimal"
                        >
                    </label>
                </div>
            </div>
        <?php else : ?>
            <div class="agency-ui-product-filters__options">
                <?php foreach ($options as $option) : ?>
                    <?php
                    if (!is_array($option)) {
                        continue;
                    }
                    $optionValue = (string) ($option['value'] ?? '');
                    $optionLabel = (string) ($option['label'] ?? $optionValue);
                    $optionCount = isset($option['count']) && is_numeric($option['count']) ? (int) $option['count'] : 0;
                    $selected = !empty($option['selected']);
                    $inputType = $groupType === 'rating' ? 'radio' : 'checkbox';
                    $inputName = $groupType === 'rating' ? $groupName : $groupName . '[]';
                    $inputId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-filter-') : 'agency-ui-filter-' . md5($groupName . $optionValue);
                    ?>
                    <label class="agency-ui-product-filters__option" for="<?php echo esc_attr($inputId); ?>">
                        <input
                            class="agency-ui-product-filters__input"
                            id="<?php echo esc_attr($inputId); ?>"
                            type="<?php echo esc_attr($inputType); ?>"
                            name="<?php echo esc_attr($inputName); ?>"
                            value="<?php echo esc_attr($optionValue); ?>"
                            <?php echo $selected ? 'checked' : ''; ?>
                        >
                        <span class="agency-ui-product-filters__option-label"><?php echo esc_html($optionLabel); ?></span>
                        <?php if ($showCounts && $optionCount > 0) : ?>
                            <span class="agency-ui-product-filters__option-count"><?php echo esc_html(number_format_i18n($optionCount)); ?></span>
                        <?php endif; ?>
                    </label>
                <?php endforeach; ?>
            </div>
        <?php endif; ?>
        <?php
        $groupBody = (string) ob_get_clean();

        if ($collapsible) {
            ?>
            <details class="agency-ui-product-filters__group" <?php echo $isOpen ? 'open' : ''; ?>>
                <summary class="agency-ui-product-filters__summary">
                    <span class="agency-ui-product-filters__legend"><?php echo esc_html($groupLabel); ?></span>
                    <span class="agency-ui-product-filters__summary-icon" aria-hidden="true"><?php echo $icon('chevron-down'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                </summary>
                <?php echo $groupBody; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above. ?>
            </details>
            <?php
        } else {
            ?>
            <fieldset class="agency-ui-product-filters__group">
                <legend class="agency-ui-product-filters__legend"><?php echo esc_html($groupLabel); ?></legend>
                <?php echo $groupBody; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above. ?>
            </fieldset>
            <?php
        }
        ?>
    <?php endforeach; ?>

    <?php if ($renderedGroups === 0) : ?>
        <p class="agency-ui-product-filters__empty"><?php echo $emptyLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>

    <div class="agency-ui-product-filters__actions">
        <button class="agency-ui-product-filters__apply" type="submit"><?php echo $applyLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></button>
        <?php if ($clearUrl !== '' && $clearLabel !== '') : ?>
            <a class="agency-ui-product-filters__clear" href="<?php echo esc_url($clearUrl); ?>"><?php echo $clearLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></a>
        <?php endif; ?>
    </div>
</form>
