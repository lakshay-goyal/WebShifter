<?php
/**
 * Auth form render template.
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

$mode = (string) ($args['mode'] ?? 'login');
$variant = (string) ($args['variant'] ?? 'card');
$showRemember = (bool) ($args['showRemember'] ?? true);
$showForgot = (bool) ($args['showForgot'] ?? true);
$showSocial = (bool) ($args['showSocial'] ?? false);
$showTerms = (bool) ($args['showTerms'] ?? true);
$showName = (bool) ($args['showName'] ?? true);
$showPhone = (bool) ($args['showPhone'] ?? false);
$showPasswordConfirm = (bool) ($args['showPasswordConfirm'] ?? true);
$requireTerms = (bool) ($args['requireTerms'] ?? true);
$registerOpen = (bool) ($args['registerOpen'] ?? true);
$method = (string) ($args['method'] ?? 'post');

$actionUrl = trim((string) ($args['actionUrl'] ?? ''));
$title = $text('title');
$subtitle = $text('subtitle');
$emailLabel = $text('emailLabel');
$passwordLabel = $text('passwordLabel');
$nameLabel = $text('nameLabel');
$phoneLabel = $text('phoneLabel');
$rememberLabel = $text('rememberLabel');
$forgotLabel = $text('forgotLabel');
$forgotUrl = trim((string) ($args['forgotUrl'] ?? ''));
$submitLabel = $text('submitLabel');
$registerLabel = $text('registerLabel');
$registerUrl = trim((string) ($args['registerUrl'] ?? ''));
$loginLabel = $text('loginLabel');
$loginUrl = trim((string) ($args['loginUrl'] ?? ''));
$socialLabel = $text('socialLabel');
$social = is_array($args['social'] ?? null) ? $args['social'] : [];
$termsLabel = $text('termsLabel');
$termsUrl = trim((string) ($args['termsUrl'] ?? ''));
$notice = $text('notice');
$error = $text('error');
$redirect = $attr('redirect');
$nonce = $attr('nonce');

$isRegister = $mode === 'register';
$isLost = $mode === 'lost';
$termsId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-auth-terms-') : 'agency-ui-auth-terms';
$emailId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-auth-email-') : 'agency-ui-auth-email';
$passwordId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-auth-password-') : 'agency-ui-auth-password';
$nameId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-auth-name-') : 'agency-ui-auth-name';
$phoneId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-auth-phone-') : 'agency-ui-auth-phone';
$confirmId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-auth-confirm-') : 'agency-ui-auth-confirm';
$rememberId = function_exists('wp_unique_id') ? wp_unique_id('agency-ui-auth-remember-') : 'agency-ui-auth-remember';

$social = array_values(array_filter($social, static fn ($item): bool => is_array($item) && (string) ($item['label'] ?? '') !== ''));
?>
<form
    <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wrapper attributes are escaped by the renderer. ?>
    method="<?php echo esc_attr($method === 'get' ? 'get' : 'post'); ?>"
    action="<?php echo esc_url($actionUrl); ?>"
    data-agency-commerce-auth
>
    <input type="hidden" name="redirect" value="<?php echo $redirect; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $attr(). ?>">
    <input type="hidden" name="_wpnonce" value="<?php echo $nonce; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $attr(). ?>">

    <header class="agency-ui-auth-form__header">
        <?php if ($title !== '') : ?>
            <h1 class="agency-ui-auth-form__title"><?php echo $title; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></h1>
        <?php endif; ?>
        <?php if ($subtitle !== '') : ?>
            <p class="agency-ui-auth-form__subtitle"><?php echo $subtitle; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
        <?php endif; ?>
    </header>

    <?php if ($notice !== '') : ?>
        <p class="agency-ui-auth-form__notice" role="status"><?php echo $notice; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>

    <?php if ($error !== '') : ?>
        <p class="agency-ui-auth-form__error" role="alert"><?php echo $error; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
    <?php endif; ?>

    <?php if ($isRegister && !$registerOpen) : ?>
        <p class="agency-ui-auth-form__notice" role="status"><?php echo esc_html__('Account registration is not open right now.', 'agency-components'); ?></p>
        <?php if ($loginLabel !== '' && $loginUrl !== '') : ?>
            <a class="agency-ui-auth-form__switch-link" href="<?php echo esc_url($loginUrl); ?>"><?php echo $loginLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></a>
        <?php endif; ?>
    <?php else : ?>
        <div class="agency-ui-auth-form__fields">
            <?php if ($isRegister && $showName) : ?>
                <div class="agency-ui-auth-form__field">
                    <label class="agency-ui-auth-form__label" for="<?php echo esc_attr($nameId); ?>"><?php echo $nameLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
                    <input class="agency-ui-auth-form__input" id="<?php echo esc_attr($nameId); ?>" type="text" name="name" autocomplete="name" required>
                </div>
            <?php endif; ?>

            <?php if ($isRegister && $showPhone) : ?>
                <div class="agency-ui-auth-form__field">
                    <label class="agency-ui-auth-form__label" for="<?php echo esc_attr($phoneId); ?>"><?php echo $phoneLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
                    <input class="agency-ui-auth-form__input" id="<?php echo esc_attr($phoneId); ?>" type="tel" name="phone" autocomplete="tel">
                </div>
            <?php endif; ?>

            <div class="agency-ui-auth-form__field">
                <label class="agency-ui-auth-form__label" for="<?php echo esc_attr($emailId); ?>"><?php echo $emailLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
                <input class="agency-ui-auth-form__input" id="<?php echo esc_attr($emailId); ?>" type="email" name="<?php echo $isLost || $isRegister ? 'email' : 'login'; ?>" autocomplete="<?php echo $isLost || $isRegister ? 'email' : 'username'; ?>" required>
            </div>

            <?php if (!$isLost) : ?>
                <div class="agency-ui-auth-form__field">
                    <label class="agency-ui-auth-form__label" for="<?php echo esc_attr($passwordId); ?>"><?php echo $passwordLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></label>
                    <input class="agency-ui-auth-form__input" id="<?php echo esc_attr($passwordId); ?>" type="password" name="password" autocomplete="<?php echo $isRegister ? 'new-password' : 'current-password'; ?>" required>
                </div>
            <?php endif; ?>

            <?php if ($isRegister && $showPasswordConfirm) : ?>
                <div class="agency-ui-auth-form__field">
                    <label class="agency-ui-auth-form__label" for="<?php echo esc_attr($confirmId); ?>"><?php echo esc_html__('Confirm password', 'agency-components'); ?></label>
                    <input class="agency-ui-auth-form__input" id="<?php echo esc_attr($confirmId); ?>" type="password" name="password_confirm" autocomplete="new-password" required>
                </div>
            <?php endif; ?>
        </div>

        <?php if (!$isRegister && !$isLost && ($showRemember || $showForgot)) : ?>
            <div class="agency-ui-auth-form__row">
                <?php if ($showRemember) : ?>
                    <label class="agency-ui-auth-form__check" for="<?php echo esc_attr($rememberId); ?>">
                        <input id="<?php echo esc_attr($rememberId); ?>" type="checkbox" name="remember" value="1">
                        <span><?php echo $rememberLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></span>
                    </label>
                <?php endif; ?>

                <?php if ($showForgot && $forgotLabel !== '' && $forgotUrl !== '') : ?>
                    <a class="agency-ui-auth-form__forgot" href="<?php echo esc_url($forgotUrl); ?>"><?php echo $forgotLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></a>
                <?php endif; ?>
            </div>
        <?php endif; ?>

        <?php if ($isRegister && $showTerms) : ?>
            <label class="agency-ui-auth-form__check agency-ui-auth-form__check--terms">
                <input id="<?php echo esc_attr($termsId); ?>" type="checkbox" name="terms" value="1" <?php echo $requireTerms ? 'required' : ''; ?>>
                <span>
                    <?php echo $termsLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?>
                    <?php if ($termsUrl !== '') : ?>
                        <a href="<?php echo esc_url($termsUrl); ?>"><?php echo esc_html__('Read the terms', 'agency-components'); ?></a>
                    <?php endif; ?>
                </span>
            </label>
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

        <?php if ($showSocial && $social !== []) : ?>
            <div class="agency-ui-auth-form__social">
                <?php if ($socialLabel !== '') : ?>
                    <p class="agency-ui-auth-form__social-label"><?php echo $socialLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></p>
                <?php endif; ?>
                <div class="agency-ui-auth-form__social-links">
                    <?php foreach ($social as $provider) : ?>
                        <?php
                        $label = (string) ($provider['label'] ?? '');
                        $url = (string) ($provider['url'] ?? '#');
                        $iconName = (string) ($provider['icon'] ?? 'external');
                        ?>
                        <a class="agency-ui-auth-form__social-link" href="<?php echo esc_url($url); ?>" aria-label="<?php echo esc_attr($label); ?>">
                            <?php echo $icon($iconName); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted icon set. ?>
                            <span><?php echo esc_html($label); ?></span>
                        </a>
                    <?php endforeach; ?>
                </div>
            </div>
        <?php endif; ?>
    <?php endif; ?>

    <footer class="agency-ui-auth-form__footer">
        <?php if ($isRegister || $isLost) : ?>
            <?php if ($loginLabel !== '' && $loginUrl !== '') : ?>
                <span><?php echo esc_html__('Already have an account?', 'agency-components'); ?></span>
                <a href="<?php echo esc_url($loginUrl); ?>"><?php echo $loginLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></a>
            <?php endif; ?>
        <?php else : ?>
            <?php if ($registerLabel !== '' && $registerUrl !== '') : ?>
                <span><?php echo esc_html__('New here?', 'agency-components'); ?></span>
                <a href="<?php echo esc_url($registerUrl); ?>"><?php echo $registerLabel; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by $text(). ?></a>
            <?php endif; ?>
        <?php endif; ?>
    </footer>
</form>
