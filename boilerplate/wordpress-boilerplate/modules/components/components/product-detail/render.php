<?php
/**
 * Product detail render template.
 *
 * @var array<string, mixed> $args
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 * @var callable $component
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? 'split');
$mediaPosition = (string) ($args['mediaPosition'] ?? 'start');
$showBreadcrumbs = (bool) ($args['showBreadcrumbs'] ?? true);
$showRating = (bool) ($args['showRating'] ?? true);
$showSku = (bool) ($args['showSku'] ?? true);
$showShortDescription = (bool) ($args['showShortDescription'] ?? true);
$showVariants = (bool) ($args['showVariants'] ?? true);
$showQuantity = (bool) ($args['showQuantity'] ?? true);
$showTrust = (bool) ($args['showTrust'] ?? true);
$showTabs = (bool) ($args['showTabs'] ?? true);
$stickyPurchase = (bool) ($args['stickyPurchase'] ?? false);
$showWishlist = (bool) ($args['showWishlist'] ?? true);
$wishlistPressed = (bool) ($args['wishlistPressed'] ?? false);
$state = (string) ($args['state'] ?? 'default');
$ratingValue = (float) ($args['ratingValue'] ?? 0);
$ratingCount = $text('ratingCount');
$quantity = (float) ($args['quantity'] ?? 1);
$min = (float) ($args['min'] ?? 1);
$max = (float) ($args['max'] ?? 10);
$productId = (int) ($args['productId'] ?? 0);
$ctaMode = (string) ($args['ctaMode'] ?? 'form');

$breadcrumbs = is_array($args['breadcrumbs'] ?? null) ? $args['breadcrumbs'] : [];
$title = $text('title');
$brand = $text('brand');
$sku = $text('sku');
$url = trim((string) ($args['url'] ?? ''));
$priceCurrent = $text('priceCurrent');
$priceValue = (string) ($args['priceValue'] ?? '');
$priceCompare = $text('priceCompare');
$priceCompareValue = (string) ($args['priceCompareValue'] ?? '');
$priceOff = $text('priceOff');
$priceNote = $text('priceNote');
$shortDescription = $text('shortDescription');
$gallery = is_array($args['gallery'] ?? null) ? $args['gallery'] : [];
$variants = is_array($args['variants'] ?? null) ? $args['variants'] : [];
$badges = is_array($args['badges'] ?? null) ? $args['badges'] : [];
$stockLabel = $text('stockLabel');
$stockStatus = (string) ($args['stockStatus'] ?? 'in-stock');
$ctaLabel = $text('ctaLabel');
$formAction = trim((string) ($args['formAction'] ?? ''));
$quantityLabel = $text('quantityLabel');
$wishlistLabel = $text('wishlistLabel');
$trust = is_array($args['trust'] ?? null) ? $args['trust'] : [];
$tabs = is_array($args['tabs'] ?? null) ? $args['tabs'] : [];
$relatedTitle = $text('relatedTitle');
$relatedUrl = trim((string) ($args['relatedUrl'] ?? ''));

$isOutOfStock = $state === 'out-of-stock' || $stockStatus === 'out-of-stock';
$productName = trim(wp_strip_all_tags((string) ($args['title'] ?? '')));
$productName = $productName !== '' ? $productName : 'this product';

$cleanGallery = [];
foreach ($gallery as $image) {
    if (!is_array($image) || (string) ($image['src'] ?? '') === '') {
        continue;
    }
    $cleanGallery[] = [
        'src' => (string) $image['src'],
        'alt' => (string) ($image['alt'] ?? ''),
    ];
}
$mainImage = $cleanGallery[0] ?? null;
$thumbnails = array_slice($cleanGallery, 1);

$quantityId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-product-quantity-') : 'agency-ui-product-quantity';

$attributes = $wrapper_attributes . ' data-agency-commerce-product-detail';
?>
<section <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <?php if ($showBreadcrumbs && $breadcrumbs !== []) : ?>
        <nav class="agency-ui-product-detail__breadcrumbs" aria-label="<?php echo esc_attr__('Breadcrumb', 'agency-components'); ?>">
            <ol>
                <?php foreach ($breadcrumbs as $index => $crumb) : ?>
                    <?php
                    if (!is_array($crumb)) {
                        continue;
                    }
                    $crumbLabel = (string) ($crumb['label'] ?? '');
                    $crumbUrl = (string) ($crumb['url'] ?? '');
                    if ($crumbLabel === '') {
                        continue;
                    }
                    $isLast = $index === array_key_last($breadcrumbs);
                    ?>
                    <li>
                        <?php if (!$isLast && $crumbUrl !== '') : ?>
                            <a href="<?php echo esc_url($crumbUrl); ?>"><?php echo esc_html($crumbLabel); ?></a>
                        <?php else : ?>
                            <span aria-current="page"><?php echo esc_html($crumbLabel); ?></span>
                        <?php endif; ?>
                    </li>
                <?php endforeach; ?>
            </ol>
        </nav>
    <?php endif; ?>

    <div class="agency-ui-product-detail__layout">
        <div class="agency-ui-product-detail__media" data-media-position="<?php echo esc_attr($mediaPosition); ?>">
            <?php if ($showWishlist) : ?>
                <button
                    class="agency-ui-product-detail__wishlist"
                    type="button"
                    aria-pressed="<?php echo $wishlistPressed ? 'true' : 'false'; ?>"
                    aria-label="<?php echo esc_attr(wp_strip_all_tags((string) ($args['wishlistLabel'] ?? ''))); ?>"
                    data-agency-commerce-wishlist
                    data-product-id="<?php echo esc_attr((string) $productId); ?>"
                >
                    <?php echo $icon('heart'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                </button>
            <?php endif; ?>

            <?php if ($badges !== []) : ?>
                <div class="agency-ui-product-detail__badges">
                    <?php foreach ($badges as $badge) : ?>
                        <?php
                        if (!is_array($badge) || (string) ($badge['label'] ?? '') === '') {
                            continue;
                        }
                        echo $component('badge', [
                            'label' => (string) $badge['label'],
                            'tone' => (string) ($badge['tone'] ?? 'sale'),
                            'variant' => (string) ($badge['variant'] ?? 'solid'),
                            'size' => 'md',
                        ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the badge component.
                        ?>
                    <?php endforeach; ?>
                </div>
            <?php endif; ?>

            <div class="agency-ui-product-detail__main-image">
                <?php if ($mainImage !== null) : ?>
                    <img
                        src="<?php echo esc_url($mainImage['src']); ?>"
                        alt="<?php echo esc_attr($mainImage['alt']); ?>"
                        loading="eager"
                        decoding="async"
                    >
                <?php else : ?>
                    <span class="agency-ui-product-detail__placeholder" aria-hidden="true"><?php echo $icon('package'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                <?php endif; ?>
            </div>

            <?php if ($thumbnails !== []) : ?>
                <ul class="agency-ui-product-detail__thumbs">
                    <?php foreach ($thumbnails as $image) : ?>
                        <li>
                            <img src="<?php echo esc_url($image['src']); ?>" alt="<?php echo esc_attr($image['alt']); ?>" loading="lazy" decoding="async">
                        </li>
                    <?php endforeach; ?>
                </ul>
            <?php endif; ?>
        </div>

        <div class="agency-ui-product-detail__body">
            <?php if ($brand !== '') : ?>
                <p class="agency-ui-product-detail__brand"><?php echo $brand; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
            <?php endif; ?>

            <h1 class="agency-ui-product-detail__title"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></h1>

            <div class="agency-ui-product-detail__meta">
                <?php if ($showRating && $ratingCount !== '') : ?>
                    <div class="agency-ui-product-detail__rating">
                        <?php
                        echo $component('rating', [
                            'variant' => 'stars',
                            'size' => 'md',
                            'value' => $ratingValue,
                            'score' => number_format($ratingValue, 1, '.', ''),
                            'count' => wp_strip_all_tags((string) ($args['ratingCount'] ?? '')),
                        ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the rating component.
                        ?>
                    </div>
                <?php endif; ?>

                <?php if ($showSku && $sku !== '') : ?>
                    <p class="agency-ui-product-detail__sku"><?php echo $sku; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
                <?php endif; ?>
            </div>

            <div class="agency-ui-product-detail__price">
                <?php
                echo $component('price', [
                    'variant' => 'hero',
                    'state' => $isOutOfStock ? 'unavailable' : 'default',
                    'current' => (string) ($args['priceCurrent'] ?? ''),
                    'currentValue' => $priceValue,
                    'compare' => (string) ($args['priceCompare'] ?? ''),
                    'compareValue' => $priceCompareValue,
                    'off' => (string) ($args['priceOff'] ?? ''),
                    'note' => (string) ($args['priceNote'] ?? ''),
                    'showLabels' => true,
                ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the price component.
                ?>
            </div>

            <?php if ($stockLabel !== '') : ?>
                <p class="agency-ui-product-detail__stock" data-status="<?php echo esc_attr($stockStatus); ?>"><?php echo $stockLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
            <?php endif; ?>

            <?php if ($showShortDescription && $shortDescription !== '') : ?>
                <div class="agency-ui-product-detail__description"><?php echo $shortDescription; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text() with wp_kses_post. ?></div>
            <?php endif; ?>

            <?php if ($showVariants && $variants !== []) : ?>
                <div class="agency-ui-product-detail__variants">
                    <?php foreach ($variants as $group) : ?>
                        <?php
                        if (!is_array($group) || empty($group['options'])) {
                            continue;
                        }
                        echo $component('variant-picker', [
                            'variant' => (string) ($group['type'] ?? 'chips'),
                            'size' => 'md',
                            'legend' => (string) ($group['legend'] ?? __('Option', 'agency-components')),
                            'name' => (string) ($group['name'] ?? 'variant'),
                            'options' => (array) $group['options'],
                            'selected' => (string) ($group['selected'] ?? ''),
                            'disabled' => $isOutOfStock,
                        ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the variant-picker component.
                        ?>
                    <?php endforeach; ?>
                </div>
            <?php endif; ?>

            <?php if ($ctaMode === 'form') : ?>
                <form
                    class="agency-ui-product-detail__buy"
                    method="post"
                    action="<?php echo esc_url($formAction !== '' ? $formAction : $url); ?>"
                    data-agency-commerce-detail
                    data-product-id="<?php echo esc_attr((string) $productId); ?>"
                >
                    <input type="hidden" name="product_id" value="<?php echo esc_attr((string) $productId); ?>">
                    <input type="hidden" name="add-to-cart" value="<?php echo esc_attr((string) $productId); ?>">

                    <?php if ($showQuantity) : ?>
                        <?php
                        echo $component('quantity-selector', [
                            'variant' => 'outline',
                            'size' => 'md',
                            'value' => $quantity,
                            'min' => $min,
                            'max' => $max,
                            'step' => 1,
                            'name' => 'quantity',
                            'fieldId' => $quantityId,
                            'label' => wp_strip_all_tags((string) ($args['quantityLabel'] ?? '')),
                            'hideLabel' => false,
                            'help' => '',
                            'error' => '',
                            'disabled' => $isOutOfStock,
                        ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the quantity-selector component.
                        ?>
                    <?php endif; ?>

                    <div class="agency-ui-product-detail__actions">
                        <?php
                        echo $component('button', [
                            'label' => (string) ($args['ctaLabel'] ?? ''),
                            'variant' => $state === 'sale' ? 'sale' : 'primary',
                            'size' => 'lg',
                            'buttonType' => 'submit',
                            'block' => true,
                            'iconName' => 'cart',
                            'iconPosition' => 'start',
                            'disabled' => $isOutOfStock,
                            'ariaLabel' => sprintf('%s: %s', wp_strip_all_tags((string) ($args['ctaLabel'] ?? '')), $productName),
                        ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the button component.
                        ?>
                    </div>
                </form>
            <?php elseif ($ctaLabel !== '') : ?>
                <?php
                echo $component('button', [
                    'label' => (string) ($args['ctaLabel'] ?? ''),
                    'variant' => $state === 'sale' ? 'sale' : 'primary',
                    'size' => 'lg',
                    'url' => $url,
                    'block' => true,
                    'iconName' => 'cart',
                    'iconPosition' => 'start',
                    'disabled' => $isOutOfStock,
                ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the button component.
                ?>
            <?php endif; ?>

            <?php if ($showTrust && $trust !== []) : ?>
                <ul class="agency-ui-product-detail__trust">
                    <?php foreach ($trust as $item) : ?>
                        <?php
                        if (!is_array($item) || (string) ($item['label'] ?? '') === '') {
                            continue;
                        }
                        $trustIcon = (string) ($item['icon'] ?? 'check');
                        ?>
                        <li>
                            <span class="agency-ui-product-detail__trust-icon" aria-hidden="true"><?php echo $icon($trustIcon); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                            <span><?php echo esc_html((string) $item['label']); ?></span>
                        </li>
                    <?php endforeach; ?>
                </ul>
            <?php endif; ?>
        </div>
    </div>

    <?php if ($showTabs && $tabs !== []) : ?>
        <div class="agency-ui-product-detail__tabs">
            <?php foreach ($tabs as $index => $tab) : ?>
                <?php
                if (!is_array($tab)) {
                    continue;
                }
                $tabLabel = (string) ($tab['label'] ?? '');
                $tabContent = (string) ($tab['content'] ?? '');
                if ($tabLabel === '') {
                    continue;
                }
                ?>
                <details class="agency-ui-product-detail__tab" <?php echo $index === 0 ? 'open' : ''; ?>>
                    <summary><?php echo esc_html($tabLabel); ?></summary>
                    <div class="agency-ui-product-detail__tab-body"><?php echo wp_kses_post($tabContent); ?></div>
                </details>
            <?php endforeach; ?>
        </div>
    <?php endif; ?>

    <?php if ($relatedTitle !== '' && $relatedUrl !== '') : ?>
        <a class="agency-ui-product-detail__related" href="<?php echo esc_url($relatedUrl); ?>">
            <?php echo $relatedTitle; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
            <?php echo $icon('arrow-right'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
        </a>
    <?php endif; ?>
</section>
