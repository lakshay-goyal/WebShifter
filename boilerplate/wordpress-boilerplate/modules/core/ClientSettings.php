<?php
/** Persisted client controls. Native WordPress/Woo options retain ownership. */
declare(strict_types=1);
namespace Agency\Core;
if (!defined('ABSPATH')) { exit; }

final class ClientSettings
{
    public const OPTION = 'agency_client_settings';
    private const NATIVE = [
        'core.brand_name' => ['blogname', 'string'],
        'commerce.checkout_guest' => ['woocommerce_enable_guest_checkout', 'yes'],
        'commerce.auth_allow_registration' => ['woocommerce_enable_myaccount_registration', 'yes'],
        'commerce.checkout_phone_required' => ['woocommerce_checkout_phone_field', 'required'],
        'woocommerce.checkout_company_field' => ['woocommerce_checkout_company_field', 'string'],
        'woocommerce.checkout_phone_field' => ['woocommerce_checkout_phone_field', 'string'],
        'woocommerce.currency' => ['woocommerce_currency', 'string'],
        'woocommerce.country' => ['woocommerce_default_country', 'string'],
    ];
    private const NATIVE_ONLY = ['woocommerce.enable_cod', 'woocommerce.cod_title'];

    public static function definitions(string $module): array
    {
        $settings = agency_manifest()['modules'][$module]['settings'] ?? [];
        return array_filter($settings, static fn ($field, $key): bool =>
            is_array($field) && empty($field['sensitive']) && ($field['clientEditable'] ?? true)
            && !isset(self::NATIVE[$module . '.' . $key]) && !in_array($module . '.' . $key, self::NATIVE_ONLY, true), ARRAY_FILTER_USE_BOTH);
    }

    public static function values(string $module, array $defaults): array
    {
        $saved = get_option(self::OPTION, []);
        foreach (self::definitions($module) as $key => $definition) {
            if (isset($saved[$module]) && array_key_exists($key, $saved[$module])) $defaults[$key] = $saved[$module][$key];
        }
        foreach (self::NATIVE as $name => [$option, $kind]) {
            [$owner, $key] = explode('.', $name, 2);
            if ($owner !== $module) continue;
            $missing = new \stdClass();
            $value = get_option($option, $missing);
            if ($value !== $missing) $defaults[$key] = $kind === 'string' ? (string) $value : $value === $kind;
        }
        return $defaults;
    }

    public static function hasOverride(string $module, string $key): bool
    {
        if (isset(self::NATIVE[$module . '.' . $key])) return true;
        $saved = get_option(self::OPTION, []);
        return isset(self::definitions($module)[$key]) && isset($saved[$module]) && array_key_exists($key, $saved[$module]);
    }

