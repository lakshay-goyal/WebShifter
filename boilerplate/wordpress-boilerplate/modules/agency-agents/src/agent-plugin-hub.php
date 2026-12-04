<?php

declare(strict_types=1);

namespace Agency\Agents;

if (!defined('ABSPATH')) {
    exit;
}

/**
 * Agency Agents → Overview and Plugins: one hub for the email, WhatsApp, Pinterest and marketing-history screens.
 *
 * - Catalog: first-party entries below, extended or replaced through the `agency_agents_plugin_catalog` filter.
 *   An entry is listed only when its module is loaded on this site and only for the site's agent tier
 *   (one-time or premium; "shared" engine screens are always listed). The composition already refuses mixed tiers
 *   (bin/agency.mjs assertSingleAgentTier); the hub repeats the rule so a hand-edited site never shows both.
 * - Workspace registry: the non-autoloaded option `agency_agents_plugin_workspaces`. Adding a workspace only pins it
 *   to the overview and shared navigation. It never enables sending, a provider or a Premium account.
 * - Shared navigation: modules register their page under the parent returned by the
 *   `agency_agents_admin_menu_parent` filter, so with this hub loaded every agency screen sits under Agency Agents.
 *   Old Tools URLs (tools.php?page=…) redirect to the same page under admin.php.
 */
final class AgentPluginHub
{
    public const PARENT = 'agency-agents';
    public const OVERVIEW = 'agency-agents-overview';
    public const LIBRARY = 'agency-agents-plugins';
    public const OPTION = 'agency_agents_plugin_workspaces';
    public const ADD_ACTION = 'agency_agents_plugin_add';
    public const REMOVE_ACTION = 'agency_agents_plugin_remove';
    public const CAPABILITY = 'manage_options';
    public const TIERS = ['one-time', 'premium', 'shared'];
    public const MAX_WORKSPACES = 50;
    public const STYLE_HANDLE = 'agency-agents-admin';

    /** Old admin screens: page slug => the parent file it used to live under. */
    public const LEGACY_PARENTS = [
        'agency-email-marketing' => 'tools.php',
        'agency-email-agent-premium' => 'tools.php',
        'agency-marketing' => 'tools.php',
        'agency-whatsapp' => 'tools.php',
        'agency-whatsapp-premium' => 'tools.php',
        'agency-pinterest-launch' => 'woocommerce',
        'agency-pinterest-premium' => 'woocommerce',
    ];

    /** Pages that belong to Agency Agents itself (setup, packages, dashboard, hub). */
    public const OWN_PAGES = [self::PARENT, self::OVERVIEW, self::LIBRARY, 'agency-agents-packages', 'agency-agents-dashboard'];

    public static function register(): void
    {
        add_filter('agency_agents_admin_menu_parent', static fn (): string => self::PARENT);
        add_action('admin_menu', [self::class, 'registerMenu'], 15);
        add_action('admin_menu', [self::class, 'redirectLegacyScreen'], PHP_INT_MAX);
        add_action('admin_post_' . self::ADD_ACTION, [self::class, 'handleAdd']);
        add_action('admin_post_' . self::REMOVE_ACTION, [self::class, 'handleRemove']);
        add_action('admin_enqueue_scripts', [self::class, 'enqueueStyles']);
        add_action('all_admin_notices', [self::class, 'renderSharedNavigation'], 1);
    }

    public static function registerMenu(): void
    {
        add_submenu_page(self::PARENT, __('Agency Agents overview', 'agency-agents'), __('Overview', 'agency-agents'), self::CAPABILITY, self::OVERVIEW, [self::class, 'renderOverview'], 0);
        add_submenu_page(self::PARENT, __('Agency plugins', 'agency-agents'), __('Plugins', 'agency-agents'), self::CAPABILITY, self::LIBRARY, [self::class, 'renderLibrary'], 1);
    }

    // ---- Catalog (pure; unit-tested) -----------------------------------------------------------------------------

