<?php
/**
 * Shop toolbar render template.
 *
 * @var array<string, mixed> $args
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 */

if (!defined('ABSPATH')) {
    exit;
}

$sticky = (bool) ($args['sticky'] ?? false);
$showCount = (bool) ($args['showCount'] ?? true);
$showSort = (bool) ($args['showSort'] ?? true);
$showView = (bool) ($args['showView'] ?? true);
$showActive = (bool) ($args['showActive'] ?? true);
$showFiltersButton = (bool) ($args['showFiltersButton'] ?? true);

$resultLabel = $text('resultLabel');
$sortLabel = $text('sortLabel');
$sortOptions = is_array($args['sortOptions'] ?? null) ? $args['sortOptions'] : [];
$view = (string) ($args['view'] ?? 'grid');
$viewOptions = is_array($args['viewOptions'] ?? null) ? $args['viewOptions'] : [];
$hiddenFields = is_array($args['hiddenFields'] ?? null) ? $args['hiddenFields'] : [];
$active = is_array($args['active'] ?? null) ? $args['active'] : [];
$filtersUrl = trim((string) ($args['filtersUrl'] ?? ''));
$filtersLabel = $text('filtersLabel');
$clearUrl = trim((string) ($args['clearUrl'] ?? ''));
$clearLabel = $text('clearLabel');

$sortId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-shop-sort-') : 'agency-ui-shop-sort';

$attributes = $wrapper_attributes . ' data-agency-commerce-toolbar';
?>
<div <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <div class="agency-ui-shop-toolbar__leading">
        <?php if ($showFiltersButton && $filtersLabel !== '') : ?>
            <a class="agency-ui-shop-toolbar__filters" href="<?php echo esc_url($filtersUrl !== '' ? $filtersUrl : '#filters'); ?>">
                <?php echo $icon('filter'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                <span><?php echo $filtersLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            </a>
        <?php endif; ?>

        <?php if ($showCount && $resultLabel !== '') : ?>
            <p class="agency-ui-shop-toolbar__count"><?php echo $resultLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
        <?php endif; ?>
    </div>

    <div class="agency-ui-shop-toolbar__trailing">
        <?php if ($showSort && $sortOptions !== []) : ?>
            <form class="agency-ui-shop-toolbar__sort" method="get" action="" data-agency-commerce-sort-form>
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

                <label class="agency-ui-shop-toolbar__sort-label" for="<?php echo esc_attr($sortId); ?>"><?php echo $sortLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
                <select
                    class="agency-ui-shop-toolbar__select"
                    id="<?php echo esc_attr($sortId); ?>"
                    name="orderby"
                    data-agency-commerce-sort
                >
                    <?php foreach ($sortOptions as $option) : ?>
                        <?php
                        if (!is_array($option)) {
                            continue;
                        }
                        $value = (string) ($option['value'] ?? '');
                        $label = (string) ($option['label'] ?? $value);
                        $selected = !empty($option['selected']);
                        ?>
                        <option value="<?php echo esc_attr($value); ?>" <?php echo $selected ? 'selected' : ''; ?>><?php echo esc_html($label); ?></option>
                    <?php endforeach; ?>
                </select>
                <noscript><button class="agency-ui-shop-toolbar__apply" type="submit"><?php echo esc_html__('Apply', 'agency-components'); ?></button></noscript>
            </form>
        <?php endif; ?>

        <?php if ($showView && $viewOptions !== []) : ?>
            <div class="agency-ui-shop-toolbar__views" role="group" aria-label="<?php echo esc_attr__('Product view', 'agency-components'); ?>">
                <?php foreach ($viewOptions as $option) : ?>
                    <?php
                    if (!is_array($option)) {
                        continue;
                    }
                    $value = (string) ($option['value'] ?? '');
                    $label = (string) ($option['label'] ?? $value);
                    $iconName = (string) ($option['icon'] ?? '');
                    $url = (string) ($option['url'] ?? '');
                    $isCurrent = $value === $view || (!empty($option['selected']) && $value === $view);
                    ?>
                    <a
                        class="agency-ui-shop-toolbar__view"
                        href="<?php echo esc_url($url !== '' ? $url : '#'); ?>"
                        aria-label="<?php echo esc_attr($label); ?>"
                        <?php echo $isCurrent ? 'aria-current="true"' : ''; ?>
                    >
                        <?php if ($iconName !== '') : ?>
                            <?php echo $icon($iconName); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                        <?php else : ?>
                            <span><?php echo esc_html($label); ?></span>
                        <?php endif; ?>
                    </a>
                <?php endforeach; ?>
            </div>
        <?php endif; ?>
    </div>

    <?php if ($showActive && $active !== []) : ?>
        <div class="agency-ui-shop-toolbar__active">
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
                <a class="agency-ui-shop-toolbar__chip" href="<?php echo esc_url($removeUrl); ?>" aria-label="<?php echo esc_attr(sprintf(__('Remove %s filter', 'agency-components'), $chipLabel)); ?>">
                    <span><?php echo esc_html($chipLabel); ?></span>
                    <?php echo $icon('close'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                </a>
            <?php endforeach; ?>

            <?php if ($clearUrl !== '' && $clearLabel !== '') : ?>
                <a class="agency-ui-shop-toolbar__clear" href="<?php echo esc_url($clearUrl); ?>"><?php echo $clearLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></a>
            <?php endif; ?>
        </div>
    <?php endif; ?>
</div>
