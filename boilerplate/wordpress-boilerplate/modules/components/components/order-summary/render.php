<?php
/**
 * Order summary render template.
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

$mode = (string) ($args['mode'] ?? 'checkout');
$showItems = (bool) ($args['showItems'] ?? true);
$showCoupon = (bool) ($args['showCoupon'] ?? true);
$showTax = (bool) ($args['showTax'] ?? true);
$showShipping = (bool) ($args['showShipping'] ?? true);
$showDiscount = (bool) ($args['showDiscount'] ?? true);
$showTotal = (bool) ($args['showTotal'] ?? true);
$showNote = (bool) ($args['showNote'] ?? true);
$collapsible = (bool) ($args['collapsible'] ?? false);

$title = $text('title');
$items = is_array($args['items'] ?? null) ? $args['items'] : [];
$itemCount = $text('itemCount');
$subtotalLabel = $text('subtotalLabel');
$subtotal = $text('subtotal');
$discountLabel = $text('discountLabel');
$discount = $text('discount');
$shippingLabel = $text('shippingLabel');
$shipping = $text('shipping');
$taxLabel = $text('taxLabel');
$tax = $text('tax');
$totalLabel = $text('totalLabel');
$total = $text('total');
$savings = $text('savings');
$note = $text('note');
$checkoutLabel = $text('checkoutLabel');
$checkoutUrl = trim((string) ($args['checkoutUrl'] ?? ''));
$editUrl = trim((string) ($args['editUrl'] ?? ''));
$editLabel = $text('editLabel');
$couponLabel = $text('couponLabel');
$couponNonce = $text('couponNonce');
$couponPlaceholder = $text('couponPlaceholder');
$couponAction = $text('couponAction');
$coupons = is_array($args['coupons'] ?? null) ? $args['coupons'] : [];

$couponId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-summary-coupon-') : 'agency-ui-summary-coupon';
$isOrder = $mode === 'order';

ob_start();
?>
<div class="agency-ui-order-summary__body">
    <?php if ($showItems && $items !== []) : ?>
        <ul class="agency-ui-order-summary__items">
            <?php foreach ($items as $item) : ?>
                <?php
                if (!is_array($item)) {
                    continue;
                }
                $itemName = (string) ($item['name'] ?? '');
                $itemUrl = (string) ($item['url'] ?? '');
                $itemQuantity = (int) ($item['quantity'] ?? 0);
                $itemTotal = (string) ($item['total'] ?? '');
                $itemImage = is_array($item['image'] ?? null) ? $item['image'] : null;
                $itemOptions = is_array($item['options'] ?? null) ? $item['options'] : [];
                if ($itemName === '') {
                    continue;
                }
                ?>
                <li class="agency-ui-order-summary__item">
                    <?php if ($itemImage !== null && (string) ($itemImage['src'] ?? '') !== '') : ?>
                        <img class="agency-ui-order-summary__thumb" src="<?php echo esc_url((string) $itemImage['src']); ?>" alt="<?php echo esc_attr((string) ($itemImage['alt'] ?? '')); ?>" loading="lazy" decoding="async">
                    <?php else : ?>
                        <span class="agency-ui-order-summary__thumb agency-ui-order-summary__thumb--placeholder" aria-hidden="true"><?php echo $icon('package'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                    <?php endif; ?>

                    <span class="agency-ui-order-summary__item-copy">
                        <?php if ($itemUrl !== '') : ?>
                            <a href="<?php echo esc_url($itemUrl); ?>"><?php echo esc_html($itemName); ?></a>
                        <?php else : ?>
                            <span><?php echo esc_html($itemName); ?></span>
                        <?php endif; ?>
                        <?php if ($itemOptions !== []) : ?>
                            <span class="agency-ui-order-summary__item-options">
                                <?php echo esc_html(implode(' · ', array_map(static fn ($option): string => is_array($option) ? (string) ($option['value'] ?? '') : (string) $option, $itemOptions))); ?>
                            </span>
                        <?php endif; ?>
                        <span class="agency-ui-order-summary__item-qty"><?php echo esc_html(sprintf(__('Qty %d', 'agency-components'), $itemQuantity)); ?></span>
                    </span>

                    <span class="agency-ui-order-summary__item-total"><?php echo esc_html($itemTotal); ?></span>
                </li>
            <?php endforeach; ?>
        </ul>
    <?php endif; ?>

    <?php if ($showCoupon && !$isOrder) : ?>
        <form class="agency-ui-order-summary__coupon" method="post" action="<?php echo esc_url($editUrl); ?>" data-agency-commerce-coupon>
            <?php echo $couponNonce; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text() with the form allow-list. ?>
            <input type="hidden" name="apply_coupon" value="1">
            <label class="agency-ui-order-summary__coupon-label" for="<?php echo esc_attr($couponId); ?>"><?php echo $couponLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
            <div class="agency-ui-order-summary__coupon-row">
                <input class="agency-ui-order-summary__coupon-input" id="<?php echo esc_attr($couponId); ?>" type="text" name="coupon_code" placeholder="<?php echo esc_attr(trim(wp_strip_all_tags((string) ($args['couponPlaceholder'] ?? '')))); ?>" autocomplete="off">
                <button class="agency-ui-order-summary__coupon-apply" type="submit"><?php echo $couponAction; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></button>
            </div>
        </form>

        <?php if ($coupons !== []) : ?>
            <ul class="agency-ui-order-summary__coupons">
                <?php foreach ($coupons as $coupon) : ?>
                    <?php
                    if (!is_array($coupon)) {
                        continue;
                    }
                    $code = (string) ($coupon['code'] ?? '');
                    $label = (string) ($coupon['label'] ?? $code);
                    $couponDiscount = (string) ($coupon['discount'] ?? '');
                    if ($code === '') {
                        continue;
                    }
                    ?>
                    <li><span><?php echo esc_html($label); ?></span><span><?php echo esc_html($couponDiscount); ?></span></li>
                <?php endforeach; ?>
            </ul>
        <?php endif; ?>
    <?php endif; ?>

    <dl class="agency-ui-order-summary__totals">
        <div class="agency-ui-order-summary__row">
            <dt><?php echo $subtotalLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dt>
            <dd><?php echo $subtotal; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dd>
        </div>

        <?php if ($showDiscount && $discount !== '') : ?>
            <div class="agency-ui-order-summary__row agency-ui-order-summary__row--discount">
                <dt><?php echo $discountLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dt>
                <dd><?php echo $discount; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dd>
            </div>
        <?php endif; ?>

        <?php if ($showShipping && $shipping !== '') : ?>
            <div class="agency-ui-order-summary__row">
                <dt><?php echo $shippingLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dt>
                <dd><?php echo $shipping; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dd>
            </div>
        <?php endif; ?>

        <?php if ($showTax && $tax !== '') : ?>
            <div class="agency-ui-order-summary__row">
                <dt><?php echo $taxLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dt>
                <dd><?php echo $tax; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dd>
            </div>
        <?php endif; ?>

        <?php if ($showTotal) : ?>
            <div class="agency-ui-order-summary__row agency-ui-order-summary__row--total">
                <dt><?php echo $totalLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dt>
                <dd><?php echo $total; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dd>
            </div>
        <?php endif; ?>

        <?php if ($savings !== '') : ?>
            <div class="agency-ui-order-summary__savings"><?php echo $savings; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></div>
        <?php endif; ?>
    </dl>

    <?php if ($showNote && $note !== '') : ?>
        <p class="agency-ui-order-summary__note"><?php echo $note; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>

    <div class="agency-ui-order-summary__actions">
        <?php if (!$isOrder && $checkoutUrl !== '') : ?>
            <?php
            echo $component('button', [
                'label' => (string) ($args['checkoutLabel'] ?? ''),
                'variant' => 'primary',
                'size' => 'lg',
                'url' => $checkoutUrl,
                'block' => true,
            ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the button component.
            ?>
        <?php endif; ?>

        <?php if (!$isOrder && $editUrl !== '' && $editLabel !== '') : ?>
            <a class="agency-ui-order-summary__edit" href="<?php echo esc_url($editUrl); ?>"><?php echo $editLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></a>
        <?php endif; ?>
    </div>
</div>
<?php
$body = (string) ob_get_clean();

$attributes = $wrapper_attributes . ' data-agency-commerce-order-summary';
?>
<section <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <?php if ($collapsible) : ?>
        <details class="agency-ui-order-summary__details" open>
            <summary class="agency-ui-order-summary__summary">
                <span class="agency-ui-order-summary__title"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                <?php if ($itemCount !== '') : ?>
                    <span class="agency-ui-order-summary__count"><?php echo $itemCount; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                <?php endif; ?>
            </summary>
            <?php echo $body; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- template markup escaped above. ?>
        </details>
    <?php else : ?>
        <header class="agency-ui-order-summary__header">
            <h2 class="agency-ui-order-summary__title"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></h2>
            <?php if ($itemCount !== '') : ?>
                <span class="agency-ui-order-summary__count"><?php echo $itemCount; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
            <?php endif; ?>
        </header>
        <?php echo $body; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- template markup escaped above. ?>
    <?php endif; ?>
</section>
