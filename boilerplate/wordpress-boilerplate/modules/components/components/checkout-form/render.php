<?php
/**
 * Checkout form render template.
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

$variant = (string) ($args['variant'] ?? 'two-column');
$step = (string) ($args['step'] ?? 'contact');
$showContact = (bool) ($args['showContact'] ?? true);
$showShipping = (bool) ($args['showShipping'] ?? true);
$showPayment = (bool) ($args['showPayment'] ?? true);
$showOrderReview = (bool) ($args['showOrderReview'] ?? true);
$showTerms = (bool) ($args['showTerms'] ?? true);
$showNewsletter = (bool) ($args['showNewsletter'] ?? false);
$expressCheckout = (bool) ($args['expressCheckout'] ?? false);
$requirePhone = (bool) ($args['requirePhone'] ?? false);
$method = (string) ($args['method'] ?? 'post');

$actionUrl = trim((string) ($args['actionUrl'] ?? ''));
$checkoutNonce = $text('checkoutNonce');
$heading = $text('heading');
$subheading = $text('subheading');
$groups = is_array($args['groups'] ?? null) ? $args['groups'] : [];
$gateways = is_array($args['gateways'] ?? null) ? $args['gateways'] : [];
$steps = is_array($args['steps'] ?? null) ? $args['steps'] : [];
$termsLabel = $text('termsLabel');
$termsUrl = trim((string) ($args['termsUrl'] ?? ''));
$termsRequired = (bool) ($args['termsRequired'] ?? false);
$submitLabel = $text('submitLabel');
$backUrl = trim((string) ($args['backUrl'] ?? ''));
$backLabel = $text('backLabel');
$summaryRows = is_array($args['summaryRows'] ?? null) ? $args['summaryRows'] : [];
$orderItems = is_array($args['orderItems'] ?? null) ? $args['orderItems'] : [];
$couponEnabled = (bool) ($args['couponEnabled'] ?? true);
$couponLabel = $text('couponLabel');
$couponPlaceholder = $text('couponPlaceholder');
$couponAction = $text('couponAction');
$loginUrl = trim((string) ($args['loginUrl'] ?? ''));
$loginLabel = $text('loginLabel');
$guestAllowed = (bool) ($args['guestAllowed'] ?? true);
$orderNoteLabel = $text('orderNoteLabel');
$orderNotePlaceholder = $text('orderNotePlaceholder');

$couponId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-checkout-coupon-') : 'agency-ui-checkout-coupon';
$orderNoteId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-checkout-note-') : 'agency-ui-checkout-note';
$termsId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-checkout-terms-') : 'agency-ui-checkout-terms';

$hasNewsletterField = false;
foreach ($groups as $group) {
    foreach ((array) ($group['fields'] ?? []) as $field) {
        if (is_array($field) && (string) ($field['name'] ?? '') === 'agency_newsletter') {
            $hasNewsletterField = true;
            break 2;
        }
    }
}

$shouldShowGroup = static function (array $group) use ($showContact, $showShipping, $showOrderReview, $showNewsletter): bool {
    $id = strtolower((string) ($group['id'] ?? ''));
    if ($id === 'shipping') {
        return $showShipping;
    }
    if ($id === 'billing' || $id === 'account') {
        return $showContact;
    }
    if ($id === 'order') {
        return $showOrderReview || $showNewsletter;
    }

    return true;
};

$renderField = static function (array $field) use ($requirePhone): string {
    $name = (string) ($field['name'] ?? '');
    if ($name === '') {
        return '';
    }
    $label = (string) ($field['label'] ?? $name);
    $type = (string) ($field['type'] ?? 'text');
    $required = !empty($field['required']) || ($requirePhone && $name === 'billing_phone');
    $placeholder = (string) ($field['placeholder'] ?? '');
    $autocomplete = (string) ($field['autocomplete'] ?? '');
    $value = (string) ($field['value'] ?? '');
    $description = (string) ($field['description'] ?? '');
    $width = (string) ($field['width'] ?? 'half');
    $options = is_array($field['options'] ?? null) ? $field['options'] : [];
    $fieldId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-checkout-field-') : 'agency-ui-checkout-field-' . md5($name);

    ob_start();
    ?>
    <div class="agency-ui-checkout-form__field agency-ui-checkout-form__field--<?php echo esc_attr($width === 'full' ? 'full' : 'half'); ?>">
        <?php if ($type === 'checkbox') : ?>
            <label class="agency-ui-checkout-form__check">
                <input type="checkbox" id="<?php echo esc_attr($fieldId); ?>" name="<?php echo esc_attr($name); ?>" value="1" <?php echo $value !== '' && $value !== '0' ? 'checked' : ''; ?>>
                <span><?php echo esc_html($label); ?></span>
            </label>
        <?php else : ?>
            <label class="agency-ui-checkout-form__label" for="<?php echo esc_attr($fieldId); ?>">
                <span><?php echo esc_html($label); ?></span>
                <?php if ($required) : ?><span class="agency-ui-checkout-form__required" aria-hidden="true">*</span><?php endif; ?>
            </label>

            <?php if ($type === 'textarea') : ?>
                <textarea class="agency-ui-checkout-form__input agency-ui-checkout-form__input--textarea" id="<?php echo esc_attr($fieldId); ?>" name="<?php echo esc_attr($name); ?>" rows="3" <?php echo $required ? 'required' : ''; ?> <?php echo $placeholder !== '' ? 'placeholder="' . esc_attr($placeholder) . '"' : ''; ?>><?php echo esc_textarea($value); ?></textarea>
            <?php elseif ($type === 'select' || ($options !== [] && in_array($type, ['country', 'state'], true))) : ?>
                <select class="agency-ui-checkout-form__input" id="<?php echo esc_attr($fieldId); ?>" name="<?php echo esc_attr($name); ?>" <?php echo $required ? 'required' : ''; ?> <?php echo $autocomplete !== '' ? 'autocomplete="' . esc_attr($autocomplete) . '"' : ''; ?>>
                    <option value=""><?php echo esc_html($placeholder !== '' ? $placeholder : __('Choose an option', 'agency-components')); ?></option>
                    <?php foreach ($options as $option) : ?>
                        <?php
                        if (!is_array($option)) {
                            continue;
                        }
                        $optionValue = (string) ($option['value'] ?? '');
                        $optionLabel = (string) ($option['label'] ?? $optionValue);
                        ?>
                        <option value="<?php echo esc_attr($optionValue); ?>" <?php echo $value === $optionValue ? 'selected' : ''; ?>><?php echo esc_html($optionLabel); ?></option>
                    <?php endforeach; ?>
                </select>
            <?php else : ?>
                <?php
                $inputType = match ($type) {
                    'email' => 'email',
                    'tel', 'phone' => 'tel',
                    'password' => 'password',
                    'number' => 'number',
                    'url' => 'url',
                    'postcode' => 'text',
                    default => 'text',
                };
                ?>
                <input
                    class="agency-ui-checkout-form__input"
                    id="<?php echo esc_attr($fieldId); ?>"
                    type="<?php echo esc_attr($inputType); ?>"
                    name="<?php echo esc_attr($name); ?>"
                    value="<?php echo esc_attr($value); ?>"
                    <?php echo $required ? 'required' : ''; ?>
                    <?php echo $placeholder !== '' ? 'placeholder="' . esc_attr($placeholder) . '"' : ''; ?>
                    <?php echo $autocomplete !== '' ? 'autocomplete="' . esc_attr($autocomplete) . '"' : ''; ?>
                >
            <?php endif; ?>
        <?php endif; ?>

        <?php if ($description !== '') : ?>
            <p class="agency-ui-checkout-form__help"><?php echo esc_html($description); ?></p>
        <?php endif; ?>
    </div>
    <?php

    return (string) ob_get_clean();
};
?>
<form
    <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>
    method="<?php echo esc_attr($method === 'get' ? 'get' : 'post'); ?>"
    action="<?php echo esc_url($actionUrl); ?>"
    data-agency-commerce-checkout
>
    <?php echo $checkoutNonce; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text() with the form allow-list. ?>
    <?php if ($showShipping) : ?>
        <input type="hidden" name="ship_to_different_address" value="1">
    <?php endif; ?>

    <header class="agency-ui-checkout-form__header">
        <div>
            <?php if ($heading !== '') : ?>
                <h1 class="agency-ui-checkout-form__heading"><?php echo $heading; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></h1>
            <?php endif; ?>
            <?php if ($subheading !== '') : ?>
                <p class="agency-ui-checkout-form__subheading"><?php echo $subheading; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
            <?php endif; ?>
        </div>

        <?php if ($loginLabel !== '' && $loginUrl !== '') : ?>
            <a class="agency-ui-checkout-form__login" href="<?php echo esc_url($loginUrl); ?>"><?php echo $loginLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></a>
        <?php endif; ?>
    </header>

    <?php if ($variant === 'stepper' && $steps !== []) : ?>
        <ol class="agency-ui-checkout-form__steps" aria-label="<?php echo esc_attr__('Checkout steps', 'agency-components'); ?>">
            <?php foreach ($steps as $index => $item) : ?>
                <?php
                if (!is_array($item)) {
                    continue;
                }
                $key = (string) ($item['key'] ?? '');
                $label = (string) ($item['label'] ?? $key);
                $isCurrent = $key === $step;
                $isComplete = array_search($step, array_column($steps, 'key'), true) !== false && $index < array_search($step, array_column($steps, 'key'), true);
                ?>
                <li class="agency-ui-checkout-form__step" <?php echo $isCurrent ? 'aria-current="step"' : ''; ?> data-status="<?php echo $isComplete ? 'complete' : ($isCurrent ? 'current' : 'upcoming'); ?>">
                    <span class="agency-ui-checkout-form__step-index"><?php echo esc_html((string) ($index + 1)); ?></span>
                    <span class="agency-ui-checkout-form__step-label"><?php echo esc_html($label); ?></span>
                </li>
            <?php endforeach; ?>
        </ol>
    <?php endif; ?>

    <?php if ($expressCheckout) : ?>
        <div class="agency-ui-checkout-form__express">
            <?php
            echo $component('button', [
                'label' => __('Express checkout', 'agency-components'),
                'variant' => 'express',
                'size' => 'lg',
                'buttonType' => 'button',
                'block' => true,
            ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the button component.
            ?>
        </div>
    <?php endif; ?>

    <?php if (!$guestAllowed) : ?>
        <p class="agency-ui-checkout-form__notice"><?php echo esc_html__('Sign in to complete checkout on this store.', 'agency-components'); ?></p>
    <?php endif; ?>

    <div class="agency-ui-checkout-form__layout">
        <div class="agency-ui-checkout-form__main">
            <?php foreach ($groups as $group) : ?>
                <?php
                if (!is_array($group) || !$shouldShowGroup($group)) {
                    continue;
                }
                $groupTitle = (string) ($group['title'] ?? '');
                $fields = is_array($group['fields'] ?? null) ? $group['fields'] : [];
                if ($fields === []) {
                    continue;
                }
                ?>
                <fieldset class="agency-ui-checkout-form__group">
                    <?php if ($groupTitle !== '') : ?>
                        <legend class="agency-ui-checkout-form__legend"><?php echo esc_html($groupTitle); ?></legend>
                    <?php endif; ?>
                    <div class="agency-ui-checkout-form__fields">
                        <?php foreach ($fields as $field) : ?>
                            <?php
                            if (!is_array($field)) {
                                continue;
                            }
                            echo $renderField($field); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built by the closure with escaped values.
                            ?>
                        <?php endforeach; ?>
                    </div>
                </fieldset>
            <?php endforeach; ?>

            <?php if ($showOrderReview) : ?>
                <fieldset class="agency-ui-checkout-form__group">
                    <legend class="agency-ui-checkout-form__legend"><?php echo esc_html($orderNoteLabel); ?></legend>
                    <label class="agency-ui-checkout-form__label" for="<?php echo esc_attr($orderNoteId); ?>"><?php echo esc_html($orderNoteLabel); ?></label>
                    <textarea class="agency-ui-checkout-form__input agency-ui-checkout-form__input--textarea" id="<?php echo esc_attr($orderNoteId); ?>" name="order_comments" rows="3" placeholder="<?php echo esc_attr(trim(wp_strip_all_tags((string) ($args['orderNotePlaceholder'] ?? '')))); ?>"></textarea>
                </fieldset>
            <?php endif; ?>

            <?php if ($showPayment && $gateways !== []) : ?>
                <fieldset class="agency-ui-checkout-form__group">
                    <legend class="agency-ui-checkout-form__legend"><?php echo esc_html__('Payment', 'agency-components'); ?></legend>
                    <div class="agency-ui-checkout-form__payments">
                        <?php foreach ($gateways as $index => $gateway) : ?>
                            <?php
                            if (!is_array($gateway) || (string) ($gateway['id'] ?? '') === '') {
                                continue;
                            }
                            $gatewayId = (string) $gateway['id'];
                            $gatewayTitle = (string) ($gateway['title'] ?? $gatewayId);
                            $gatewayDescription = (string) ($gateway['description'] ?? '');
                            $gatewayIcon = (string) ($gateway['icon'] ?? '');
                            ?>
                            <label class="agency-ui-checkout-form__payment">
                                <input type="radio" name="payment_method" value="<?php echo esc_attr($gatewayId); ?>" <?php echo $index === 0 ? 'checked' : ''; ?>>
                                <span class="agency-ui-checkout-form__payment-copy">
                                    <span class="agency-ui-checkout-form__payment-title"><?php echo esc_html($gatewayTitle); ?></span>
                                    <?php if ($gatewayDescription !== '') : ?>
                                        <span class="agency-ui-checkout-form__payment-description"><?php echo esc_html($gatewayDescription); ?></span>
                                    <?php endif; ?>
                                </span>
                                <?php if ($gatewayIcon !== '') : ?>
                                    <span class="agency-ui-checkout-form__payment-icon"><?php echo wp_kses_post($gatewayIcon); ?></span>
                                <?php endif; ?>
                            </label>
                        <?php endforeach; ?>
                    </div>
                </fieldset>
            <?php endif; ?>

            <?php if ($showNewsletter && !$hasNewsletterField) : ?>
                <label class="agency-ui-checkout-form__check agency-ui-checkout-form__check--standalone">
                    <input type="checkbox" name="agency_newsletter" value="1">
                    <span><?php echo esc_html__('Email me about new products and offers.', 'agency-components'); ?></span>
                </label>
            <?php endif; ?>

            <?php if ($showTerms) : ?>
                <label class="agency-ui-checkout-form__check agency-ui-checkout-form__check--standalone">
                    <input type="checkbox" id="<?php echo esc_attr($termsId); ?>" name="terms" value="1" <?php echo $termsRequired ? 'required' : ''; ?>>
                    <span>
                        <?php echo $termsLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
                        <?php if ($termsUrl !== '') : ?>
                            <a href="<?php echo esc_url($termsUrl); ?>" target="_blank" rel="noreferrer"><?php echo esc_html__('Read the terms', 'agency-components'); ?></a>
                        <?php endif; ?>
                    </span>
                </label>
            <?php endif; ?>
        </div>

        <?php if ($showOrderReview) : ?>
            <aside class="agency-ui-checkout-form__aside" aria-label="<?php echo esc_attr__('Order summary', 'agency-components'); ?>">
                <?php if ($orderItems !== []) : ?>
                    <ul class="agency-ui-checkout-form__items">
                        <?php foreach ($orderItems as $item) : ?>
                            <?php
                            if (!is_array($item)) {
                                continue;
                            }
                            $itemName = (string) ($item['name'] ?? '');
                            $itemQuantity = (int) ($item['quantity'] ?? 0);
                            $itemTotal = (string) ($item['total'] ?? '');
                            $itemImage = is_array($item['image'] ?? null) ? $item['image'] : null;
                            if ($itemName === '') {
                                continue;
                            }
                            ?>
                            <li class="agency-ui-checkout-form__item">
                                <?php if ($itemImage !== null && (string) ($itemImage['src'] ?? '') !== '') : ?>
                                    <img class="agency-ui-checkout-form__thumb" src="<?php echo esc_url((string) $itemImage['src']); ?>" alt="<?php echo esc_attr((string) ($itemImage['alt'] ?? '')); ?>" loading="lazy" decoding="async">
                                <?php else : ?>
                                    <span class="agency-ui-checkout-form__thumb agency-ui-checkout-form__thumb--placeholder" aria-hidden="true"><?php echo $icon('package'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?></span>
                                <?php endif; ?>
                                <span class="agency-ui-checkout-form__item-name"><?php echo esc_html($itemName); ?></span>
                                <span class="agency-ui-checkout-form__item-qty"><?php echo esc_html(sprintf(__('× %d', 'agency-components'), $itemQuantity)); ?></span>
                                <span class="agency-ui-checkout-form__item-total"><?php echo esc_html($itemTotal); ?></span>
                            </li>
                        <?php endforeach; ?>
                    </ul>
                <?php endif; ?>

                <?php if ($couponEnabled) : ?>
                    <div class="agency-ui-checkout-form__coupon" data-agency-commerce-coupon>
                        <label class="agency-ui-checkout-form__label" for="<?php echo esc_attr($couponId); ?>"><?php echo $couponLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
                        <div class="agency-ui-checkout-form__coupon-row">
                            <input class="agency-ui-checkout-form__input" id="<?php echo esc_attr($couponId); ?>" type="text" name="coupon_code" placeholder="<?php echo esc_attr(trim(wp_strip_all_tags((string) ($args['couponPlaceholder'] ?? '')))); ?>" autocomplete="off">
                            <button class="agency-ui-checkout-form__coupon-apply" type="button" data-agency-commerce-coupon-apply><?php echo $couponAction; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></button>
                        </div>
                    </div>
                <?php endif; ?>

                <?php if ($summaryRows !== []) : ?>
                    <dl class="agency-ui-checkout-form__totals">
                        <?php foreach ($summaryRows as $row) : ?>
                            <?php
                            if (!is_array($row)) {
                                continue;
                            }
                            $rowLabel = (string) ($row['label'] ?? '');
                            $rowValue = (string) ($row['value'] ?? '');
                            $emphasis = !empty($row['emphasis']);
                            if ($rowLabel === '') {
                                continue;
                            }
                            ?>
                            <div class="agency-ui-checkout-form__total-row<?php echo $emphasis ? ' agency-ui-checkout-form__total-row--emphasis' : ''; ?>">
                                <dt><?php echo esc_html($rowLabel); ?></dt>
                                <dd><?php echo esc_html($rowValue); ?></dd>
                            </div>
                        <?php endforeach; ?>
                    </dl>
                <?php endif; ?>

                <?php
                echo $component('button', [
                    'label' => (string) ($args['submitLabel'] ?? ''),
                    'variant' => 'primary',
                    'size' => 'lg',
                    'buttonType' => 'submit',
                    'block' => true,
                ]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by the button component.
                ?>

                <?php if ($backUrl !== '' && $backLabel !== '') : ?>
                    <a class="agency-ui-checkout-form__back" href="<?php echo esc_url($backUrl); ?>"><?php echo $backLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></a>
                <?php endif; ?>
            </aside>
        <?php endif; ?>
    </div>
</form>
