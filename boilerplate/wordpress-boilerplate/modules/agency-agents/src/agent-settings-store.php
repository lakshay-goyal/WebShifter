<?php

declare(strict_types=1);

namespace Agency\Agents;

require_once __DIR__ . '/agent-secret-box.php';

/**
 * Per-site settings the client enters in Agency Agents → Setup.
 *
 * Resolution order for every reader (agency_agents_setting()):
 *   1. the value saved in this site's database (option agency_agents_settings; secrets encrypted),
 *   2. a PHP constant AGENCY_<MODULE>_<KEY> (optional agency default, for example in wp-config.php),
 *   3. agency_setting(): the composition config, Settings → Client settings and AGENCY_* environment variables.
 * Nothing is required in constants or the environment; they only pre-fill defaults for the agency.
 */
final class AgentSettingsStore
{
    public const OPTION = 'agency_agents_settings';

    private static ?array $cache = null;

    /**
     * Field registry. type: string|text|email|url|secret|int|bool|enum|time|timezone|readonly.
     * @return array<string,array<string,mixed>> keyed "module.key"
     */
    public static function fields(): array
    {
        $f = static fn (string $channel, string $label, string $type, array $extra = []) => ['channel' => $channel, 'label' => $label, 'type' => $type] + $extra;
        return [
            'email-automation.enabled' => $f('email', __('Run email automation on this site', 'agency-agents'), 'bool', ['help' => __('Sending still needs a published package that you activate in the email editor.', 'agency-agents')]),
            'marketing-data.resend_api_key' => $f('email', __('Resend API key', 'agency-agents'), 'secret', ['pattern' => '/^re_[A-Za-z0-9_-]{8,200}$/D', 'help' => __('Create a sending key in Resend → API Keys. Without it, mail goes through the site SMTP/wp_mail.', 'agency-agents')]),
            'marketing-data.webhook_secret' => $f('email', __('Resend webhook signing secret', 'agency-agents'), 'secret', ['pattern' => '/^whsec_[A-Za-z0-9+\/=]{16,200}$/D', 'help' => __('Resend → Webhooks → your endpoint → signing secret (starts with whsec_).', 'agency-agents')]),
            'marketing-data.bridge_secret' => $f('email', __('Storefront bridge secret (signed events)', 'agency-agents'), 'secret', ['min_length' => 32, 'help' => __('Shared with your headless storefront server, which signs event, notify-me and product-view requests. Use “Generate bridge secret” below.', 'agency-agents')]),
            'email-automation.from_name' => $f('email', __('From name', 'agency-agents'), 'string', ['max' => 200]),
            'email-automation.from_address' => $f('email', __('From address', 'agency-agents'), 'email'),
            'email-automation.reply_to' => $f('email', __('Reply-to address', 'agency-agents'), 'email'),
            'email-automation.store_name' => $f('email', __('Store name', 'agency-agents'), 'string', ['max' => 200, 'default' => static fn () => function_exists('get_bloginfo') ? (string) get_bloginfo('name') : '']),
            'email-automation.store_url' => $f('email', __('Store URL', 'agency-agents'), 'url', ['default' => static fn () => function_exists('home_url') ? (string) home_url('/') : '']),
            'email-automation.postal_address' => $f('email', __('Postal address (shown in every marketing email)', 'agency-agents'), 'text', ['max' => 1000]),
            'email-automation.preferences_url' => $f('email', __('Email preferences page URL', 'agency-agents'), 'url', ['help' => __('A page where customers manage their email preferences, for example your My Account page.', 'agency-agents')]),
            'email-automation.timezone' => $f('email', __('Store timezone', 'agency-agents'), 'timezone', ['default' => static fn () => function_exists('wp_timezone_string') ? (string) wp_timezone_string() : 'UTC']),
            'email-automation.global_cap_count' => $f('email', __('Global cap: marketing emails per customer', 'agency-agents'), 'int', ['min' => 0, 'max' => 50, 'help' => __('0 turns the cap off. Sends over the cap wait, they are never dropped.', 'agency-agents')]),
            'email-automation.global_cap_days' => $f('email', __('Global cap window (days)', 'agency-agents'), 'int', ['min' => 1, 'max' => 30]),
            'email-automation.quiet_hours_start' => $f('email', __('Quiet hours start (HH:MM)', 'agency-agents'), 'time'),
            'email-automation.quiet_hours_end' => $f('email', __('Quiet hours end (HH:MM)', 'agency-agents'), 'time'),
            'email-automation.inactivity_delay_seconds' => $f('email', __('Cart/checkout inactivity before recovery (seconds)', 'agency-agents'), 'int', ['min' => 60, 'max' => 2592000]),
            'marketing-data.tracking_state' => $f('email', __('Open and click tracking is enabled in Resend', 'agency-agents'), 'enum', ['options' => ['enabled' => __('Enabled', 'agency-agents'), 'disabled' => __('Disabled', 'agency-agents'), 'unknown' => __('Not sure', 'agency-agents')]]),
            'pinterest-agent.service_url' => $f('pinterest', __('Pinterest agent service URL', 'agency-agents'), 'url', ['allow_loopback' => true, 'help' => __('The HTTPS origin your agency gave you, without a path.', 'agency-agents')]),
            'pinterest-agent.tenant_id' => $f('pinterest', __('Tenant ID', 'agency-agents'), 'string', ['pattern' => '/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/D']),
            'pinterest-agent.viewer_token' => $f('pinterest', __('Viewer token (read)', 'agency-agents'), 'secret', ['min_length' => 32]),
            'pinterest-agent.operator_token' => $f('pinterest', __('Operator token (commands)', 'agency-agents'), 'secret', ['min_length' => 32]),
            'pinterest-agent.feed_token' => $f('pinterest', __('Product feed token', 'agency-agents'), 'secret', ['min_length' => 32]),
            'pinterest-agent.pinterest_app_id' => $f('pinterest', __('Pinterest app ID (for authorization)', 'agency-agents'), 'string', ['pattern' => '/^\d{4,30}$/D']),
            'pinterest-agent.allow_loopback_service' => $f('pinterest', __('Allow a same-server (loopback) agent', 'agency-agents'), 'readonly', ['help' => __('Agency-only. Set AGENCY_PINTEREST_AGENT_ALLOW_LOOPBACK_SERVICE in wp-config.php or the environment.', 'agency-agents')]),
            'agency-agents.remove_data_on_uninstall' => $f('general', __('Delete all agent data when the plugin is uninstalled', 'agency-agents'), 'bool', ['help' => __('Off by default. When on, deleting the plugin removes its tables, options and customer meta.', 'agency-agents')]),
        ];
    }