    /** @return list<array<string,mixed>> first-party entries; detection and status read local state only. */
    public static function defaultCatalog(): array
    {
        $setup = static fn (string $tab): array => ['label' => __('Setup', 'agency-agents'), 'page' => self::PARENT, 'args' => ['tab' => $tab]];
        $history = ['label' => __('Customer history', 'agency-agents'), 'page' => 'agency-marketing'];
        $inbox = ['label' => __('Inbox & connection', 'agency-agents'), 'page' => 'agency-whatsapp'];
        $pinterest = static fn (string $profile): bool => class_exists('Agency\\Modules\\PinterestEngine\\PinterestPluginFactory')
            && in_array($profile, \Agency\Modules\PinterestEngine\PinterestPluginFactory::registeredProfiles(), true);
        $pinterestStatus = static function (string $profile): array {
            $settings = get_option('agency_pinterest_' . $profile . '_settings', null);
            return ['present' => is_array($settings), 'active' => is_array($settings) && !empty($settings['enabled'])];
        };
        return [
            [
                'id' => 'email', 'tier' => 'one-time', 'module' => 'email-automation', 'category' => 'marketing',
                'name' => __('Email marketing', 'agency-agents'),
                'description' => __('Create emails, arrange sequences and manage sending.', 'agency-agents'),
                'page' => 'agency-email-marketing',
                'detect' => 'Agency\\Modules\\EmailAutomation\\EmailAutomationWordPressPlugin',
                'status' => static function (): array {
                    $workspace = get_option('agency_email_editor_v1', null);
                    return ['present' => is_array($workspace), 'active' => is_array($workspace) && !empty($workspace['published']) && !empty($workspace['active'])];
                },
                'links' => [['label' => __('Templates & sequences', 'agency-agents'), 'page' => 'agency-email-marketing'], $history, $setup('email')],
            ],
            [
                'id' => 'whatsapp', 'tier' => 'one-time', 'module' => 'whatsapp-automation', 'category' => 'support',
                'name' => __('WhatsApp support', 'agency-agents'),
                'description' => __('Answer customers from one inbox and run the support chatbot.', 'agency-agents'),
                'page' => 'agency-whatsapp',
                'detect' => 'Agency\\Modules\\WhatsAppAutomation\\WhatsAppAutomationWordPressPlugin',
                'links' => [$inbox, $setup('whatsapp')],
            ],
            [
                'id' => 'pinterest', 'tier' => 'one-time', 'module' => 'pinterest-agent', 'category' => 'marketing',
                'name' => __('Pinterest Agent', 'agency-agents'),
                'description' => __('Prepare your catalog, review Pins and organize your launch.', 'agency-agents'),
                'page' => 'agency-pinterest-launch',
                'detect' => static fn (): bool => $pinterest('launch'),
                'status' => static fn (): array => $pinterestStatus('launch'),
                'links' => [['label' => __('Launch workspace', 'agency-agents'), 'page' => 'agency-pinterest-launch'], $setup('pinterest')],
            ],
            [
                'id' => 'email-premium', 'tier' => 'premium', 'module' => 'email-agent-premium', 'category' => 'growth',
                'name' => __('Email Premium', 'agency-agents'),
                'description' => __('Review email performance, customer insights and campaigns.', 'agency-agents'),
                'page' => 'agency-email-agent-premium',
                'detect' => 'Agency\\Modules\\EmailAgentPremium\\PremiumPluginFactory',
                'status' => static function (): array {
                    $state = get_option('agency_email_agent_premium_state_v1', null);
                    return ['present' => is_array($state), 'active' => is_array($state) && !empty($state['enabled'])];
                },
                'links' => [['label' => __('Performance & campaigns', 'agency-agents'), 'page' => 'agency-email-agent-premium'], $history, $setup('email')],
            ],
            [
                'id' => 'whatsapp-premium', 'tier' => 'premium', 'module' => 'whatsapp-agent-premium', 'category' => 'growth',
                'name' => __('WhatsApp Premium', 'agency-agents'),
                'description' => __('Review support performance and prepare approved outreach.', 'agency-agents'),
                'page' => 'agency-whatsapp-premium',
                'detect' => 'Agency\\Modules\\WhatsAppAgentPremium\\PremiumWordPressPluginFactory',
                'status' => static function (): array {
                    $enabled = get_option('agency_whatsapp_premium_enabled', null);
                    return ['present' => $enabled !== null && $enabled !== false, 'active' => (bool) $enabled];
                },
                'links' => [['label' => __('Performance & outreach', 'agency-agents'), 'page' => 'agency-whatsapp-premium'], $inbox, $setup('whatsapp')],
            ],
            [
                'id' => 'pinterest-premium', 'tier' => 'premium', 'module' => 'pinterest-agent-premium', 'category' => 'growth',
                'name' => __('Pinterest Premium', 'agency-agents'),
                'description' => __('Plan content, review growth and schedule approved Pins.', 'agency-agents'),
                'page' => 'agency-pinterest-premium',
                'detect' => static fn (): bool => $pinterest('premium'),
                'status' => static fn (): array => $pinterestStatus('premium'),
                'links' => [['label' => __('Growth workspace', 'agency-agents'), 'page' => 'agency-pinterest-premium'], $setup('pinterest')],
            ],
            [
                'id' => 'marketing-history', 'tier' => 'shared', 'module' => 'marketing-data', 'category' => 'insights',
                'name' => __('Marketing history', 'agency-agents'),
                'description' => __('See every email and WhatsApp message a customer received, with consent and outcomes.', 'agency-agents'),
                'page' => 'agency-marketing',
                'detect' => 'Agency\\Modules\\MarketingData\\CustomerMarketingHistoryWordPressPlugin',
                'links' => [['label' => __('Customer history', 'agency-agents'), 'page' => 'agency-marketing'], ['label' => __('Agents dashboard', 'agency-agents'), 'page' => 'agency-agents-dashboard']],
            ],
        ];
    }