    /** Validate before writing anything; malformed requests preserve every old value. */
    public static function save(string $module, array $input, ?string $revision = null): array|\WP_Error
    {
        if (!current_user_can('manage_options')) return new \WP_Error('agency_settings_forbidden', 'You cannot change client settings.', ['status' => 403]);
        $definitions = self::definitions($module);
        if (!$definitions) return new \WP_Error('agency_settings_module', 'No editable settings in this service.', ['status' => 400]);
        $saved = get_option(self::OPTION, []);
        if (!is_array($saved)) $saved = [];
        if ($revision !== null && !hash_equals(self::revision($saved[$module] ?? []), $revision)) return new \WP_Error('agency_settings_conflict', 'Settings changed in another session. Reload before saving.', ['status' => 409]);
        $values = $saved[$module] ?? [];
        foreach ($input as $key => $value) {
            if (!isset($definitions[$key])) return new \WP_Error('agency_settings_unknown', 'Unknown or protected setting: ' . $key, ['status' => 400]);
            if ($value === null) { unset($values[$key]); continue; }
            $definition = $definitions[$key];
            $type = $definition['type'] ?? '';
            $valid = match ($type) {
                'string' => is_string($value), 'boolean' => is_bool($value),
                'integer' => is_int($value), 'number' => (is_int($value) || is_float($value)) && is_finite((float) $value),
                'array' => is_array($value) && array_is_list($value), 'object' => is_array($value) && (!array_is_list($value) || $value === []), default => false,
            };
            if (!$valid || (isset($definition['enum']) && !in_array($value, $definition['enum'], true))
                || (is_numeric($value) && (isset($definition['minimum']) && $value < $definition['minimum'] || isset($definition['maximum']) && $value > $definition['maximum']))) {
                return new \WP_Error('agency_settings_invalid', 'Invalid value for ' . $key, ['status' => 400]);
            }
            if (is_string($value) && $value !== '' && str_ends_with($key, 'email') && !filter_var($value, FILTER_VALIDATE_EMAIL)) {
                return new \WP_Error('agency_settings_invalid', 'Invalid email address for ' . $key, ['status' => 400]);
            }
            if (is_string($value) && $value !== '' && str_ends_with($key, '_url') && !str_starts_with($value, '/') && (!filter_var($value, FILTER_VALIDATE_URL) || !in_array(strtolower((string) parse_url($value, PHP_URL_SCHEME)), ['https', 'http'], true))) {
                return new \WP_Error('agency_settings_invalid', 'Use an HTTP(S) URL or site-relative path for ' . $key, ['status' => 400]);
            }
            if (strlen((string) wp_json_encode($value)) > 65536) return new \WP_Error('agency_settings_invalid', 'Setting is too large: ' . $key, ['status' => 400]);
            // Admin values remain data, including nested lists. Renderers still
            // escape their own output; HTML snippets use a dedicated editor.
            $values[$key] = self::sanitize($value);
        }
        $saved[$module] = $values;
        update_option(self::OPTION, $saved, false);
        do_action('agency_client_settings_updated', $module, array_keys($input));
        return $values;
    }

    private static function sanitize(mixed $value): mixed
    {
        if (is_array($value)) return array_map([self::class, 'sanitize'], $value);
        return is_string($value) ? sanitize_textarea_field($value) : $value;
    }

    public static function revision(array $values): string { return hash('sha256', (string) wp_json_encode($values)); }

    public static function boot(): void
    {
        add_action('admin_menu', static function (): void {
            add_options_page(__('Client settings', 'agency-core'), __('Client settings', 'agency-core'), 'manage_options', 'agency-client-settings', [self::class, 'render']);
        });
        add_action('admin_post_agency_client_settings', [self::class, 'submit']);
    }

    public static function submit(): void
    {
        if (!current_user_can('manage_options')) wp_die('Not authorized.', '', ['response' => 403]);
        check_admin_referer('agency_client_settings');
        if (!is_string($_POST['module'] ?? null) || !is_array($_POST['values'] ?? null)) wp_die('Invalid settings request.', '', ['response' => 400]);
        $module = sanitize_key(wp_unslash($_POST['module']));
        $input = []; $posted = wp_unslash($_POST['values'] ?? []);
        foreach (self::definitions($module) as $key => $definition) {
            if (!empty($_POST['reset'][$key])) { $input[$key] = null; continue; }
            $value = $posted[$key] ?? ($definition['type'] === 'boolean' ? '0' : '');
            if (!is_string($value) || ($definition['type'] === 'boolean' && !in_array($value, ['0', '1'], true))) wp_die('Invalid value for ' . esc_html($key), '', ['response' => 400]);
            $input[$key] = match ($definition['type']) {
                'boolean' => $value === '1',
                'integer', 'number' => json_decode((string) $value, true),
                'array', 'object' => json_decode((string) $value, true),
                default => $value,
            };
            if ($input[$key] === null) wp_die('Invalid value for ' . esc_html($key) . '. Use the back button; no changes were saved.', '', ['response' => 400]);
        }
        $result = self::save($module, $input, sanitize_text_field(wp_unslash($_POST['revision'] ?? '')));
        if (is_wp_error($result)) wp_die(esc_html($result->get_error_message()), '', ['response' => $result->get_error_data()['status'] ?? 400]);
        wp_safe_redirect(add_query_arg(['page' => 'agency-client-settings', 'module' => $module, 'saved' => '1'], admin_url('options-general.php')));
        exit;
    }

