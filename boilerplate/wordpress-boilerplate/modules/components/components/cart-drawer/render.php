<?php
/**
 * Cart drawer render template.
 *
 * @var array<string, mixed> $args
 * @var string $wrapper_attributes
 * @var callable $icon
 * @var callable $text
 * @var callable $attr
 * @var callable $component
 */

if (!defined('ABSPATH')) {
    exit;
}

$variant = (string) ($args['variant'] ?? 'drawer');
$position = (string) ($args['position'] ?? 'end');
$open = (bool) ($args['open'] ?? false);
$showContinue = (bool) ($args['showContinue'] ?? true);
$showCoupon = (bool) ($args['showCoupon'] ?? true);
$showShippingNote = (bool) ($args['showShippingNote'] ?? true);
$showProgress = (bool) ($args['showProgress'] ?? true);
$stickyFooter = (bool) ($args['stickyFooter'] ?? true);

$title = $text('title');
$closeLabel = $text('closeLabel');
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
$checkoutLabel = $text('checkoutLabel');
$checkoutUrl = trim((string) ($args['checkoutUrl'] ?? ''));
$cartUrl = trim((string) ($args['cartUrl'] ?? ''));
$continueLabel = $text('continueLabel');
$continueUrl = trim((string) ($args['continueUrl'] ?? ''));
$couponLabel = $text('couponLabel');
$couponNonce = $text('couponNonce');
$couponPlaceholder = $text('couponPlaceholder');
$couponValue = $attr('couponValue');
$couponAction = $text('couponAction');
$shippingNote = $text('shippingNote');
$emptyTitle = $text('emptyTitle');
$emptyText = $text('emptyText');
$emptyActionLabel = $text('emptyActionLabel');
$emptyActionUrl = trim((string) ($args['emptyActionUrl'] ?? ''));
$freeShippingMessage = $text('freeShippingMessage');
$progressValue = max(0, min(100, (int) ($args['progressValue'] ?? 0)));
$coupons = is_array($args['coupons'] ?? null) ? $args['coupons'] : [];

$isOverlay = $variant === 'drawer';
$isPage = $variant === 'page';
$isOpen = $isPage || $open;

$titleId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-cart-drawer-title-') : 'agency-ui-cart-drawer-title';
$couponId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-cart-coupon-') : 'agency-ui-cart-coupon';