    /** The filtered catalog, validated. Later entries with the same id replace earlier ones (so a filter can override). */
    public static function catalog(): array
    {
        return self::normalizeCatalog((array) apply_filters('agency_agents_plugin_catalog', self::defaultCatalog()));
    }

    /** @return array<string,array<string,mixed>> id => entry; invalid entries are dropped. */
    public static function normalizeCatalog(array $entries): array
    {
        $out = [];
        foreach ($entries as $entry) {
            if (!is_array($entry)) {
                continue;
            }
            $id = (string) ($entry['id'] ?? '');
            $page = (string) ($entry['page'] ?? '');
            $tier = (string) ($entry['tier'] ?? '');
            $name = trim((string) ($entry['name'] ?? ''));
            if (!self::isSlug($id, 40) || !self::isSlug($page, 64) || !in_array($tier, self::TIERS, true) || $name === '') {
                continue;
            }
            $links = [];
            foreach ((array) ($entry['links'] ?? []) as $link) {
                if (is_array($link) && trim((string) ($link['label'] ?? '')) !== '' && self::isSlug((string) ($link['page'] ?? ''), 64)) {
                    $args = [];
                    foreach ((array) ($link['args'] ?? []) as $key => $value) {
                        if (self::isSlug((string) $key, 32) && is_scalar($value) && self::isSlug((string) $value, 64)) {
                            $args[(string) $key] = (string) $value;
                        }
                    }
                    $links[] = ['label' => trim((string) $link['label']), 'page' => (string) $link['page'], 'args' => $args];
                }
            }
            $detect = $entry['detect'] ?? null;
            $status = $entry['status'] ?? null;
            $out[$id] = [
                'id' => $id,
                'tier' => $tier,
                'module' => self::isSlug((string) ($entry['module'] ?? ''), 64) ? (string) $entry['module'] : '',
                'category' => self::isSlug((string) ($entry['category'] ?? ''), 32) ? (string) $entry['category'] : 'other',
                'name' => $name,
                'description' => trim((string) ($entry['description'] ?? '')),
                'page' => $page,
                'links' => $links ?: [['label' => $name, 'page' => $page, 'args' => []]],
                'detect' => is_string($detect) || is_callable($detect) || is_bool($detect) ? $detect : null,
                'status' => is_callable($status) ? $status : null,
            ];
        }
        return $out;
    }

    /** A module is loaded when its marker class exists, its callable says so, or the composition manifest lists it. */
    public static function isDetected(array $entry, ?callable $moduleEnabled = null): bool
    {
        $detect = $entry['detect'] ?? null;
        if (is_bool($detect)) {
            return $detect;
        }
        if (is_string($detect) && $detect !== '' && class_exists($detect, false)) {
            return true;
        }
        if (!is_string($detect) && is_callable($detect)) {
            try {
                if ($detect()) {
                    return true;
                }
            } catch (\Throwable) {
                return false;
            }
        }
        if ($moduleEnabled !== null && ($entry['module'] ?? '') !== '') {
            return (bool) $moduleEnabled((string) $entry['module']);
        }
        return false;
    }

    /**
     * The site's agent tier: the composition's declared tier, else the tier of the loaded entries.
     * @param array<string,array<string,mixed>> $detected
     * @return array{tier:?string, mixed:bool}
     */
    public static function siteTier(array $detected, ?string $declared = null): array
    {
        $tiers = array_values(array_unique(array_filter(array_column($detected, 'tier'), static fn ($t) => $t !== 'shared')));
        $mixed = count($tiers) > 1;
        if (in_array($declared, ['one-time', 'premium'], true)) {
            return ['tier' => $declared, 'mixed' => $mixed];
        }
        return ['tier' => count($tiers) === 1 ? $tiers[0] : null, 'mixed' => $mixed];
    }

