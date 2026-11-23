<?php
/**
 * Admin UX block.
 *
 * Cosmetic, capability-safe wp-admin customisations. Everything here is either
 * admin-only or explicitly opted in (the front-end admin bar). No forms are
 * registered, so there is no input to authorise.
 */

declare(strict_types=1);

namespace Agency\Modules\AdminUx;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private const COLOR_SCHEMES = [
        'fresh',
        'light',
        'modern',
        'blue',
        'coffee',
        'ectoplasm',
        'midnight',
        'ocean',
        'sunrise',
    ];

    private static ?self $instance = null;

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public function boot(): void
    {
        if (!(bool) agency_config('admin-ux', 'enabled', true)) {
            return;
        }

        add_filter('show_admin_bar', [$this, 'filterAdminBar']);
        add_action('wp_dashboard_setup', [$this, 'removeDashboardWidgets'], 99);
        add_action('login_enqueue_scripts', [$this, 'renderLoginStyles']);
        add_filter('login_message', [$this, 'filterLoginMessage']);
        add_filter('admin_footer_text', [$this, 'filterFooterText']);
        add_filter('custom_menu_order', [$this, 'enableCustomMenuOrder']);
        add_filter('menu_order', [$this, 'filterMenuOrder']);
        add_action('admin_head', [$this, 'maybeHideUpdateNags'], 99);
        add_action('admin_bar_menu', [$this, 'replaceHowdy'], 999);
        add_filter('get_user_option_admin_color', [$this, 'filterAdminColor']);
    }

    /**
     * @param mixed $show
     * @return mixed
     */
    public function filterAdminBar($show)
    {
        if (!(bool) agency_config('admin-ux', 'hide_admin_bar_frontend', false)) {
            return $show;
        }

        if (is_admin() || (defined('REST_REQUEST') && REST_REQUEST)) {
            return $show;
        }

        return false;
    }

    public function removeDashboardWidgets(): void
    {
        $requested = agency_config('admin-ux', 'dashboard_widgets', []);
        if (!is_array($requested) || $requested === []) {
            return;
        }

        $map = [
            'activity' => ['dashboard_activity'],
            'right_now' => ['dashboard_right_now'],
            'quick_press' => ['dashboard_quick_press'],
            'news' => ['dashboard_news'],
            'primary' => ['dashboard_primary'],
            'secondary' => ['dashboard_secondary'],
            'incoming_links' => ['dashboard_incoming_links'],
            'plugins' => ['dashboard_plugins'],
            'site_health' => ['dashboard_site_health'],
            'recent_comments' => ['dashboard_recent_comments'],
            'recent_drafts' => ['dashboard_recent_drafts'],
            'browser_nag' => ['dashboard_browser_nag'],
            'php_nag' => ['dashboard_php_nag'],
        ];

        foreach ($requested as $slug) {
            $slug = sanitize_key((string) $slug);
            if (!isset($map[$slug])) {
                continue;
            }

            foreach ($map[$slug] as $id) {
                remove_meta_box($id, 'dashboard', 'normal');
                remove_meta_box($id, 'dashboard', 'side');
            }
        }
    }

    public function renderLoginStyles(): void
    {
        $logo = esc_url_raw((string) agency_config('admin-ux', 'login_logo_url', ''));
        if ($logo === '') {
            return;
        }

        // A CSS url() cannot reliably carry HTML entities or quotes.
        $logo = str_replace(['"', "'", '\\', '<', '>', "\r", "\n"], '', $logo);

        $css = '#login h1 a{background-image:url("' . $logo . '");'
            . 'background-position:center center;background-repeat:no-repeat;'
            . 'background-size:contain;width:100%;height:84px;}';

        echo '<style id="agency-admin-ux-login">' . $css . '</style>';
    }

    /**
     * @param string $message
     */
    public function filterLoginMessage($message): string
    {
        $text = trim((string) agency_config('admin-ux', 'login_message', ''));
        if ($text === '') {
            return (string) $message;
        }

        return '<p class="message agency-login-message">' . wp_kses_post($text) . '</p>';
    }

    /**
     * @param string $text
     */
    public function filterFooterText($text): string
    {
        $configured = trim((string) agency_config('admin-ux', 'footer_text', ''));
        if ($configured === '') {
            return (string) $text;
        }

        return wp_kses_post($configured);
    }

    /**
     * @param mixed $enabled
     * @return mixed
     */
    public function enableCustomMenuOrder($enabled)
    {
        return $this->menuOrder() === [] ? $enabled : true;
    }

    /**
     * @param array<int, string> $menu
     * @return array<int, string>
     */
    public function filterMenuOrder(array $menu): array
    {
        $order = $this->menuOrder();

        return $order === [] ? $menu : $order;
    }

    /**
     * @return array<int, string>
     */
    private function menuOrder(): array
    {
        $raw = agency_config('admin-ux', 'custom_menu_order', []);
        if (!is_array($raw) || $raw === []) {
            return [];
        }

        $order = [];
        foreach ($raw as $slug) {
            $slug = trim(sanitize_text_field((string) $slug));
            if ($slug !== '') {
                $order[] = $slug;
            }
        }

        return array_values(array_unique($order));
    }

    public function maybeHideUpdateNags(): void
    {
        if (!(bool) agency_config('admin-ux', 'hide_update_nags', false)) {
            return;
        }

        if (current_user_can('manage_options')) {
            return;
        }

        remove_action('admin_notices', 'update_nag', 3);
        remove_action('network_admin_notices', 'update_nag', 3);
        remove_action('admin_notices', 'maintenance_nag', 10);
        remove_action('network_admin_notices', 'maintenance_nag', 10);
    }

    public function replaceHowdy(\WP_Admin_Bar $adminBar): void
    {
        if (!(bool) agency_config('admin-ux', 'remove_howdy', false)) {
            return;
        }

        $node = $adminBar->get_node('my-account');
        if (!is_object($node)) {
            return;
        }

        $user = wp_get_current_user();
        $name = trim((string) $user->display_name);
        if ($name === '') {
            $name = (string) $user->user_login;
        }

        $adminBar->add_node([
            'id' => 'my-account',
            'title' => sprintf(
                /* translators: %s: current user's display name. */
                esc_html__('Hi, %s', 'agency-admin-ux'),
                esc_html($name)
            ),
        ]);
    }

    /**
     * @param string $color
     */
    public function filterAdminColor($color): string
    {
        $configured = sanitize_key((string) agency_config('admin-ux', 'admin_color', 'fresh'));
        if ($configured === '' || !in_array($configured, self::COLOR_SCHEMES, true)) {
            return (string) $color;
        }

        return $configured;
    }
}

Plugin::instance()->boot();