    /** @return list<string> */
    public static function channelFields(string $channel): array
    {
        return array_keys(array_filter(self::fields(), static fn ($field) => $field['channel'] === $channel));
    }

    private static function load(): array
    {
        if (self::$cache === null) {
            $raw = function_exists('get_option') ? get_option(self::OPTION, []) : [];
            self::$cache = is_array($raw) ? $raw + ['values' => [], 'secrets' => []] : ['values' => [], 'secrets' => []];
        }
        return self::$cache;
    }

    public static function flush(): void
    {
        self::$cache = null;
    }

    public static function hasStored(string $module, string $key): bool
    {
        $data = self::load();
        return array_key_exists($key, $data['values'][$module] ?? []) || isset($data['secrets'][$module][$key]);
    }

    /** The resolved value: database, then constant, then composition/env, then $default. */
    public static function value(string $module, string $key, mixed $default = null): mixed
    {
        $data = self::load();
        if (array_key_exists($key, $data['values'][$module] ?? [])) {
            return $data['values'][$module][$key];
        }
        if (isset($data['secrets'][$module][$key]['c'])) {
            try {
                return AgentSecretBox::decrypt((string) $data['secrets'][$module][$key]['c'], $module . '.' . $key);
            } catch (\Throwable) {
                // Unreadable after a key change: fall through to the agency default; the wizard shows "re-enter".
            }
        }
        return self::fallback($module, $key, $default);
    }

