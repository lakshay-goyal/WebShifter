<?php
/**
 * MCP integration block.
 *
 * Does not implement MCP. It detects the official WordPress MCP Adapter,
 * documents the supported path, guards the configured endpoint and exposes a
 * read-only discovery route for operators.
 */

declare(strict_types=1);

namespace Agency\Mcp;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private static ?self $instance = null;

    private bool $adapterPresent = false;

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public function boot(): void
    {
        if (!(bool) agency_config('mcp', 'enabled', false)) {
            return;
        }

        add_action('plugins_loaded', [$this, 'detectAdapter']);
        add_action('init', [$this, 'init']);
    }

    public function detectAdapter(): void
    {
        $this->adapterPresent = $this->adapterIsPresent();
    }

    public function init(): void
    {
        $this->detectAdapter();

        add_action('rest_api_init', [$this, 'registerRoutes']);
        add_filter('rest_pre_dispatch', [$this, 'guardRequest'], 10, 3);
        add_action('admin_menu', [$this, 'registerAdminPage']);
        add_action('admin_notices', [$this, 'maybeAdminNotice']);

        if ((bool) agency_config('mcp', 'announce', true)) {
            do_action('agency_mcp_announce', $this->discoveryPayload());
            agency_log('mcp', 'MCP block ready', [
                'adapter' => $this->adapterPresent,
                'transport' => (string) agency_config('mcp', 'transport', 'http'),
            ]);
        }
    }

    public function registerRoutes(): void
    {
        [$namespace, $route] = $this->routeParts();

        register_rest_route($namespace, $route, [
            'methods' => \WP_REST_Server::READABLE,
            'callback' => [$this, 'discovery'],
            'permission_callback' => static fn (): bool => current_user_can('manage_options'),
        ]);
    }

    public function discovery(): \WP_REST_Response
    {
        return agency_json($this->discoveryPayload());
    }

    /**
     * Read-only, non-sensitive status payload. Never includes secrets.
     *
     * @return array<string, mixed>
     */
    public function discoveryPayload(): array
    {
        [$namespace, $route] = $this->routeParts();

        return [
            'name' => (string) agency_config('mcp', 'server_name', 'agency'),
            'adapter_present' => $this->adapterPresent,
            'abilities' => $this->exposedAbilities(),
            'transport' => (string) agency_config('mcp', 'transport', 'http'),
            'endpoint' => rest_url(trim($namespace . $route, '/')),
            'require_auth' => (bool) agency_config('mcp', 'require_auth', true),
            'allowed_roles' => $this->allowedRoles(),
            'docs_url' => (string) apply_filters(
                'agency_mcp_docs_url',
                'https://wordpress.org/plugins/mcp-adapter/'
            ),
            'generated_at' => gmdate('c'),
        ];
    }

    /**
     * @return array<int, string>
     */
    public function exposedAbilities(): array
    {
        $configured = (array) agency_config('mcp', 'expose_abilities', []);
        $names = [];

        if ($configured !== []) {
            foreach ($configured as $name) {
                if (is_string($name) && trim($name) !== '') {
                    $names[] = trim($name);
                }
            }
        } else {
            $names = $this->registeredAgencyAbilities();

            if ($names === []) {
                $names = $this->knownAgencyAbilities();
            }
        }

        $names = (array) apply_filters('agency_mcp_abilities', array_values(array_unique($names)), $this);
        $clean = [];

        foreach ($names as $name) {
            if (!is_string($name)) {
                continue;
            }

            $name = sanitize_text_field($name);

            if ($name !== '' && preg_match('/^[A-Za-z0-9._\/-]+$/', $name) === 1) {
                $clean[] = $name;
            }
        }

        return array_values(array_unique($clean));
    }

    public function maybeAdminNotice(): void
    {
        if ($this->adapterPresent || !current_user_can('manage_options')) {
            return;
        }

        printf(
            '<div class="notice notice-warning"><p>%s <code>%s</code> %s <a href="%s">%s</a></p></div>',
            esc_html__('The WordPress MCP Adapter is not active. Install and activate it with', 'agency-mcp'),
            esc_html('wp plugin install mcp-adapter --activate'),
            esc_html__('before exposing abilities to MCP clients.', 'agency-mcp'),
            esc_url(admin_url('tools.php?page=agency-mcp')),
            esc_html__('Open MCP status', 'agency-mcp')
        );
    }

    public function registerAdminPage(): void
    {
        add_management_page(
            __('MCP status', 'agency-mcp'),
            __('MCP status', 'agency-mcp'),
            'manage_options',
            'agency-mcp',
            [$this, 'renderAdminPage']
        );
    }

    public function renderAdminPage(): void
    {
        if (!current_user_can('manage_options')) {
            return;
        }

        $payload = $this->discoveryPayload();
        $rows = [
            __('Adapter present', 'agency-mcp') => $payload['adapter_present'] ? __('Yes', 'agency-mcp') : __('No', 'agency-mcp'),
            __('Server name', 'agency-mcp') => (string) $payload['name'],
            __('Transport', 'agency-mcp') => (string) $payload['transport'],
            __('Endpoint', 'agency-mcp') => (string) $payload['endpoint'],
            __('Require authentication', 'agency-mcp') => $payload['require_auth'] ? __('Yes', 'agency-mcp') : __('No', 'agency-mcp'),
            __('Allowed roles', 'agency-mcp') => implode(', ', (array) $payload['allowed_roles']),
            __('AI Abilities block', 'agency-mcp') => agency_module_enabled('ai-abilities') ? __('Enabled', 'agency-mcp') : __('Disabled', 'agency-mcp'),
        ];

        echo '<div class="wrap">';
        echo '<h1>' . esc_html__('MCP status', 'agency-mcp') . '</h1>';
        echo '<p>' . esc_html__('Read-only status for the official WordPress MCP Adapter integration. No credentials are shown here.', 'agency-mcp') . '</p>';
        echo '<table class="widefat striped" style="max-width:960px"><tbody>';

        foreach ($rows as $label => $value) {
            printf(
                '<tr><th style="width:220px">%s</th><td>%s</td></tr>',
                esc_html((string) $label),
                esc_html((string) $value)
            );
        }

        echo '</tbody></table>';

        if (!$payload['adapter_present']) {
            echo '<h2>' . esc_html__('Install the adapter', 'agency-mcp') . '</h2>';
            echo '<p><code>' . esc_html('wp plugin install mcp-adapter --activate') . '</code></p>';
        }

        echo '<h2>' . esc_html__('Exposed abilities', 'agency-mcp') . '</h2>';

        if ((array) $payload['abilities'] === []) {
            echo '<p>' . esc_html__('No abilities are currently allowlisted.', 'agency-mcp') . '</p>';
        } else {
            echo '<ul style="list-style:disc;padding-left:2em">';

            foreach ((array) $payload['abilities'] as $ability) {
                echo '<li><code>' . esc_html((string) $ability) . '</code></li>';
            }

            echo '</ul>';
        }

        echo '<h2>' . esc_html__('Supported path', 'agency-mcp') . '</h2>';
        echo '<p>' . esc_html__('Abilities registered through the WordPress Abilities API are projected by the MCP Adapter. This block only detects the adapter, guards the endpoint, allowlists discovery and documents the setup. It does not reimplement MCP.', 'agency-mcp') . '</p>';
        echo '<p><a href="' . esc_url((string) $payload['docs_url']) . '" target="_blank" rel="noopener noreferrer">' . esc_html__('Adapter documentation', 'agency-mcp') . '</a></p>';
        echo '</div>';
    }

    /**
     * Enforce authentication and role policy before the adapter receives the
     * configured endpoint request. Uses only core WordPress APIs.
     */
    public function guardRequest(mixed $result, mixed $server, mixed $request): mixed
    {
        if ($result instanceof \WP_Error) {
            return $result;
        }

        if (!$request instanceof \WP_REST_Request) {
            return $result;
        }

        [$namespace, $route] = $this->routeParts();
        $expected = '/' . trim($namespace . $route, '/');

        if ($request->get_route() !== $expected) {
            return $result;
        }

        if (!(bool) agency_config('mcp', 'require_auth', true)) {
            return $result;
        }

        if (!is_user_logged_in()) {
            return new \WP_Error('agency_mcp_auth', 'Authentication is required for MCP.', ['status' => 401]);
        }

        if (!$this->userCanAccess()) {
            return new \WP_Error('agency_mcp_forbidden', 'Your account role is not allowed to use MCP.', ['status' => 403]);
        }

        return $result;
    }

    public function userCanAccess(?\WP_User $user = null): bool
    {
        if (!(bool) agency_config('mcp', 'require_auth', true)) {
            return true;
        }

        if ($user === null) {
            $user = wp_get_current_user();
        }

        if (!$user instanceof \WP_User || !$user->exists()) {
            return false;
        }

        $roles = $this->allowedRoles();
        $allowed = $roles === []
            ? user_can($user, 'manage_options')
            : array_intersect($roles, (array) $user->roles) !== [];

        return (bool) apply_filters('agency_mcp_user_can_access', $allowed, $user, $this);
    }

    /**
     * @return array<int, string>
     */
    public function allowedRoles(): array
    {
        $configured = (array) agency_config('mcp', 'allowed_roles', ['administrator', 'editor']);
        $roles = [];

        foreach ($configured as $role) {
            if (is_string($role) && trim($role) !== '') {
                $roles[] = sanitize_key($role);
            }
        }

        $roles = (array) apply_filters('agency_mcp_allowed_roles', array_values(array_unique($roles)), $this);

        return array_values(array_filter(array_map('strval', $roles)));
    }

    private function adapterIsPresent(): bool
    {
        foreach (['MCP_ADAPTER_VERSION', 'WP_MCP_ADAPTER_VERSION'] as $constant) {
            if (defined($constant)) {
                return true;
            }
        }

        foreach (['wp_mcp_adapter_init', 'mcp_adapter_init', 'wp_mcp_adapter'] as $function) {
            if (function_exists($function)) {
                return true;
            }
        }

        foreach (['MCP_Adapter', 'WP_MCP_Adapter', 'WP\\MCP\\Plugin'] as $class) {
            if (class_exists($class)) {
                return true;
            }
        }

        $plugins = (array) get_option('active_plugins', []);

        foreach ($plugins as $plugin) {
            if (!is_string($plugin)) {
                continue;
            }

            if ($plugin === 'mcp-adapter.php' || str_starts_with($plugin, 'mcp-adapter/')) {
                return true;
            }
        }

        if (is_multisite()) {
            $network = (array) get_site_option('active_sitewide_plugins', []);

            foreach (array_keys($network) as $plugin) {
                if (is_string($plugin) && ($plugin === 'mcp-adapter.php' || str_starts_with($plugin, 'mcp-adapter/'))) {
                    return true;
                }
            }
        }

        return false;
    }

    /**
     * @return array<int, string>
     */
    private function registeredAgencyAbilities(): array
    {
        if (!function_exists('wp_get_abilities')) {
            return [];
        }

        try {
            $abilities = wp_get_abilities();
        } catch (\Throwable $error) {
            agency_log('mcp', 'wp_get_abilities() could not be read', [
                'error' => $error->getMessage(),
            ]);

            return [];
        }

        if (!is_array($abilities)) {
            return [];
        }

        $names = [];

        foreach ($abilities as $key => $ability) {
            $name = '';

            if (is_string($key)) {
                $name = $key;
            } elseif (is_object($ability) && method_exists($ability, 'get_name')) {
                $name = (string) $ability->get_name();
            } elseif (is_object($ability) && isset($ability->name)) {
                $name = (string) $ability->name;
            } elseif (is_array($ability) && isset($ability['name'])) {
                $name = (string) $ability['name'];
            }

            if ($name !== '' && str_starts_with($name, 'agency/')) {
                $names[] = $name;
            }
        }

        return array_values(array_unique($names));
    }

    /**
     * @return array<int, string>
     */
    private function knownAgencyAbilities(): array
    {
        if (!agency_module_enabled('ai-abilities')) {
            return [];
        }

        $names = [];

        if ((bool) agency_config('ai-abilities', 'expose_site_info', true)) {
            $names[] = 'agency/site-info';
        }

        if ((bool) agency_config('ai-abilities', 'expose_content_summary', true)) {
            $names[] = 'agency/content-summary';
        }

        if ((bool) agency_config('ai-abilities', 'expose_search', true)) {
            $names[] = 'agency/search-content';
        }

        if ((bool) agency_config('ai-abilities', 'expose_post_reader', true)) {
            $names[] = 'agency/read-post';
        }

        if ((bool) agency_config('ai-abilities', 'expose_commerce', true) && class_exists('WooCommerce')) {
            $names[] = 'agency/search-products';
            $names[] = 'agency/get-product';
        }

        if ((bool) agency_config('ai-abilities', 'allow_write', false)) {
            $names[] = 'agency/create-draft';
        }

        return $names;
    }

    /**
     * @return array{0: string, 1: string}
     */
    private function routeParts(): array
    {
        $endpoint = (string) agency_config('mcp', 'endpoint', '/wp-json/agency/v1/mcp');
        $path = (string) (parse_url($endpoint, PHP_URL_PATH) ?: $endpoint);
        $path = '/' . ltrim($path, '/');
        $marker = '/wp-json/';
        $position = strpos($path, $marker);

        if ($position !== false) {
            $path = substr($path, $position + strlen($marker));
        } else {
            $path = ltrim($path, '/');
        }

        $segments = array_values(array_filter(
            explode('/', $path),
            static fn (string $segment): bool => $segment !== ''
        ));

        if (count($segments) >= 3 && preg_match('/^v\d+$/', $segments[1]) === 1) {
            return [$segments[0] . '/' . $segments[1], '/' . implode('/', array_slice($segments, 2))];
        }

        if (count($segments) >= 2) {
            return [$segments[0], '/' . implode('/', array_slice($segments, 1))];
        }

        return ['agency/v1', '/mcp'];
    }
}

Plugin::instance()->boot();