    /** Whether an entry may be listed on a site of this tier: shared always; otherwise only the matching tier. */
    public static function allowedForTier(array $entry, ?string $tier): bool
    {
        return $entry['tier'] === 'shared' || $tier === null || $entry['tier'] === $tier;
    }

    /**
     * Library rows: every catalog entry allowed for the tier, with `installed` (module loaded) and filters applied.
     * @param array<string,array<string,mixed>> $catalog
     * @param list<string> $installedIds
     * @return list<array<string,mixed>>
     */
    public static function libraryRows(array $catalog, array $installedIds, ?string $tier, string $search = '', string $category = ''): array
    {
        $search = strtolower(trim($search));
        $rows = [];
        foreach ($catalog as $entry) {
            if (!self::allowedForTier($entry, $tier)) {
                continue;
            }
            if ($category !== '' && $entry['category'] !== $category) {
                continue;
            }
            if ($search !== '' && !str_contains(strtolower($entry['name'] . ' ' . $entry['description'] . ' ' . $entry['category']), $search)) {
                continue;
            }
            $rows[] = $entry + ['installed' => in_array($entry['id'], $installedIds, true)];
        }
        return $rows;
    }

    // ---- Workspace registry (non-autoloaded option) ------------------------------------------------------------

    /** @return array<string,array{state:string, at:int, by:int}> */
    public static function readWorkspaces(): array
    {
        $stored = get_option(self::OPTION, []);
        $out = [];
        foreach (is_array($stored) ? $stored : [] as $id => $row) {
            if (is_string($id) && self::isSlug($id, 40) && is_array($row) && in_array($row['state'] ?? '', ['added', 'removed'], true)) {
                $out[$id] = ['state' => (string) $row['state'], 'at' => (int) ($row['at'] ?? 0), 'by' => (int) ($row['by'] ?? 0)];
            }
        }
        return $out;
    }

    private static function writeWorkspaces(array $workspaces): void
    {
        if (!add_option(self::OPTION, $workspaces, '', false)) {
            update_option(self::OPTION, $workspaces, false);
        }
    }

    /**
     * Pin a loaded plugin of this site's tier to the overview. Idempotent; never enables delivery.
     * @param list<string> $allowedIds ids the site may add (loaded and allowed for its tier)
     */
    public static function addWorkspace(string $id, array $allowedIds, int $userId = 0, ?int $now = null): bool
    {
        if (!in_array($id, $allowedIds, true)) {
            return false;
        }
        $workspaces = self::readWorkspaces();
        if (($workspaces[$id]['state'] ?? '') === 'added') {
            return true;
        }
        if (!isset($workspaces[$id]) && count($workspaces) >= self::MAX_WORKSPACES) {
            return false;
        }
        $workspaces[$id] = ['state' => 'added', 'at' => $now ?? time(), 'by' => $userId];
        self::writeWorkspaces($workspaces);
        return true;
    }

    /** Unpin a workspace. Module data and settings are kept; only the overview and navigation change. */
    public static function removeWorkspace(string $id, array $knownIds, int $userId = 0, ?int $now = null): bool
    {
        if (!in_array($id, $knownIds, true)) {
            return false;
        }
        $workspaces = self::readWorkspaces();
        $workspaces[$id] = ['state' => 'removed', 'at' => $now ?? time(), 'by' => $userId];
        self::writeWorkspaces($workspaces);
        return true;
    }

    /**
     * Overview rows for loaded entries: added when pinned, or when the module already holds saved settings and the
     * owner has not removed it. `active` is null when the module exposes no local status.
     * @param array<string,array<string,mixed>> $loaded
     * @return list<array{id:string, added:bool, active:?bool}>
     */
    public static function summaries(array $loaded, array $workspaces): array
    {
        $rows = [];
        foreach ($loaded as $id => $entry) {
            $status = ['present' => false, 'active' => null];
            if (is_callable($entry['status'] ?? null)) {
                try {
                    $status = array_replace($status, (array) ($entry['status'])());
                } catch (\Throwable) {
                    // A broken status reader must not break the hub; the plugin shows as "status in plugin".
                }
            }
            $state = $workspaces[$id]['state'] ?? '';
            $rows[] = [
                'id' => (string) $id,
                'added' => $state === 'added' || ($state !== 'removed' && !empty($status['present'])),
                'active' => $status['active'] === null ? null : (bool) $status['active'],
            ];
        }
        return $rows;
    }

