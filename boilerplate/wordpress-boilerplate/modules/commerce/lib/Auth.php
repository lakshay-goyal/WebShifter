<?php
/**
 * Customer authentication service.
 *
 * Wraps WordPress and WooCommerce customer APIs with typed validation, rate
 * limiting and predictable redirect targets. Passwords are never logged or
 * returned. Account creation uses the WooCommerce customer API when available
 * so address, role and email behaviour stays consistent with the store.
 */

declare(strict_types=1);

namespace Agency\Modules\Commerce;

if (!defined('ABSPATH')) {
    exit;
}

final class Auth
{
    /**
     * @return array<string, mixed>|\WP_Error
     */
    public static function login(string $login, string $password, bool $remember = false): array|\WP_Error
    {
        $limited = self::checkRateLimit();
        if (is_wp_error($limited)) {
            return $limited;
        }

        $login = sanitize_text_field($login);
        if ($login === '' || $password === '') {
            return Permission::error('agency_login_missing', __('Enter your username or email and password.', 'agency-commerce'), 400);
        }

        self::listenForAuthCookie();
        $user = wp_signon([
            'user_login' => $login,
            'user_password' => $password,
            'remember' => $remember,
        ], function_exists('is_ssl') && is_ssl());
        $captured = self::stopListeningForAuthCookie();

        if (is_wp_error($user)) {
            do_action('agency_commerce_login_failed', $login);

            return Permission::error('agency_login_failed', __('The username or password is incorrect.', 'agency-commerce'), 401);
        }

        self::syncSessionCookie($captured);
        wp_set_current_user($user->ID);

        return [
            'user' => self::userDto($user),
            'redirect' => Settings::authLoginRedirect(),
            'nonce' => self::freshNonce(),
        ];
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|\WP_Error
     */
    public static function register(array $data): array|\WP_Error
    {
        $limited = self::checkRateLimit();
        if (is_wp_error($limited)) {
            return $limited;
        }

        if (!self::registrationOpen()) {
            return Permission::error('agency_registration_closed', __('Account registration is not open.', 'agency-commerce'), 403);
        }

        $email = sanitize_email((string) ($data['email'] ?? ''));
        $password = (string) ($data['password'] ?? '');
        $passwordConfirm = (string) ($data['password_confirm'] ?? $data['confirm_password'] ?? '');
        $username = sanitize_user((string) ($data['username'] ?? ''), true);
        $firstName = sanitize_text_field((string) ($data['first_name'] ?? ''));
        $lastName = sanitize_text_field((string) ($data['last_name'] ?? ''));
        $fullName = sanitize_text_field((string) ($data['name'] ?? ''));

        if ($firstName === '' && $lastName === '' && $fullName !== '') {
            $parts = preg_split('/\s+/', $fullName, 2) ?: [];
            $firstName = (string) ($parts[0] ?? '');
            $lastName = (string) ($parts[1] ?? '');
        }

        $phone = sanitize_text_field((string) ($data['phone'] ?? ''));
        $terms = !empty($data['terms']);

        if (!is_email($email)) {
            return Permission::error('agency_register_email', __('Enter a valid email address.', 'agency-commerce'), 400);
        }

        if (email_exists($email)) {
            return Permission::error('agency_register_exists', __('An account already exists for that email address.', 'agency-commerce'), 409);
        }

        if ($username !== '' && username_exists($username)) {
            return Permission::error('agency_register_username', __('That username is already in use.', 'agency-commerce'), 409);
        }

        if ($username !== '' && function_exists('validate_username') && !validate_username($username)) {
            return Permission::error('agency_register_username_invalid', __('Choose a valid username.', 'agency-commerce'), 400);
        }

        $passwordCheck = self::validatePassword($password);
        if (is_wp_error($passwordCheck)) {
            return $passwordCheck;
        }

        if ($passwordConfirm !== '' && !hash_equals($password, $passwordConfirm)) {
            return Permission::error('agency_register_password_mismatch', __('The passwords do not match.', 'agency-commerce'), 400);
        }

        if (Settings::bool('auth_require_terms', true) && !$terms) {
            return Permission::error('agency_register_terms', __('Accept the terms to create an account.', 'agency-commerce'), 400);
        }

        if (function_exists('wc_create_new_customer')) {
            $userId = wc_create_new_customer($email, $username, $password, [
                'first_name' => $firstName,
                'last_name' => $lastName,
                'billing_phone' => $phone,
            ]);
        } else {
            $userId = wp_create_user($username !== '' ? $username : $email, $password, $email);
        }

        if (is_wp_error($userId)) {
            return Permission::error('agency_register_failed', wp_strip_all_tags($userId->get_error_message()), 409);
        }

        $userId = (int) $userId;
        if ($firstName !== '' || $lastName !== '') {
            wp_update_user([
                'ID' => $userId,
                'first_name' => $firstName,
                'last_name' => $lastName,
            ]);
        }
        if ($phone !== '') {
            update_user_meta($userId, 'billing_phone', $phone);
        }

        self::listenForAuthCookie();
        wp_set_current_user($userId);
        wp_set_auth_cookie($userId, true, function_exists('is_ssl') && is_ssl());
        $captured = self::stopListeningForAuthCookie();
        self::syncSessionCookie($captured);

        $user = get_user_by('id', $userId);
        if (!$user instanceof \WP_User) {
            return Permission::error('agency_register_failed', __('The account was created, but sign-in failed.', 'agency-commerce'), 500);
        }

        do_action('agency_commerce_customer_registered', $userId, $user);

        return [
            'user' => self::userDto($user),
            'redirect' => Settings::authLoginRedirect(),
            'nonce' => self::freshNonce(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function logout(): array
    {
        do_action('agency_commerce_before_logout');
        wp_logout();
        unset($_COOKIE[LOGGED_IN_COOKIE]);

        return [
            'redirect' => Settings::authLogoutRedirect(),
            'nonce' => self::freshNonce(),
        ];
    }

    /**
     * @return array<string, mixed>|\WP_Error
     */
    public static function lostPassword(string $email): array|\WP_Error
    {
        $limited = self::checkRateLimit();
        if (is_wp_error($limited)) {
            return $limited;
        }

        $email = sanitize_email($email);
        if (!is_email($email)) {
            return Permission::error('agency_lost_password_email', __('Enter a valid email address.', 'agency-commerce'), 400);
        }

        $result = retrieve_password($email);
        if (is_wp_error($result)) {
            // Do not reveal whether the address exists.
            return [
                'sent' => true,
                'message' => __('If an account exists for that address, a reset link is on its way.', 'agency-commerce'),
            ];
        }

        return [
            'sent' => true,
            'message' => __('If an account exists for that address, a reset link is on its way.', 'agency-commerce'),
        ];
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|\WP_Error
     */
    public static function resetPassword(array $data): array|\WP_Error
    {
        $limited = self::checkRateLimit();
        if (is_wp_error($limited)) {
            return $limited;
        }

        $key = sanitize_text_field((string) ($data['key'] ?? ''));
        $login = sanitize_text_field((string) ($data['login'] ?? ''));
        $password = (string) ($data['password'] ?? '');
        $confirm = (string) ($data['password_confirm'] ?? $data['confirm_password'] ?? '');

        if ($key === '' || $login === '') {
            return Permission::error('agency_reset_missing', __('That reset link is incomplete.', 'agency-commerce'), 400);
        }

        $user = check_password_reset_key($key, $login);
        if (is_wp_error($user) || !$user instanceof \WP_User) {
            return Permission::error('agency_reset_invalid', __('That reset link has expired. Request a new one.', 'agency-commerce'), 400);
        }

        $passwordCheck = self::validatePassword($password);
        if (is_wp_error($passwordCheck)) {
            return $passwordCheck;
        }

        if ($confirm !== '' && !hash_equals($password, $confirm)) {
            return Permission::error('agency_reset_password_mismatch', __('The passwords do not match.', 'agency-commerce'), 400);
        }

        reset_password($user, $password);

        return [
            'user' => self::userDto($user),
            'redirect' => Settings::authLoginRedirect(),
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function currentUser(): ?array
    {
        if (!is_user_logged_in()) {
            return null;
        }

        $user = wp_get_current_user();

        return $user instanceof \WP_User ? self::userDto($user) : null;
    }

    /**
     * @return array<string, mixed>
     */
    public static function userDto(\WP_User $user): array
    {
        $userId = (int) $user->ID;
        $spent = function_exists('wc_get_customer_total_spent') ? (float) wc_get_customer_total_spent($userId) : 0.0;
        $orders = function_exists('wc_get_customer_order_count') ? (int) wc_get_customer_order_count($userId) : 0;
        $downloads = function_exists('wc_get_customer_available_downloads') ? (array) wc_get_customer_available_downloads($userId) : [];

        return [
            'id' => $userId,
            'name' => (string) $user->display_name,
            'first_name' => (string) $user->first_name,
            'last_name' => (string) $user->last_name,
            'email' => (string) $user->user_email,
            'username' => (string) $user->user_login,
            'avatar' => function_exists('get_avatar_url') ? (string) get_avatar_url($userId, ['size' => 96]) : '',
            'orders_count' => $orders,
            'total_spent' => Money::format($spent),
            'total_spent_raw' => $spent,
            'downloads_count' => count($downloads),
            'roles' => array_values((array) $user->roles),
        ];
    }

    public static function registrationOpen(): bool
    {
        if (!Settings::bool('auth_allow_registration', true)) {
            return false;
        }

        return function_exists('get_option') && (bool) get_option('users_can_register');
    }

    public static function termsRequired(): bool
    {
        return Settings::bool('auth_require_terms', true);
    }

    public static function termsUrl(): string
    {
        return Settings::termsUrl();
    }

    /**
     * @return true|\WP_Error
     */
    public static function validatePassword(string $password): true|\WP_Error
    {
        $minimum = max(6, min(72, Settings::int('auth_min_password_length', 8)));

        if (strlen($password) < $minimum) {
            return Permission::error(
                'agency_password_short',
                sprintf(
                    /* translators: %d: minimum password length. */
                    __('Use at least %d characters for your password.', 'agency-commerce'),
                    $minimum
                ),
                400
            );
        }

        return true;
    }

    public static function loginUrl(): string
    {
        $account = Settings::pageUrls()['account'];

        return function_exists('wp_login_url') ? wp_login_url($account) : $account;
    }

    public static function registerUrl(): string
    {
        return Settings::pageUrls()['account'];
    }

    public static function lostPasswordUrl(): string
    {
        $account = Settings::pageUrls()['account'];

        return function_exists('wp_lostpassword_url') ? wp_lostpassword_url($account) : $account;
    }

    public static function logoutUrl(): string
    {
        $redirect = Settings::authLogoutRedirect();

        return function_exists('wp_logout_url') ? wp_logout_url($redirect) : $redirect;
    }

    /** @var array{expiration?:int,userId?:int,token?:string} */
    private static array $authCookieCapture = [];

    /** @var callable|null */
    private static $authCookieListener = null;

    private static function listenForAuthCookie(): void
    {
        if (!function_exists('add_action')) {
            return;
        }

        self::$authCookieCapture = [];
        self::$authCookieListener = static function (
            string $cookie,
            int $expire,
            int $expiration,
            int $userId,
            string $scheme,
            string $token
        ): void {
            self::$authCookieCapture = [
                'expiration' => $expiration,
                'userId' => $userId,
                'token' => $token,
            ];
        };

        add_action('set_logged_in_cookie', self::$authCookieListener, 10, 6);
    }

    /**
     * @return array{expiration?:int,userId?:int,token?:string}
     */
    private static function stopListeningForAuthCookie(): array
    {
        if (self::$authCookieListener !== null && function_exists('remove_action')) {
            remove_action('set_logged_in_cookie', self::$authCookieListener, 10);
        }
        self::$authCookieListener = null;

        return self::$authCookieCapture;
    }

    /**
     * The current request started as a guest, so $_COOKIE does not yet contain
     * the cookie wp_signon() just sent. Mirror it so wp_create_nonce() signs a
     * nonce for the new session instead of the old one.
     *
     * @param array{expiration?:int,userId?:int,token?:string} $captured
     */
    private static function syncSessionCookie(array $captured): void
    {
        if (empty($captured['userId']) || empty($captured['token']) || !defined('LOGGED_IN_COOKIE')) {
            return;
        }
        if (!function_exists('wp_generate_auth_cookie')) {
            return;
        }

        $cookie = wp_generate_auth_cookie(
            (int) $captured['userId'],
            (int) ($captured['expiration'] ?? (time() + 2 * DAY_IN_SECONDS)),
            'logged_in',
            (string) $captured['token']
        );

        if (is_string($cookie) && $cookie !== '') {
            $_COOKIE[LOGGED_IN_COOKIE] = $cookie;
        }
    }

    private static function freshNonce(): string
    {
        return function_exists('wp_create_nonce') ? (string) wp_create_nonce('wp_rest') : '';
    }

    private static function checkRateLimit(): true|\WP_Error
    {
        $allowed = Permission::rateLimit(
            'auth_attempt',
            Settings::int('auth_rate_limit', 10),
            Settings::int('auth_rate_window', 300)
        );

        if (!$allowed) {
            return Permission::error(
                'agency_auth_rate_limited',
                __('Too many attempts. Wait a few minutes and try again.', 'agency-commerce'),
                429
            );
        }

        return true;
    }
}