$attributes = $wrapper_attributes . ' data-agency-commerce-cart-drawer data-state="' . ($isOpen ? 'open' : 'closed') . '"';
if ($isOverlay) {
    $attributes .= ' role="dialog" aria-modal="true" aria-labelledby="' . esc_attr($titleId) . '" aria-hidden="' . ($isOpen ? 'false' : 'true') . '"';
}
?>
<div <?php echo $attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>>
    <?php if ($isOverlay) : ?>
        <div class="agency-ui-cart-drawer__backdrop" data-agency-commerce-cart-close></div>
    <?php endif; ?>

    <aside class="agency-ui-cart-drawer__panel" aria-label="<?php echo esc_attr(wp_strip_all_tags((string) ($args['title'] ?? ''))); ?>">
        <header class="agency-ui-cart-drawer__header">
            <div class="agency-ui-cart-drawer__heading">
                <h2 class="agency-ui-cart-drawer__title" id="<?php echo esc_attr($titleId); ?>"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></h2>
                <?php if ($itemCount !== '') : ?>
                    <p class="agency-ui-cart-drawer__count"><?php echo $itemCount; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
                <?php endif; ?>
            </div>

            <?php if ($isOverlay) : ?>
                <button class="agency-ui-cart-drawer__close" type="button" aria-label="<?php echo esc_attr(wp_strip_all_tags((string) ($args['closeLabel'] ?? ''))); ?>" data-agency-commerce-cart-close>
                    <?php echo $icon('close'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                </button>
            <?php endif; ?>
        </header>

        <div class="agency-ui-cart-drawer__body">
            <?php if ($items === []) : ?>
                <?php
                echo $component('empty-state', [
                    'variant' => 'plain',
                    'iconName' => 'bag',
                    'title' => wp_strip_all_tags((string) ($args['emptyTitle'] ?? '')),
                    'description' => wp_strip_all_tags((string) ($args['emptyText'] ?? '')),
                    'actionLabel' => $emptyActionLabel,
                    'actionUrl' => $emptyActionUrl,
                    'secondaryLabel' => '',
                ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the empty-state component.
                ?>
            <?php else : ?>
                <?php if ($showProgress && $freeShippingMessage !== '') : ?>
                    <div class="agency-ui-cart-drawer__progress">
                        <p class="agency-ui-cart-drawer__progress-message"><?php echo $freeShippingMessage; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
                        <div
                            class="agency-ui-cart-drawer__progress-track"
                            role="progressbar"
                            aria-valuemin="0"
                            aria-valuemax="100"
                            aria-valuenow="<?php echo esc_attr((string) $progressValue); ?>"
                        >
                            <span class="agency-ui-cart-drawer__progress-fill" style="inline-size: <?php echo esc_attr((string) $progressValue); ?>%"></span>
                        </div>
                    </div>
                <?php endif; ?>

                <ul class="agency-ui-cart-drawer__items">
                    <?php foreach ($items as $item) : ?>
                        <?php
                        if (!is_array($item)) {
                            continue;
                        }
                        $itemArgs = $item;
                        if (!$isPage) {
                            $itemArgs['variant'] = 'compact';
                        }
                        ?>
                        <li class="agency-ui-cart-drawer__item">
                            <?php echo $component('cart-item', $itemArgs); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the cart-item component. ?>
                        </li>
                    <?php endforeach; ?>
                </ul>

                <?php if ($showCoupon) : ?>
                    <form class="agency-ui-cart-drawer__coupon" method="post" action="<?php echo esc_url($cartUrl); ?>" data-agency-commerce-coupon>
                        <?php echo $couponNonce; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text() with the form allow-list. ?>
                        <input type="hidden" name="apply_coupon" value="1">
                        <label class="agency-ui-cart-drawer__coupon-label" for="<?php echo esc_attr($couponId); ?>"><?php echo $couponLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
                        <div class="agency-ui-cart-drawer__coupon-row">
                            <input
                                class="agency-ui-cart-drawer__coupon-input"
                                id="<?php echo esc_attr($couponId); ?>"
                                type="text"
                                name="coupon_code"
                                value="<?php echo $couponValue; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $attr(). ?>"
                                placeholder="<?php echo esc_attr(trim(wp_strip_all_tags((string) ($args['couponPlaceholder'] ?? '')))); ?>"
                                autocomplete="off"
                            >
                            <button class="agency-ui-cart-drawer__coupon-apply" type="submit"><?php echo $couponAction; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></button>
                        </div>
                    </form>

                    <?php if ($coupons !== []) : ?>
                        <ul class="agency-ui-cart-drawer__coupons">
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
                                $removeUrl = function_exists('add_query_arg') ? add_query_arg('remove_coupon', $code, $cartUrl) : $cartUrl;
                                if (function_exists('wp_create_nonce')) {
                                    $removeUrl = add_query_arg('_wpnonce', wp_create_nonce('woocommerce-cart'), $removeUrl);
                                }
                                ?>
                                <li class="agency-ui-cart-drawer__coupon-item">
                                    <span><?php echo esc_html($label); ?></span>
                                    <span><?php echo esc_html($couponDiscount); ?></span>
                                    <a href="<?php echo esc_url($removeUrl); ?>" aria-label="<?php echo esc_attr(sprintf(__('Remove %s coupon', 'agency-components'), $code)); ?>">
                                        <?php echo $icon('close'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                                    </a>
                                </li>
                            <?php endforeach; ?>
                        </ul>
                    <?php endif; ?>
                <?php endif; ?>
            <?php endif; ?>
        </div>

        <?php if ($items !== []) : ?>
            <footer class="agency-ui-cart-drawer__footer" <?php echo $stickyFooter ? 'data-sticky="true"' : ''; ?>>
                <dl class="agency-ui-cart-drawer__totals">
                    <div class="agency-ui-cart-drawer__total-row">
                        <dt><?php echo $subtotalLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dt>
                        <dd><?php echo $subtotal; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dd>
                    </div>

                    <?php if ($discount !== '') : ?>
                        <div class="agency-ui-cart-drawer__total-row agency-ui-cart-drawer__total-row--discount">
                            <dt><?php echo $discountLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dt>
                            <dd><?php echo $discount; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dd>
                        </div>
                    <?php endif; ?>

                    <?php if ($shipping !== '') : ?>
                        <div class="agency-ui-cart-drawer__total-row">
                            <dt><?php echo $shippingLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dt>
                            <dd><?php echo $shipping; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dd>
                        </div>
                    <?php endif; ?>

                    <?php if ($tax !== '') : ?>
                        <div class="agency-ui-cart-drawer__total-row">
                            <dt><?php echo $taxLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dt>
                            <dd><?php echo $tax; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dd>
                        </div>
                    <?php endif; ?>

                    <div class="agency-ui-cart-drawer__total-row agency-ui-cart-drawer__total-row--total">
                        <dt><?php echo $totalLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dt>
                        <dd><?php echo $total; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></dd>
                    </div>
                </dl>

                <?php if ($showShippingNote && $shippingNote !== '') : ?>
                    <p class="agency-ui-cart-drawer__note"><?php echo $shippingNote; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
                <?php endif; ?>

                <div class="agency-ui-cart-drawer__actions">
                    <?php
                    echo $component('button', [
                        'label' => (string) ($args['checkoutLabel'] ?? ''),
                        'variant' => 'primary',
                        'size' => 'lg',
                        'url' => $checkoutUrl,
                        'block' => true,
                    ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the button component.
                    ?>

                    <?php if ($showContinue && $continueLabel !== '' && $continueUrl !== '') : ?>
                        <a class="agency-ui-cart-drawer__continue" href="<?php echo esc_url($continueUrl); ?>"><?php echo $continueLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></a>
                    <?php endif; ?>

                    <?php if ($cartUrl !== '') : ?>
                        <a class="agency-ui-cart-drawer__cart-link" href="<?php echo esc_url($cartUrl); ?>"><?php echo esc_html__('View bag', 'agency-components'); ?></a>
                    <?php endif; ?>
                </div>
            </footer>
        <?php endif; ?>
    </aside>
</div>