    // ---- Screens and navigation (pure helpers unit-tested) -----------------------------------------------------

    /** @return list<string> every page slug that is an agency screen. */
    public static function agencyPageSlugs(array $catalog): array
    {
        $slugs = array_merge(self::OWN_PAGES, array_keys(self::LEGACY_PARENTS));
        foreach ($catalog as $entry) {
            $slugs[] = $entry['page'];
            foreach ($entry['links'] as $link) {
                $slugs[] = $link['page'];
            }
        }
        return array_values(array_unique($slugs));
    }

    /** True for admin hook suffixes of agency screens, e.g. toplevel_page_agency-agents or agency-agents_page_agency-whatsapp. */
    public static function isAgencyScreen(string $hookSuffix, array $slugs): bool
    {
        if (!preg_match('/(?:^toplevel_page_|_page_)([a-z0-9_-]+)$/D', $hookSuffix, $match)) {
            return false;
        }
        return in_array($match[1], $slugs, true);
    }

    /**
     * Where an old URL now lives, or null. Only tools.php URLs change address: the Pinterest pages already used
     * admin.php?page=… under WooCommerce and keep the same URL under Agency Agents.
     * @param array<string,mixed> $query the request's query arguments
     */
    public static function legacyRedirectTarget(string $pagenow, array $query, array $movedSlugs): ?string
    {
        $page = is_string($query['page'] ?? null) ? $query['page'] : '';
        if ($pagenow !== 'tools.php' || ($page === '') || (self::LEGACY_PARENTS[$page] ?? '') !== 'tools.php' || !in_array($page, $movedSlugs, true)) {
            return null;
        }
        $args = [];
        foreach ($query as $key => $value) {
            if (is_string($key) && is_scalar($value)) {
                $args[$key] = (string) $value;
            }
        }
        return 'admin.php?' . http_build_query($args, '', '&', PHP_QUERY_RFC3986);
    }

    private static function isSlug(string $value, int $max): bool
    {
        return $value !== '' && strlen($value) <= $max && (bool) preg_match('/^[a-z0-9][a-z0-9_-]*$/D', $value);
    }

    // ---- WordPress glue ------------------------------------------------------------------------------------------

    /** @return array{catalog:array, loaded:array, tier:?string, mixed:bool, allowed:array} */
    private static function siteState(): array
    {
        $catalog = self::catalog();
        $moduleEnabled = function_exists('agency_module_enabled') ? 'agency_module_enabled' : null;
        $detected = array_filter($catalog, static fn (array $entry): bool => self::isDetected($entry, $moduleEnabled));
        $declared = function_exists('agency_manifest') ? (agency_manifest()['tier'] ?? null) : null;
        $tier = self::siteTier($detected, is_string($declared) ? $declared : null);
        $loaded = array_filter($detected, static fn (array $entry): bool => self::allowedForTier($entry, $tier['tier']));
        return ['catalog' => $catalog, 'loaded' => $loaded, 'tier' => $tier['tier'], 'mixed' => $tier['mixed'], 'allowed' => array_keys($loaded)];
    }

    /** Loaded plugins of this site's tier: id => [name, page]. Used by the dashboard preview seed. */
    public static function availablePlugins(): array
    {
        return array_map(static fn (array $entry): array => ['name' => $entry['name'], 'page' => $entry['page']], self::siteState()['loaded']);
    }

    /** Old tools.php?page= URLs: send GET requests to the page's new admin.php address, keeping every argument. */
    public static function redirectLegacyScreen(): void
    {
        global $pagenow, $submenu;
        if (($pagenow ?? '') !== 'tools.php' || !isset($_GET['page']) || strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'GET') {
            return;
        }
        $moved = array_column((array) ($submenu[self::PARENT] ?? []), 2);
        $target = self::legacyRedirectTarget('tools.php', wp_unslash($_GET), $moved);
        if ($target !== null) {
            wp_safe_redirect(admin_url($target));
            exit;
        }
    }

    public static function enqueueStyles(string $hookSuffix): void
    {
        if (!self::isAgencyScreen($hookSuffix, self::agencyPageSlugs(self::catalog()))) {
            return;
        }
        $path = dirname(__DIR__) . '/assets/agency-admin.css';
        wp_enqueue_style(self::STYLE_HANDLE, plugins_url('../assets/agency-admin.css', __FILE__), [], is_file($path) ? (string) filemtime($path) : AgencyAgentsPlatform::VERSION);
    }

