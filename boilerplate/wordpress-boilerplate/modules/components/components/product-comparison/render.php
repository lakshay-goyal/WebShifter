<?php
/**
 * Product comparison render template.
 *
 * @var array<string, mixed> $args
 * @var array<string, mixed> $props
 * @var array<string, mixed> $slots
 * @var array<string, mixed> $manifest
 * @var string $wrapper_attributes
 * @var callable $text
 * @var callable $component
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? 'table');
$showImages = (bool) ($args['showImages'] ?? true);
$showPrices = (bool) ($args['showPrices'] ?? true);
$showActions = (bool) ($args['showActions'] ?? true);

$title = $text('title');
$intro = $text('intro');
$caption = $text('caption');
$products = is_array($slots['products'] ?? null) ? $slots['products'] : [];
$features = is_array($slots['features'] ?? null) ? $slots['features'] : [];
$unknownLabel = (string) ($args['unknownLabel'] ?? '');
$featureLabel = $text('featureLabel');
$insufficientLabel = $text('insufficientLabel');

$cleanProducts = [];
foreach ($products as $product) {
    if (!is_array($product)) {
        continue;
    }
    $name = isset($product['name']) && is_scalar($product['name']) ? trim((string) $product['name']) : '';
    if ($name === '') {
        continue;
    }
    $cleanProducts[] = [
        'name' => $name,
        'url' => isset($product['url']) && is_scalar($product['url']) ? trim((string) $product['url']) : '',
        'image' => isset($product['image']) && is_scalar($product['image']) ? trim((string) $product['image']) : '',
        'imageAlt' => isset($product['imageAlt']) && is_scalar($product['imageAlt']) ? (string) $product['imageAlt'] : '',
        'price' => isset($product['price']) && is_scalar($product['price']) ? (string) $product['price'] : '',
        'priceValue' => isset($product['priceValue']) && is_scalar($product['priceValue']) ? (string) $product['priceValue'] : '',
        'actionLabel' => isset($product['actionLabel']) && is_scalar($product['actionLabel']) ? trim((string) $product['actionLabel']) : '',
        'actionUrl' => isset($product['actionUrl']) && is_scalar($product['actionUrl']) ? trim((string) $product['actionUrl']) : '',
    ];
}
$products = array_slice($cleanProducts, 0, 4);
$canCompare = count($products) >= 2;

$cleanFeatures = [];
foreach ($features as $feature) {
    if (!is_array($feature)) {
        continue;
    }
    $label = isset($feature['label']) && is_scalar($feature['label']) ? trim((string) $feature['label']) : '';
    if ($label === '') {
        continue;
    }
    $cleanFeatures[] = [
        'label' => $label,
        'values' => isset($feature['values']) && is_array($feature['values']) ? $feature['values'] : [],
    ];
}

$formatValue = static function (array $feature, int $index) use ($unknownLabel): string {
    if (!array_key_exists($index, $feature['values'])) {
        return $unknownLabel;
    }
    $value = $feature['values'][$index];
    if (is_bool($value)) {
        return $value ? __('Yes', 'agency-components') : __('No', 'agency-components');
    }
    if (!is_scalar($value) || trim((string) $value) === '') {
        return $unknownLabel;
    }

    return (string) $value;
};

$titleText = trim(wp_strip_all_tags((string) ($args['title'] ?? '')));
$titleId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-product-comparison-title-') : 'agency-ui-product-comparison-title';
$attributes = $wrapper_attributes;
if ($titleText !== '') {
    $attributes .= ' aria-labelledby="' . esc_attr($titleId) . '"';
}
?>
<section <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <header class="agency-ui-product-comparison__header">
        <?php if ($titleText !== '') : ?>
            <h2 class="agency-ui-product-comparison__title" id="<?php echo esc_attr($titleId); ?>"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></h2>
        <?php endif; ?>
        <?php if ($intro !== '') : ?>
            <div class="agency-ui-product-comparison__intro"><?php echo $intro; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text() with wp_kses_post. ?></div>
        <?php endif; ?>
    </header>

    <?php if (!$canCompare) : ?>
        <p class="agency-ui-product-comparison__notice"><?php echo $insufficientLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php elseif ($variant === 'stacked') : ?>
        <div class="agency-ui-product-comparison__stack">
            <?php foreach ($products as $productIndex => $product) : ?>
                <article class="agency-ui-product-comparison__product">
                    <?php if ($showImages && $product['image'] !== '') : ?>
                        <img class="agency-ui-product-comparison__image" src="<?php echo esc_url($product['image']); ?>" alt="<?php echo esc_attr($product['imageAlt']); ?>" loading="lazy" decoding="async">
                    <?php endif; ?>

                    <h3 class="agency-ui-product-comparison__product-name">
                        <?php if ($product['url'] !== '') : ?>
                            <a href="<?php echo esc_url($product['url']); ?>"><?php echo esc_html($product['name']); ?></a>
                        <?php else : ?>
                            <?php echo esc_html($product['name']); ?>
                        <?php endif; ?>
                    </h3>

                    <?php if ($showPrices && $product['price'] !== '') : ?>
                        <div class="agency-ui-product-comparison__price">
                            <?php
                            echo $component('price', [
                                'variant' => 'standard',
                                'as' => 'div',
                                'current' => $product['price'],
                                'currentValue' => $product['priceValue'],
                            ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the price component.
                            ?>
                        </div>
                    <?php endif; ?>

                    <?php if ($showActions && $product['actionLabel'] !== '' && $product['actionUrl'] !== '') : ?>
                        <div class="agency-ui-product-comparison__action">
                            <?php
                            echo $component('button', [
                                'label' => $product['actionLabel'],
                                'url' => $product['actionUrl'],
                                'variant' => 'outline',
                                'size' => 'md',
                            ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the button component.
                            ?>
                        </div>
                    <?php endif; ?>

                    <?php if ($cleanFeatures !== []) : ?>
                        <dl class="agency-ui-product-comparison__features">
                            <?php foreach ($cleanFeatures as $feature) : ?>
                                <div class="agency-ui-product-comparison__feature">
                                    <dt><?php echo esc_html($feature['label']); ?></dt>
                                    <dd><?php echo esc_html($formatValue($feature, $productIndex)); ?></dd>
                                </div>
                            <?php endforeach; ?>
                        </dl>
                    <?php endif; ?>
                </article>
            <?php endforeach; ?>
        </div>
    <?php else : ?>
        <div class="agency-ui-product-comparison__table-wrap" role="region" aria-label="<?php echo esc_attr(wp_strip_all_tags((string) ($args['caption'] ?? ''))); ?>" tabindex="0">
            <table class="agency-ui-product-comparison__table">
                <caption class="agency-ui-product-comparison__caption"><?php echo $caption; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></caption>
                <thead>
                    <tr>
                        <th class="agency-ui-product-comparison__feature-heading" scope="col"><?php echo $featureLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></th>
                        <?php foreach ($products as $product) : ?>
                            <th class="agency-ui-product-comparison__product-heading" scope="col">
                                <div class="agency-ui-product-comparison__product-header">
                                    <?php if ($showImages && $product['image'] !== '') : ?>
                                        <img class="agency-ui-product-comparison__image" src="<?php echo esc_url($product['image']); ?>" alt="<?php echo esc_attr($product['imageAlt']); ?>" loading="lazy" decoding="async">
                                    <?php endif; ?>

                                    <span class="agency-ui-product-comparison__product-name">
                                        <?php if ($product['url'] !== '') : ?>
                                            <a href="<?php echo esc_url($product['url']); ?>"><?php echo esc_html($product['name']); ?></a>
                                        <?php else : ?>
                                            <?php echo esc_html($product['name']); ?>
                                        <?php endif; ?>
                                    </span>

                                    <?php if ($showPrices && $product['price'] !== '') : ?>
                                        <span class="agency-ui-product-comparison__price">
                                            <?php
                                            echo $component('price', [
                                                'variant' => 'standard',
                                                'as' => 'span',
                                                'current' => $product['price'],
                                                'currentValue' => $product['priceValue'],
                                            ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the price component.
                                            ?>
                                        </span>
                                    <?php endif; ?>

                                    <?php if ($showActions && $product['actionLabel'] !== '' && $product['actionUrl'] !== '') : ?>
                                        <span class="agency-ui-product-comparison__action">
                                            <?php
                                            echo $component('button', [
                                                'label' => $product['actionLabel'],
                                                'url' => $product['actionUrl'],
                                                'ariaLabel' => sprintf('%s: %s', $product['actionLabel'], $product['name']),
                                                'variant' => 'outline',
                                                'size' => 'sm',
                                            ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the button component.
                                            ?>
                                        </span>
                                    <?php endif; ?>
                                </div>
                            </th>
                        <?php endforeach; ?>
                    </tr>
                </thead>
                <?php if ($cleanFeatures !== []) : ?>
                    <tbody>
                        <?php foreach ($cleanFeatures as $feature) : ?>
                            <tr>
                                <th scope="row"><?php echo esc_html($feature['label']); ?></th>
                                <?php foreach ($products as $productIndex => $product) : ?>
                                    <td><?php echo esc_html($formatValue($feature, $productIndex)); ?></td>
                                <?php endforeach; ?>
                            </tr>
                        <?php endforeach; ?>
                    </tbody>
                <?php endif; ?>
            </table>
        </div>
    <?php endif; ?>
</section>
