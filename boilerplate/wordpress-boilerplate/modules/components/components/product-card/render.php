<?php
/**
 * Product card render template.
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

$variant = (string) ($args['variant'] ?? 'marketplace');
$state = (string) ($args['state'] ?? 'default');
$wishlistPressed = (bool) ($args['wishlistPressed'] ?? false);
$showWishlist = (bool) ($args['showWishlist'] ?? true);
$showRating = (bool) ($args['showRating'] ?? true);
$ratingValue = (float) ($args['ratingValue'] ?? 4.6);
$ctaIcon = (string) ($args['ctaIcon'] ?? 'cart');
$mediaRatio = (string) ($args['mediaRatio'] ?? '4 / 3');

$urlRaw = trim((string) ($args['url'] ?? '/shop/everyday-canvas-tote'));
$titleRaw = trim((string) ($args['title'] ?? 'Everyday canvas tote'));
$imageSrc = trim((string) ($args['imageSrc'] ?? ''));
$imageAlt = trim((string) ($args['imageAlt'] ?? ''));
$badgeLabelRaw = trim((string) ($args['badgeLabel'] ?? '20% off'));
$badgeTone = (string) ($args['badgeTone'] ?? 'sale');
$badgeVariant = (string) ($args['badgeVariant'] ?? 'solid');
$ratingCountRaw = (string) ($args['ratingCount'] ?? '28 ratings');
$ratingCountShortRaw = (string) ($args['ratingCountShort'] ?? '28');
$priceCurrentRaw = (string) ($args['priceCurrent'] ?? 'USD 32.00');
$priceValueRaw = (string) ($args['priceValue'] ?? '32.00');
$priceCompareRaw = (string) ($args['priceCompare'] ?? 'USD 40.00');
$priceCompareValueRaw = (string) ($args['priceCompareValue'] ?? '40.00');
$priceOffRaw = (string) ($args['priceOff'] ?? '20% off');
$deliveryRaw = trim((string) ($args['delivery'] ?? 'Free delivery over USD 50'));
$stockRaw = trim((string) ($args['stock'] ?? ''));
$ctaLabelRaw = trim((string) ($args['ctaLabel'] ?? 'Add to cart'));
$ctaUrlRaw = trim((string) ($args['ctaUrl'] ?? ''));
$notifyLabelRaw = trim((string) ($args['notifyLabel'] ?? 'Notify me'));
$wishlistLabelRaw = trim((string) ($args['wishlistLabel'] ?? ''));

$title = $text('title');
$productName = trim(wp_strip_all_tags($titleRaw));
if ($productName === '') {
    $productName = 'this product';
}

// A product card without media looks broken in the editor. Fall back to the
// bundled sample illustration so the default block preview is representative.
if ($imageSrc === '' && defined('AGENCY_COMPONENTS_URL') && AGENCY_COMPONENTS_URL !== '') {
    $imageSrc = rtrim(AGENCY_COMPONENTS_URL, '/') . '/assets/product-placeholder.svg';
    if ($imageAlt === '') {
        $imageAlt = $productName;
    }
}

$isOutOfStock = $state === 'out-of-stock';
$isMini = $variant === 'mini';
$isOverlay = $variant === 'overlay';
$supportsMedia = !$isMini;
$supportsWishlist = $showWishlist && !$isMini && !$isOverlay;
$supportsBadge = !$isMini && in_array($variant, ['marketplace', 'deal', 'overlay', 'storefront'], true);
$supportsActions = !$isMini && !$isOverlay && $variant !== 'storefront';

$wishlistAria = $wishlistLabelRaw !== ''
    ? $wishlistLabelRaw
    : sprintf($wishlistPressed ? 'Remove %s from wishlist' : 'Save %s to wishlist', $productName);

$imageId = max(0, (int) ($args['imageId'] ?? 0));
// The first cards of a collection are likely LCP candidates: load them eagerly.
$eager = (bool) ($args['eager'] ?? false);
$cardSizes = '(min-width: 64rem) 25vw, (min-width: 40rem) 33vw, 50vw';
$imageMarkup = '';
if ($imageSrc !== '' || $imageId > 0) {
    $imageMarkup = $component('image', [
        'src' => $imageSrc,
        'alt' => $imageAlt,
        'attachmentId' => $imageId,
        'sizes' => $cardSizes,
        'ratio' => 'free',
        'fit' => 'cover',
        'radius' => 'md',
        'eager' => $eager,
    ]);
    if ($imageMarkup === '' || strpos($imageMarkup, '<img') === false || ($imageId === 0 && strpos($imageMarkup, $imageSrc) === false)) {
        $imageMarkup = '<img src="' . esc_url($imageSrc) . '" alt="' . esc_attr($imageAlt) . '" ' . ($eager ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"') . ' decoding="async">';
    }
} else {
    $imageMarkup = '<span class="agency-ui-product-card__placeholder" aria-hidden="true">' . $icon('package') . '</span>';
}

// Second look on hover: the first gallery image, always lazy and decorative.
$hoverImageId = max(0, (int) ($args['hoverImageId'] ?? 0));
$hoverMarkup = '';
if ($hoverImageId > 0 && $hoverImageId !== $imageId && function_exists('wp_get_attachment_image')) {
    $hoverMarkup = (string) wp_get_attachment_image($hoverImageId, 'woocommerce_single', false, [
        'class' => 'agency-ui-product-card__hover-image',
        'alt' => '',
        'loading' => 'lazy',
        'decoding' => 'async',
        'fetchpriority' => 'low',
        'sizes' => $cardSizes,
    ]);
    if ($hoverMarkup !== '') {
        $imageMarkup .= $hoverMarkup;
    }
}

$badgeMarkup = '';
if ($badgeLabelRaw !== '' && $supportsBadge) {
    $badgeMarkup = $component('badge', [
        'label' => $badgeLabelRaw,
        'variant' => $badgeVariant,
        'tone' => $badgeTone,
        'size' => 'sm',
    ]);
}

$ratingMarkup = '';
if ($showRating) {
    $ratingMarkup = $component('rating', [
        'variant' => 'compact',
        'size' => 'xs',
        'value' => $ratingValue,
        'score' => number_format($ratingValue, 1, '.', ''),
        'count' => $ratingCountRaw,
        'countShort' => $ratingCountShortRaw,
    ]);
}

$priceVariant = $isMini ? 'inline' : ($variant === 'deal' ? 'deal' : 'compact');
$priceMarkup = $component('price', [
    'variant' => $priceVariant,
    'state' => $isOutOfStock ? 'unavailable' : 'default',
    'current' => $priceCurrentRaw,
    'currentValue' => $priceValueRaw,
    'compare' => $priceCompareRaw,
    'compareValue' => $priceCompareValueRaw,
    'off' => $priceOffRaw,
    'showLabels' => true,
]);

$primaryAction = '';
if ($supportsActions && $ctaLabelRaw !== '') {
    $ctaVariant = match ($variant) {
        'deal' => 'sale',
        'compact', 'editorial' => 'outline',
        'mini' => 'link',
        default => 'primary',
    };
    $primaryAction = $component('button', [
        'label' => $ctaLabelRaw,
        'size' => 'sm',
        'variant' => $ctaVariant,
        'url' => $ctaUrlRaw,
        'iconName' => $ctaIcon,
        'iconPosition' => $ctaIcon !== '' ? 'start' : 'none',
        'disabled' => $isOutOfStock,
        'ariaLabel' => sprintf('%s: %s', $ctaLabelRaw, $productName),
    ]);
}

$notifyAction = '';
if ($supportsActions && $isOutOfStock && $notifyLabelRaw !== '') {
    $notifyAction = $component('button', [
        'label' => $notifyLabelRaw,
        'size' => 'sm',
        'variant' => 'soft',
        'iconName' => 'mail',
        'iconPosition' => 'start',
    ]);
}
?>
<article <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <div class="agency-ui-product-card__media">
        <?php if ($urlRaw !== '') : ?>
            <a class="agency-ui-product-card__media-link" href="<?php echo esc_url($urlRaw); ?>" tabindex="-1" aria-hidden="true">
                <?php echo $imageMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped inside the image helper or this template. ?>
            </a>
        <?php else : ?>
            <span class="agency-ui-product-card__media-link" aria-hidden="true">
                <?php echo $imageMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped inside the image helper or this template. ?>
            </span>
        <?php endif; ?>

        <?php if ($badgeMarkup !== '') : ?>
            <div class="agency-ui-product-card__badges">
                <?php echo $badgeMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the badge component. ?>
            </div>
        <?php endif; ?>

        <?php if ($supportsWishlist) : ?>
            <button
                class="agency-ui-product-card__wishlist"
                type="button"
                aria-label="<?php echo esc_attr($wishlistAria); ?>"
                aria-pressed="<?php echo $wishlistPressed ? 'true' : 'false'; ?>"
            >
                <?php echo $icon('heart'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
            </button>
        <?php endif; ?>
    </div>

    <div class="agency-ui-product-card__body">
        <h3 class="agency-ui-product-card__title">
            <?php if ($urlRaw !== '') : ?>
                <a href="<?php echo esc_url($urlRaw); ?>"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></a>
            <?php else : ?>
                <?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
            <?php endif; ?>
        </h3>

        <?php if ($supportsMedia && $ratingMarkup !== '') : ?>
            <div class="agency-ui-product-card__rating"><?php echo $ratingMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the rating component. ?></div>
        <?php endif; ?>

        <div class="agency-ui-product-card__price"><?php echo $priceMarkup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the price component. ?></div>

        <?php if (!$isMini && !$isOverlay && $deliveryRaw !== '') : ?>
            <p class="agency-ui-product-card__delivery">
                <span class="agency-ui-product-card__meta-icon" aria-hidden="true"><?php echo $icon('truck'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                <span><?php echo esc_html($deliveryRaw); ?></span>
            </p>
        <?php endif; ?>

        <?php if (!$isMini && !$isOverlay && $stockRaw !== '') : ?>
            <p class="agency-ui-product-card__stock"><?php echo esc_html($stockRaw); ?></p>
        <?php endif; ?>

        <?php if ($supportsActions) : ?>
            <div class="agency-ui-product-card__actions">
                <?php echo $primaryAction; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the button component. ?>
                <?php echo $notifyAction; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the button component. ?>
            </div>
        <?php endif; ?>
    </div>
</article>