    private static function currentPage(): string
    {
        return isset($_GET['page']) ? sanitize_key(wp_unslash((string) $_GET['page'])) : '';
    }

    private static function pageUrl(string $page, array $args = []): string
    {
        return add_query_arg(array_merge(['page' => $page], $args), admin_url('admin.php'));
    }

    /** One navigation strip on every agency screen: overview, plugins, pinned workspaces and the shared agent pages. */
    public static function renderSharedNavigation(): void
    {
        $page = self::currentPage();
        if ($page === '' || !current_user_can(self::CAPABILITY)) {
            return;
        }
        $state = self::siteState();
        if (!in_array($page, self::agencyPageSlugs($state['catalog']), true)) {
            return;
        }
        $items = [[self::OVERVIEW, __('Overview', 'agency-agents')], [self::LIBRARY, __('Plugins', 'agency-agents')]];
        foreach (self::summaries($state['loaded'], self::readWorkspaces()) as $row) {
            if ($row['added']) {
                $items[] = [$state['loaded'][$row['id']]['page'], $state['loaded'][$row['id']]['name']];
            }
        }
        $items[] = ['agency-agents-dashboard', __('Agents dashboard', 'agency-agents')];
        $items[] = [self::PARENT, __('Setup', 'agency-agents')];
        $items[] = ['agency-agents-packages', __('Packages', 'agency-agents')];
        echo '<nav class="agency-hub-nav" aria-label="' . esc_attr__('Agency Agents', 'agency-agents') . '"><ul>';
        $seen = [];
        foreach ($items as [$slug, $label]) {
            if (isset($seen[$slug])) {
                continue;
            }
            $seen[$slug] = true;
            $current = $slug === $page ? ' aria-current="page" class="is-current"' : '';
            echo '<li><a href="' . esc_url(self::pageUrl($slug)) . '"' . $current . '>' . esc_html($label) . '</a></li>';
        }
        echo '</ul></nav>';
    }

    private static function requireOwner(): void
    {
        if (!current_user_can(self::CAPABILITY)) {
            wp_die(esc_html__('You cannot manage agency plugins.', 'agency-agents'), '', ['response' => 403]);
        }
    }

    private static function finish(string $notice): void
    {
        $return = isset($_POST['return']) && sanitize_key(wp_unslash((string) $_POST['return'])) === self::OVERVIEW ? self::OVERVIEW : self::LIBRARY;
        wp_safe_redirect(self::pageUrl($return, ['agency_plugin_notice' => $notice]));
        exit;
    }

    public static function handleAdd(): void
    {
        self::requireOwner();
        check_admin_referer(self::ADD_ACTION);
        $id = isset($_POST['plugin_id']) ? sanitize_key(wp_unslash((string) $_POST['plugin_id'])) : '';
        self::finish(self::addWorkspace($id, self::siteState()['allowed'], get_current_user_id()) ? 'added' : 'invalid');
    }

    public static function handleRemove(): void
    {
        self::requireOwner();
        check_admin_referer(self::REMOVE_ACTION);
        $id = isset($_POST['plugin_id']) ? sanitize_key(wp_unslash((string) $_POST['plugin_id'])) : '';
        self::finish(self::removeWorkspace($id, array_keys(self::siteState()['catalog']), get_current_user_id()) ? 'removed' : 'invalid');
    }

    private static function actionForm(string $action, string $id, string $label, string $return, string $class = 'button'): string
    {
        return '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '" class="agency-hub-inline">'
            . wp_nonce_field($action, '_wpnonce', true, false)
            . '<input type="hidden" name="action" value="' . esc_attr($action) . '">'
            . '<input type="hidden" name="plugin_id" value="' . esc_attr($id) . '">'
            . '<input type="hidden" name="return" value="' . esc_attr($return) . '">'
            . '<button type="submit" class="' . esc_attr($class) . '">' . esc_html($label) . '</button></form>';
    }