    public static function render(): void
    {
        if (!current_user_can('manage_options')) return;
        $modules = agency_manifest()['modules'] ?? [];
        $module = sanitize_key(wp_unslash($_GET['module'] ?? 'core'));
        if (!isset($modules[$module])) $module = 'core';
        echo '<div class="wrap"><h1>' . esc_html__('Client settings', 'agency-core') . '</h1>';
        echo '<p>' . esc_html__('Changes save immediately and are read on the next request. Theme layout, typography, palettes and media use the Site Editor; products, payment, currency, checkout and registration use native WooCommerce settings.', 'agency-core') . '</p>';
        echo '<p><a href="' . esc_url(admin_url('site-editor.php')) . '">Site Editor</a> · <a href="' . esc_url(admin_url('admin.php?page=wc-settings')) . '">WooCommerce settings</a> · <a href="' . esc_url(admin_url('options-general.php')) . '">Site title and language</a></p>';
        foreach ($modules as $id => $entry) if (self::definitions($id)) echo '<a class="button" style="margin:0 6px 6px 0" href="' . esc_url(add_query_arg(['page' => 'agency-client-settings', 'module' => $id], admin_url('options-general.php'))) . '">' . esc_html($entry['name']) . '</a>';
        if (isset($_GET['saved'])) echo '<div class="notice notice-success"><p>Settings saved.</p></div>';
        $saved = get_option(self::OPTION, []);
        $values = agency_config($module, null, []);
        echo '<h2>' . esc_html($modules[$module]['name']) . '</h2><form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">';
        wp_nonce_field('agency_client_settings');
        echo '<input type="hidden" name="action" value="agency_client_settings"><input type="hidden" name="module" value="' . esc_attr($module) . '"><input type="hidden" name="revision" value="' . esc_attr(self::revision($saved[$module] ?? [])) . '"><table class="form-table">';
        foreach (self::definitions($module) as $key => $field) {
            $value = $values[$key] ?? $field['default']; $name = 'values[' . $key . ']';
            echo '<tr><th><label for="agency-' . esc_attr($key) . '">' . esc_html($field['label'] ?? $key) . '</label></th><td>';
            $attrs = ' id="agency-' . esc_attr($key) . '" name="' . esc_attr($name) . '"';
            if (isset($field['enum'])) {
                echo '<select' . $attrs . '>';
                foreach ($field['enum'] as $option) echo '<option value="' . esc_attr((string) $option) . '"' . selected($value, $option, false) . '>' . esc_html((string) $option) . '</option>';
                echo '</select>';
            } elseif ($field['type'] === 'boolean') echo '<input type="checkbox"' . $attrs . ' value="1"' . checked($value, true, false) . '>';
            elseif (in_array($field['type'], ['array', 'object'], true)) echo '<textarea class="large-text code" rows="5"' . $attrs . '>' . esc_textarea((string) wp_json_encode($value, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)) . '</textarea>';
            else echo '<input class="regular-text" type="' . (in_array($field['type'], ['integer', 'number'], true) ? 'number' : 'text') . '" step="' . ($field['type'] === 'integer' ? '1' : 'any') . '"' . $attrs . ' value="' . esc_attr((string) $value) . '">';
            echo '<p class="description">' . esc_html($field['description'] ?? '') . '</p><label><input type="checkbox" name="reset[' . esc_attr($key) . ']" value="1"> ' . esc_html__('Restore configured default', 'agency-core') . '</label></td></tr>';
        }
        echo '</table>'; submit_button(); echo '</form></div>';
    }
}