    public static function fallback(string $module, string $key, mixed $default = null): mixed
    {
        $constant = 'AGENCY_' . strtoupper(str_replace('-', '_', $module)) . '_' . strtoupper($key);
        if (defined($constant)) {
            return constant($constant);
        }
        if (function_exists('agency_setting')) {
            return agency_setting($module, $key, $default);
        }
        $env = getenv($constant);
        return $env === false || $env === '' ? $default : $env;
    }

    /** Field default for display: registry default, else the agency fallback. */
    public static function displayValue(string $name): mixed
    {
        [$module, $key] = explode('.', $name, 2);
        $field = self::fields()[$name] ?? [];
        $default = isset($field['default']) && is_callable($field['default']) ? ($field['default'])() : null;
        return self::value($module, $key, $default);
    }

    /** @return array{state:'set'|'unset'|'unreadable'|'agency-default', hint:string, updated_at:int} */
    public static function secretStatus(string $module, string $key): array
    {
        $data = self::load();
        $stored = $data['secrets'][$module][$key] ?? null;
        if (is_array($stored) && isset($stored['c'])) {
            try {
                AgentSecretBox::decrypt((string) $stored['c'], $module . '.' . $key);
                return ['state' => 'set', 'hint' => (string) ($stored['hint'] ?? ''), 'updated_at' => (int) ($stored['at'] ?? 0)];
            } catch (\Throwable) {
                return ['state' => 'unreadable', 'hint' => (string) ($stored['hint'] ?? ''), 'updated_at' => (int) ($stored['at'] ?? 0)];
            }
        }
        $fallback = (string) self::fallback($module, $key, '');
        return $fallback !== '' ? ['state' => 'agency-default', 'hint' => substr($fallback, -4), 'updated_at' => 0] : ['state' => 'unset', 'hint' => '', 'updated_at' => 0];
    }

    /**
     * Validate every submitted field first; nothing is written when one is invalid.
     * @param array<string,mixed> $input "module.key" => raw string|bool (secrets: '' keeps the saved value)
     * @param list<string> $clear names to remove (secret "clear" or "use agency default")
     * @return array<string,string> errors keyed by field name; empty on success
     */
    public static function save(array $input, array $clear = []): array
    {
        $fields = self::fields();
        $errors = [];
        $values = [];
        $secrets = [];
        foreach ($input as $name => $raw) {
            $field = $fields[$name] ?? null;
            if (!$field) {
                $errors[$name] = 'Unknown setting.';
                continue;
            }
            if ($field['type'] === 'readonly' || in_array($name, $clear, true)) {
                continue;
            }
            try {
                if ($field['type'] === 'secret') {
                    $text = trim((string) $raw);
                    if ($text === '') {
                        continue;
                    }
                    self::validateSecret($field, $text);
                    $secrets[$name] = $text;
                } else {
                    $values[$name] = self::normalize($field, $raw);
                }
            } catch (\InvalidArgumentException $error) {
                $errors[$name] = $error->getMessage();
            }
        }
        $tokens = [];
        foreach (['viewer_token', 'operator_token', 'feed_token'] as $role) {
            $name = 'pinterest-agent.' . $role;
            $tokens[$role] = $secrets[$name] ?? (in_array($name, $clear, true) ? '' : (string) self::value('pinterest-agent', $role, ''));
        }
        $present = array_filter($tokens, 'strlen');
        if (count($present) > 1 && count(array_unique($present)) !== count($present)) {
            $errors['pinterest-agent.operator_token'] = 'Viewer, operator and feed tokens must all be different.';
        }
        if ($errors) {
            return $errors;
        }
        $data = self::load();
        foreach ($clear as $name) {
            if (!isset($fields[$name])) {
                continue;
            }
            [$module, $key] = explode('.', $name, 2);
            unset($data['values'][$module][$key], $data['secrets'][$module][$key]);
        }
        foreach ($values as $name => $value) {
            [$module, $key] = explode('.', $name, 2);
            $data['values'][$module][$key] = $value;
        }
        foreach ($secrets as $name => $secret) {
            [$module, $key] = explode('.', $name, 2);
            $data['secrets'][$module][$key] = ['c' => AgentSecretBox::encrypt($secret, $name), 'hint' => substr($secret, -4), 'at' => time()];
        }
        $data['updated_at'] = time();
        if (function_exists('update_option')) {
            update_option(self::OPTION, $data, false);
        }
        self::$cache = $data;
        if (function_exists('do_action')) {
            do_action('agency_agents_settings_saved', array_keys($values + $secrets), $clear);
        }
        return [];
    }