    private static function notices(array $state): void
    {
        $notice = isset($_GET['agency_plugin_notice']) ? sanitize_key(wp_unslash((string) $_GET['agency_plugin_notice'])) : '';
        $messages = [
            'added' => ['success', __('Workspace added. Open it to finish setup; nothing is sent until you publish or enable it there.', 'agency-agents')],
            'removed' => ['success', __('Workspace removed from the overview. Its settings and data are kept.', 'agency-agents')],
            'invalid' => ['error', __('That plugin is not available on this site.', 'agency-agents')],
        ];
        if (isset($messages[$notice])) {
            echo '<div class="notice notice-' . esc_attr($messages[$notice][0]) . ' is-dismissible"><p>' . esc_html($messages[$notice][1]) . '</p></div>';
        }
        if ($state['mixed']) {
            echo '<div class="notice notice-warning"><p>' . esc_html__('This site loads both one-time and premium agent modules. A client gets exactly one tier; the agency CLI refuses this composition. Only the declared or detected tier is listed. Ask your agency to fix the composition.', 'agency-agents') . '</p></div>';
        }
    }

    private static function card(array $entry, array $summary, string $return): string
    {
        $active = $summary['active'];
        $pill = $active === null ? __('Status in plugin', 'agency-agents') : ($active ? __('Active', 'agency-agents') : __('Not active', 'agency-agents'));
        $html = '<article class="agency-hub-card"><div class="agency-hub-card-top"><span class="agency-hub-tier">' . esc_html(self::tierLabel($entry['tier'])) . '</span>'
            . '<span class="agency-hub-pill' . ($active ? ' is-active' : '') . '">' . esc_html($pill) . '</span></div>'
            . '<h3><a href="' . esc_url(self::pageUrl($entry['page'])) . '">' . esc_html($entry['name']) . '</a></h3>'
            . '<p>' . esc_html($entry['description']) . '</p><ul class="agency-hub-links">';
        foreach ($entry['links'] as $link) {
            $html .= '<li><a href="' . esc_url(self::pageUrl($link['page'], $link['args'])) . '">' . esc_html($link['label']) . '</a></li>';
        }
        return $html . '</ul>' . self::actionForm(self::REMOVE_ACTION, $entry['id'], __('Remove from overview', 'agency-agents'), $return, 'button-link agency-hub-remove') . '</article>';
    }

    private static function tierLabel(string $tier): string
    {
        return ['one-time' => __('One-time', 'agency-agents'), 'premium' => __('Premium', 'agency-agents'), 'shared' => __('Included', 'agency-agents')][$tier] ?? $tier;
    }

    public static function renderOverview(): void
    {
        self::requireOwner();
        $state = self::siteState();
        $summaries = self::summaries($state['loaded'], self::readWorkspaces());
        $added = array_values(array_filter($summaries, static fn (array $row): bool => $row['added']));
        $active = count(array_filter($added, static fn (array $row): bool => $row['active'] === true));
        echo '<div class="wrap agency-hub"><h1>' . esc_html__('Workspace overview', 'agency-agents') . '</h1>';
        self::notices($state);
        echo '<p class="agency-hub-lede">' . esc_html__('Your agency tools in one place. Pick up where you left off, or add the tools your store needs next.', 'agency-agents') . '</p>';
        echo '<section class="agency-hub-welcome"><div><h2>' . esc_html__('Set up your agents', 'agency-agents') . '</h2><p>'
            . esc_html__('Connect email sending, WhatsApp, Pinterest and the scheduler in one checklist, then follow every agent\'s results on the Agents dashboard.', 'agency-agents')
            . '</p></div><p><a class="button button-primary" href="' . esc_url(self::pageUrl(self::PARENT)) . '">' . esc_html__('Set up your agents', 'agency-agents') . '</a> '
            . '<a class="button" href="' . esc_url(self::pageUrl('agency-agents-dashboard')) . '">' . esc_html__('View agents', 'agency-agents') . '</a> '
            . '<a class="button" href="' . esc_url(self::pageUrl(self::LIBRARY)) . '">' . esc_html__('Explore plugins', 'agency-agents') . '</a></p></section>';
        $stats = [
            [__('Your plugins', 'agency-agents'), count($added), __('Added to this workspace', 'agency-agents')],
            [__('Active', 'agency-agents'), $active, __('Enabled in plugin settings', 'agency-agents')],
            [__('Not yet active', 'agency-agents'), count($added) - $active, __('Paused, awaiting setup or status in plugin', 'agency-agents')],
        ];
        echo '<div class="agency-hub-stats">';
        foreach ($stats as [$label, $value, $hint]) {
            echo '<div class="agency-hub-stat"><span>' . esc_html($label) . '</span><strong>' . esc_html(str_pad((string) $value, 2, '0', STR_PAD_LEFT)) . '</strong><small>' . esc_html($hint) . '</small></div>';
        }
        echo '</div><h2>' . esc_html__('Your plugins', 'agency-agents') . '</h2>';
        if ($added === []) {
            echo '<p>' . esc_html__('No workspaces yet.', 'agency-agents') . ' <a href="' . esc_url(self::pageUrl(self::LIBRARY)) . '">' . esc_html__('Add a plugin', 'agency-agents') . '</a></p>';
        } else {
            echo '<div class="agency-hub-grid">';
            foreach ($added as $row) {
                echo self::card($state['loaded'][$row['id']], $row, self::OVERVIEW);
            }
            echo '</div>';
        }
        echo '<p class="description">' . esc_html__('Counts come from saved plugin settings on this site, not from revenue or engagement.', 'agency-agents') . '</p></div>';
    }

    public static function renderLibrary(): void
    {
        self::requireOwner();
        $state = self::siteState();
        $search = isset($_GET['s']) ? sanitize_text_field(wp_unslash((string) $_GET['s'])) : '';
        $category = isset($_GET['category']) ? sanitize_key(wp_unslash((string) $_GET['category'])) : '';
        $rows = self::libraryRows($state['catalog'], $state['allowed'], $state['tier'], $search, $category);
        $summaries = [];
        foreach (self::summaries($state['loaded'], self::readWorkspaces()) as $row) {
            $summaries[$row['id']] = $row;
        }
        $categories = array_values(array_unique(array_column(self::libraryRows($state['catalog'], $state['allowed'], $state['tier']), 'category')));
        echo '<div class="wrap agency-hub"><h1>' . esc_html__('Plugin library', 'agency-agents') . '</h1>';
        self::notices($state);
        echo '<p class="agency-hub-lede">' . esc_html__('The agency plugins available to this site. Adding one pins it to your overview; it never turns on sending or a paid service.', 'agency-agents') . '</p>';
        echo '<form method="get" class="agency-hub-filter"><input type="hidden" name="page" value="' . esc_attr(self::LIBRARY) . '">'
            . '<label>' . esc_html__('Search', 'agency-agents') . ' <input type="search" name="s" value="' . esc_attr($search) . '"></label> '
            . '<label>' . esc_html__('Category', 'agency-agents') . ' <select name="category"><option value="">' . esc_html__('All', 'agency-agents') . '</option>';
        foreach ($categories as $value) {
            echo '<option value="' . esc_attr($value) . '"' . selected($category, $value, false) . '>' . esc_html(ucfirst($value)) . '</option>';
        }
        echo '</select></label> <button class="button" type="submit">' . esc_html__('Filter', 'agency-agents') . '</button></form>';
        if ($rows === []) {
            echo '<p>' . esc_html__('No plugins match.', 'agency-agents') . '</p></div>';
            return;
        }
        echo '<div class="agency-hub-grid">';
        foreach ($rows as $entry) {
            $summary = $summaries[$entry['id']] ?? ['added' => false, 'active' => null];
            echo '<article class="agency-hub-card"><div class="agency-hub-card-top"><span class="agency-hub-tier">' . esc_html(self::tierLabel($entry['tier'])) . '</span>';
            if (!$entry['installed']) {
                echo '<span class="agency-hub-pill">' . esc_html__('Not installed', 'agency-agents') . '</span></div><h3>' . esc_html($entry['name']) . '</h3><p>' . esc_html($entry['description']) . '</p>'
                    . '<p class="description">' . esc_html__('Not part of this site. Ask your agency to add it.', 'agency-agents') . '</p></article>';
                continue;
            }
            echo '<span class="agency-hub-pill' . ($summary['added'] ? ' is-active' : '') . '">' . esc_html($summary['added'] ? __('Added', 'agency-agents') : __('Available', 'agency-agents')) . '</span></div>'
                . '<h3>' . esc_html($entry['name']) . '</h3><p>' . esc_html($entry['description']) . '</p>';
            echo $summary['added']
                ? '<p><a class="button" href="' . esc_url(self::pageUrl($entry['page'])) . '">' . esc_html__('Open', 'agency-agents') . '</a></p>' . self::actionForm(self::REMOVE_ACTION, $entry['id'], __('Remove from overview', 'agency-agents'), self::LIBRARY, 'button-link agency-hub-remove')
                : self::actionForm(self::ADD_ACTION, $entry['id'], __('Add workspace', 'agency-agents'), self::LIBRARY, 'button button-primary');
            echo '</article>';
        }
        echo '</div></div>';
    }
}