    private static function validateSecret(array $field, string $text): void
    {
        if (preg_match('/[\s]/', $text) || strlen($text) > 4096) {
            throw new \InvalidArgumentException('Paste the value without spaces or line breaks.');
        }
        if (isset($field['pattern']) && !preg_match($field['pattern'], $text)) {
            throw new \InvalidArgumentException('This does not look like a valid value. Copy it again from the provider.');
        }
        if (isset($field['min_length']) && strlen($text) < $field['min_length']) {
            throw new \InvalidArgumentException(sprintf('Use at least %d characters.', $field['min_length']));
        }
    }

    public static function normalize(array $field, mixed $raw): mixed
    {
        $text = is_string($raw) ? trim($raw) : $raw;
        switch ($field['type']) {
            case 'bool':
                return $raw === true || in_array($text, ['1', 'yes', 'on', 'true'], true);
            case 'int':
                if (!is_int($text) && !(is_string($text) && preg_match('/^-?\d{1,10}$/D', $text))) {
                    throw new \InvalidArgumentException('Enter a whole number.');
                }
                $n = (int) $text;
                if ((isset($field['min']) && $n < $field['min']) || (isset($field['max']) && $n > $field['max'])) {
                    throw new \InvalidArgumentException(sprintf('Enter a number from %d to %d.', $field['min'] ?? 0, $field['max'] ?? PHP_INT_MAX));
                }
                return $n;
            case 'enum':
                if (!isset($field['options'][$text])) {
                    throw new \InvalidArgumentException('Choose one of the listed options.');
                }
                return $text;
            case 'time':
                if ($text !== '' && !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/D', (string) $text)) {
                    throw new \InvalidArgumentException('Use 24-hour HH:MM, for example 21:00.');
                }
                return (string) $text;
            case 'timezone':
                try {
                    new \DateTimeZone($text === '' ? 'UTC' : (string) $text);
                } catch (\Throwable) {
                    throw new \InvalidArgumentException('Choose a valid timezone such as Europe/London.');
                }
                return (string) $text;
            case 'email':
                if ($text !== '' && (!filter_var($text, FILTER_VALIDATE_EMAIL) || preg_match('/[\r\n]/', (string) $text))) {
                    throw new \InvalidArgumentException('Enter a valid email address.');
                }
                return (string) $text;
            case 'url':
                if ($text === '') {
                    return '';
                }
                $parts = parse_url((string) $text);
                $loopback = !empty($field['allow_loopback']) && in_array(strtolower((string) ($parts['host'] ?? '')), ['127.0.0.1', 'localhost', '[::1]', '::1'], true);
                if (!$parts || empty($parts['host']) || isset($parts['user']) || isset($parts['pass']) || (($parts['scheme'] ?? '') !== 'https' && !(($parts['scheme'] ?? '') === 'http' && $loopback))) {
                    throw new \InvalidArgumentException('Enter a complete https:// URL.');
                }
                return rtrim((string) $text, ' ');
            case 'string':
            case 'text':
                $max = (int) ($field['max'] ?? 500);
                if (!is_string($text) || strlen($text) > $max || ($field['type'] === 'string' && preg_match('/[\r\n]/', $text))) {
                    throw new \InvalidArgumentException(sprintf('Use at most %d characters on one line.', $max));
                }
                if (isset($field['pattern']) && $text !== '' && !preg_match($field['pattern'], $text)) {
                    throw new \InvalidArgumentException('This value has an invalid format.');
                }
                return $text;
        }
        throw new \InvalidArgumentException('Unsupported field.');
    }
}
