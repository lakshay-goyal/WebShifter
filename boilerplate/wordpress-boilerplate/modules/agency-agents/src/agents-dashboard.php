<?php

declare(strict_types=1);

namespace Agency\Agents;

require_once __DIR__ . '/agent-dashboard-metrics.php';

/**
 * Agency Agents → Dashboard: Overview, Email, WhatsApp, Pinterest, Customer timeline and Health panels.
 * Time series come from agent_metric_daily (site-timezone days); breakdowns from agent_event. Server-rendered,
 * accessible inline SVG (role="img", title/desc, per-point tooltips and a data table for every chart).
 */
final class AgentsDashboard
{
    public const SLUG = 'agency-agents-dashboard';
    public const CSV_ACTION = 'agency_agents_dashboard_csv';
    public const TABS = ['overview' => 'Overview', 'email' => 'Email', 'whatsapp' => 'WhatsApp', 'pinterest' => 'Pinterest', 'customer' => 'Customer timeline', 'health' => 'Health'];
    public const RANGES = [7, 30, 90];

    public static function register(): void
    {
        add_action('admin_menu', [self::class, 'registerMenu'], 20);
        add_action('admin_post_' . self::CSV_ACTION, [self::class, 'downloadCsv']);
    }

    private static function permissions(): ?string
    {
        return class_exists('Agency\\Modules\\MarketingData\\MarketingDashboardPermissions') ? '\\Agency\\Modules\\MarketingData\\MarketingDashboardPermissions' : null;
    }

    public static function capability(): string
    {
        $p = self::permissions();
        return $p ? $p::getMarketingDashboardMenuCapability() : 'manage_options';
    }

    public static function currentUserCanView(): bool
    {
        $p = self::permissions();
        return current_user_can('manage_options') || ($p && $p::currentUserCanAccessMarketingDashboard());
    }

    public static function registerMenu(): void
    {
        add_submenu_page('agency-agents', __('Agents dashboard', 'agency-agents'), __('Dashboard', 'agency-agents'), self::capability(), self::SLUG, [self::class, 'render']);
    }

    private static function days(): int
    {
        $days = isset($_GET['days']) ? absint($_GET['days']) : 30;
        return in_array($days, self::RANGES, true) ? $days : 30;
    }

    private static function tab(): string
    {
        $tab = isset($_GET['tab']) ? sanitize_key(wp_unslash((string) $_GET['tab'])) : 'overview';
        return isset(self::TABS[$tab]) ? $tab : 'overview';
    }

    private static function url(array $args): string
    {
        return add_query_arg(array_merge(['page' => self::SLUG], $args), admin_url('admin.php'));
    }

    private static function time(?string $iso): string
    {
        if (!$iso) {
            return '—';
        }
        $t = (int) strtotime($iso);
        return function_exists('wp_date') ? (string) wp_date('Y-m-d H:i', $t) : gmdate('Y-m-d H:i', $t);
    }

    private static function pct(?float $rate): string
    {
        return $rate === null ? '—' : number_format_i18n($rate * 100, 1) . '%';
    }

    private static function num(float|int $n): string
    {
        return number_format_i18n((float) $n, fmod((float) $n, 1.0) === 0.0 ? 0 : 2);
    }

    private static function money(float $n): string
    {
        $currency = function_exists('get_woocommerce_currency') ? (string) get_woocommerce_currency() : '';
        return trim(number_format_i18n($n, 2) . ' ' . $currency);
    }

    private static function duration(?float $seconds): string
    {
        if ($seconds === null) {
            return '—';
        }
        return $seconds < 90 ? self::num(round($seconds)) . ' s' : self::num(round($seconds / 60, 1)) . ' min';
    }

    // ---- Charts --------------------------------------------------------------------------------------------------

    /** Single-series line chart (the heading names the series, so no legend box). */
    public static function lineChart(string $title, array $days, array $values, string $unit = ''): string
    {
        $w = 640;
        $h = 180;
        $left = 44;
        $right = 12;
        $top = 12;
        $bottom = 28;
        $max = max(1.0, (float) max($values ?: [0]));
        $magnitude = 10 ** floor(log10($max));
        $niceMax = ceil($max / $magnitude) * $magnitude;
        $n = count($values);
        $x = static fn (int $i) => $left + ($n > 1 ? $i * ($w - $left - $right) / ($n - 1) : ($w - $left - $right) / 2);
        $y = static fn (float $v) => $top + ($h - $top - $bottom) * (1 - $v / $niceMax);
        $id = 'agv-' . substr(md5($title . implode(',', $values)), 0, 8);
        $total = array_sum($values);
        $svg = '<svg class="agency-viz-chart" viewBox="0 0 ' . $w . ' ' . $h . '" width="100%" role="img" aria-labelledby="' . $id . '-t ' . $id . '-d" preserveAspectRatio="xMidYMid meet">';
        $svg .= '<title id="' . $id . '-t">' . esc_html($title) . '</title><desc id="' . $id . '-d">' . esc_html(sprintf('%s per day from %s to %s. Total %s, highest day %s.', $title, $days[0] ?? '', end($days) ?: '', self::num($total), self::num($max))) . '</desc>';
        for ($g = 0; $g <= 2; $g++) {
            $v = $niceMax * $g / 2;
            $gy = $y($v);
            $svg .= '<line x1="' . $left . '" x2="' . ($w - $right) . '" y1="' . $gy . '" y2="' . $gy . '" class="agency-viz-grid"/>';
            $svg .= '<text x="' . ($left - 6) . '" y="' . ($gy + 4) . '" text-anchor="end" class="agency-viz-axis">' . esc_html(self::num($v)) . '</text>';
        }
        foreach (array_unique([0, intdiv(max(0, $n - 1), 2), max(0, $n - 1)]) as $i) {
            if (isset($days[$i])) {
                $svg .= '<text x="' . $x($i) . '" y="' . ($h - 8) . '" text-anchor="middle" class="agency-viz-axis">' . esc_html(substr($days[$i], 5)) . '</text>';
            }
        }
        $points = [];
        foreach ($values as $i => $v) {
            $points[] = round($x($i), 1) . ',' . round($y((float) $v), 1);
        }
        if ($points) {
            $svg .= '<polyline fill="none" class="agency-viz-line" points="' . implode(' ', $points) . '"/>';
        }
        foreach ($values as $i => $v) {
            $label = ($days[$i] ?? '') . ': ' . self::num((float) $v) . ($unit !== '' ? ' ' . $unit : '');
            $svg .= '<g class="agency-viz-point" tabindex="0" aria-label="' . esc_attr($label) . '"><title>' . esc_html($label) . '</title>'
                . '<circle cx="' . round($x($i), 1) . '" cy="' . round($y((float) $v), 1) . '" r="10" class="agency-viz-hit"/>'
                . '<circle cx="' . round($x($i), 1) . '" cy="' . round($y((float) $v), 1) . '" r="4" class="agency-viz-dot"/></g>';
        }
        $svg .= '</svg>';
        $rows = '';
        foreach ($values as $i => $v) {
            $rows .= '<tr><th scope="row">' . esc_html($days[$i] ?? '') . '</th><td>' . esc_html(self::num((float) $v)) . '</td></tr>';
        }
        return '<figure class="agency-viz"><figcaption><strong>' . esc_html($title) . '</strong> <span class="agency-viz-total">' . esc_html(sprintf(__('Total %s', 'agency-agents'), self::num($total))) . '</span></figcaption>' . $svg
            . '<details><summary>' . esc_html__('Show data table', 'agency-agents') . '</summary><table class="widefat striped"><thead><tr><th scope="col">' . esc_html__('Day', 'agency-agents') . '</th><th scope="col">' . esc_html($title) . '</th></tr></thead><tbody>' . $rows . '</tbody></table></details></figure>';
    }

    private static function styles(): string
    {
        return '<style>
.agency-viz-root{--surface-1:#fcfcfb;--text-primary:#0b0b0b;--text-secondary:#52514e;--grid:#e4e3df;--series-1:#2a78d6}
@media (prefers-color-scheme:dark){.agency-viz-root.agency-viz-auto{--surface-1:#1a1a19;--text-primary:#f0efec;--text-secondary:#c3c2b7;--grid:#3a3936;--series-1:#3987e5}}
.agency-viz-grid-wrap{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;margin:16px 0}
.agency-viz{margin:0;padding:12px;background:var(--surface-1);border:1px solid var(--grid);border-radius:4px;color:var(--text-primary)}
.agency-viz figcaption{margin-bottom:6px}.agency-viz-total{color:var(--text-secondary)}
.agency-viz-grid{stroke:var(--grid);stroke-width:1}.agency-viz-axis{fill:var(--text-secondary);font-size:11px}
.agency-viz-line{stroke:var(--series-1);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.agency-viz-dot{fill:var(--series-1);stroke:var(--surface-1);stroke-width:2}.agency-viz-hit{fill:transparent}
.agency-viz-point:focus .agency-viz-dot,.agency-viz-point:hover .agency-viz-dot{r:6}
.agency-kpis{display:flex;flex-wrap:wrap;gap:12px;margin:12px 0}.agency-kpi{background:#fff;border:1px solid #dcdcde;border-radius:4px;padding:10px 14px;min-width:140px}
.agency-kpi b{display:block;font-size:20px;line-height:1.4}.agency-status{font-weight:600}
</style>';
    }

    private static function kpis(array $items): string
    {
        $html = '<div class="agency-kpis">';
        foreach ($items as $label => $value) {
            $html .= '<div class="agency-kpi"><b>' . esc_html((string) $value) . '</b>' . esc_html($label) . '</div>';
        }
        return $html . '</div>';
    }

    /** @param list<string> $head @param list<list<string>> $rows already-escaped HTML cells */
    private static function table(array $head, array $rows, string $empty): string
    {
        if (!$rows) {
            return '<p>' . esc_html($empty) . '</p>';
        }
        $html = '<div style="overflow-x:auto"><table class="widefat striped"><thead><tr>';
        foreach ($head as $h) {
            $html .= '<th scope="col">' . esc_html($h) . '</th>';
        }
        $html .= '</tr></thead><tbody>';
        foreach ($rows as $row) {
            $html .= '<tr><td>' . implode('</td><td>', $row) . '</td></tr>';
        }
        return $html . '</tbody></table></div>';
    }

    private static function charts(array $series, array $wanted): string
    {
        $html = '<div class="agency-viz-grid-wrap">';
        foreach ($wanted as [$agent, $metric, $title]) {
            $html .= self::lineChart($title, $series['days'], $series['series'][$agent][$metric] ?? []);
        }
        return $html . '</div>';
    }

    // ---- Page ----------------------------------------------------------------------------------------------------

    public static function render(): void
    {
        if (!self::currentUserCanView()) {
            wp_die(esc_html__('You cannot view the agents dashboard.', 'agency-agents'), '', ['response' => 403]);
        }
        $tab = self::tab();
        $days = self::days();
        try {
            AgentMetricRollup::forSite()->rollUp(2);
        } catch (\Throwable) {
            // The Health tab shows storage problems; the page still renders stored data.
        }
        $metrics = AgentDashboardMetrics::forSite();
        [$from, $to] = $metrics->rangeBounds($days);
        $series = ['days' => [], 'series' => []];
        try {
            $series = AgentMetricRollup::forSite()->series($days);
        } catch (\Throwable) {
        }
        $tz = function_exists('wp_timezone_string') ? wp_timezone_string() : 'UTC';
        echo '<div class="wrap agency-viz-root"><h1>' . esc_html__('Agents dashboard', 'agency-agents') . '</h1>' . self::styles();
        echo '<nav class="nav-tab-wrapper" aria-label="' . esc_attr__('Dashboard panels', 'agency-agents') . '">';
        foreach (self::TABS as $key => $label) {
            echo '<a class="nav-tab' . ($key === $tab ? ' nav-tab-active" aria-current="page' : '') . '" href="' . esc_url(self::url(['tab' => $key, 'days' => $days])) . '">' . esc_html__($label, 'agency-agents') . '</a>';
        }
        echo '</nav>';
        echo '<form method="get" style="margin:12px 0"><input type="hidden" name="page" value="' . esc_attr(self::SLUG) . '"><input type="hidden" name="tab" value="' . esc_attr($tab) . '">';
        if ($tab === 'customer') {
            echo '<input type="hidden" name="q" value="' . esc_attr(self::query()) . '">';
        }
        echo '<label>' . esc_html__('Range', 'agency-agents') . ' <select name="days">';
        foreach (self::RANGES as $r) {
            echo '<option value="' . esc_attr((string) $r) . '"' . selected($days, $r, false) . '>' . esc_html(sprintf(__('Last %d days', 'agency-agents'), $r)) . '</option>';
        }
        echo '</select></label> <button class="button">' . esc_html__('Apply', 'agency-agents') . '</button> ';
        $csv = wp_nonce_url(add_query_arg(['action' => self::CSV_ACTION, 'tab' => $tab, 'days' => $days, 'q' => $tab === 'customer' ? self::query() : null], admin_url('admin-post.php')), self::CSV_ACTION);
        echo '<a class="button" href="' . esc_url($csv) . '">' . esc_html__('Download CSV', 'agency-agents') . '</a> ';
        echo '<span class="description">' . esc_html(sprintf(__('Days and times use the site timezone (%s).', 'agency-agents'), $tz)) . '</span></form>';
        try {
            match ($tab) {
                'email' => self::renderEmail($metrics, $series, $from, $to),
                'whatsapp' => self::renderWhatsApp($metrics, $series, $from, $to),
                'pinterest' => self::renderPinterest($metrics, $series, $from, $to),
                'customer' => self::renderCustomer($metrics),
                'health' => self::renderHealth($metrics),
                default => self::renderOverview($metrics, $series),
            };
        } catch (\Throwable $error) {
            echo '<div class="notice notice-error"><p>' . esc_html__('Agent telemetry is unavailable. Open the Health tab or re-run Setup to install the tables.', 'agency-agents') . '</p></div>';
        }
        echo '</div>';
    }

    private static function query(): string
    {
        return isset($_GET['q']) ? substr(sanitize_text_field(wp_unslash((string) $_GET['q'])), 0, 200) : '';
    }

    /** Published revisions from the channel modules, used when no package event is recorded yet. */
    private static function packageRevisions(): array
    {
        $out = [];
        $email = get_option('agency_email_editor_v1', null);
        if (is_array($email) && !empty($email['published']['id'])) {
            $out['email'] = (string) $email['published']['id'];
        }
        try {
            if (class_exists('Agency\\Modules\\WhatsAppEngine\\WhatsAppConversationRecordRepository')) {
                $published = (new \Agency\Modules\WhatsAppEngine\WhatsAppConversationRecordRepository())->findRecordById('published');
                if (!empty($published['id'])) {
                    $out['whatsapp'] = (string) $published['id'];
                }
            }
        } catch (\Throwable) {
        }
        return $out;
    }

    private static function statusLabel(string $status): string
    {
        return [
            'running' => __('Running', 'agency-agents'), 'attention' => __('Running, needs attention', 'agency-agents'), 'stale' => __('Worker stopped', 'agency-agents'),
            'no_heartbeat' => __('No heartbeat', 'agency-agents'), 'not_started' => __('Not set up', 'agency-agents'),
        ][$status] ?? $status;
    }

    private static function renderOverview(AgentDashboardMetrics $metrics, array $series): void
    {
        $rows = [];
        $icons = ['running' => '●', 'attention' => '▲', 'stale' => '■', 'no_heartbeat' => '○', 'not_started' => '○'];
        foreach ($metrics->overview(null, self::packageRevisions()) as $o) {
            $rows[] = [
                '<strong>' . esc_html(self::TABS[$o['agent']] ?? $o['agent']) . '</strong>',
                '<span class="agency-status" aria-hidden="true">' . esc_html($icons[$o['status']] ?? '') . '</span> ' . esc_html(self::statusLabel($o['status'])),
                esc_html(self::time($o['last_run'])),
                '<code>' . esc_html($o['package_rev'] ? substr((string) $o['package_rev'], 0, 19) : '—') . '</code>',
                esc_html(self::num($o['interactions_7'])), esc_html(self::num($o['interactions_30'])),
                esc_html(self::money($o['revenue_30'])) . ' (' . esc_html(sprintf(_n('%d order', '%d orders', $o['orders_30'], 'agency-agents'), $o['orders_30'])) . ')',
                esc_html((string) $o['open_errors']),
            ];
        }
        echo '<h2>' . esc_html__('Overview', 'agency-agents') . '</h2>';
        echo self::table([__('Agent', 'agency-agents'), __('Status', 'agency-agents'), __('Last run', 'agency-agents'), __('Package revision', 'agency-agents'), __('Interactions (7 days)', 'agency-agents'), __('Interactions (30 days)', 'agency-agents'), __('Attributed revenue (30 days)', 'agency-agents'), __('Errors and held (7 days)', 'agency-agents')], $rows, '');
        echo '<p class="description">' . esc_html__('Interactions: emails sent, opened and clicked; WhatsApp messages in and out; Pinterest impressions, saves and clicks. Revenue is last-touch within 7 days.', 'agency-agents') . '</p>';
        echo self::charts($series, [['email', 'sent', __('Emails sent', 'agency-agents')], ['whatsapp', 'conversations', __('WhatsApp conversations', 'agency-agents')], ['pinterest', 'impressions', __('Pinterest impressions', 'agency-agents')], ['email', 'revenue', __('Email attributed revenue', 'agency-agents')]]);
    }

    private static function renderEmail(AgentDashboardMetrics $metrics, array $series, string $from, string $to): void
    {
        $funnel = $metrics->emailFunnel($from, $to);
        $queue = null;
        if (function_exists('as_get_scheduled_actions')) {
            $queue = count((array) as_get_scheduled_actions(['group' => 'agency-email-automation', 'status' => 'pending', 'per_page' => 1000], 'ids'));
        }
        $held = array_sum(array_column($funnel['workflows'], 'held'));
        $expired = [];
        try {
            if (class_exists('Agency\\Modules\\EmailAutomation\\EmailSequenceJobQueue') && class_exists('Agency\\Modules\\MarketingData\\EmailMessageHistoryLedger')) {
                $expired = (new \Agency\Modules\EmailAutomation\EmailSequenceJobQueue((new \Agency\Modules\MarketingData\EmailMessageHistoryLedger())->store))->listExpiredJobs();
            }
        } catch (\Throwable) {
        }
        echo '<h2>' . esc_html__('Email', 'agency-agents') . '</h2>';
        echo self::kpis([__('Queued steps', 'agency-agents') => $queue === null ? '—' : self::num($queue), __('Held in range', 'agency-agents') => self::num($held), __('Expired jobs waiting', 'agency-agents') => self::num(count($expired))]);
        echo self::charts($series, [['email', 'sent', __('Sent', 'agency-agents')], ['email', 'opened_unique', __('Opened (unique)', 'agency-agents')], ['email', 'clicked_unique', __('Clicked (unique)', 'agency-agents')], ['email', 'unsubscribed', __('Unsubscribed', 'agency-agents')]]);
        $row = static fn (array $b, bool $step) => array_merge(
            [esc_html($b['workflow_id'])],
            $step ? [esc_html($b['step_id'])] : [],
            [esc_html(self::num($b['sent'])), esc_html(self::pct($b['delivered_rate'])), esc_html(self::pct($b['opened_rate'])), esc_html(self::pct($b['clicked_rate'])), esc_html(self::pct($b['unsubscribed_rate'])), esc_html(self::pct($b['bounced_rate'])), esc_html(self::num($b['held'])), esc_html(self::num($b['expired'])), esc_html(self::money($b['revenue']))]
        );
        $head = [__('Sent', 'agency-agents'), __('Delivered', 'agency-agents'), __('Opened', 'agency-agents'), __('Clicked', 'agency-agents'), __('Unsubscribed', 'agency-agents'), __('Bounced', 'agency-agents'), __('Held', 'agency-agents'), __('Expired', 'agency-agents'), __('Revenue', 'agency-agents')];
        echo '<h3>' . esc_html__('Per workflow', 'agency-agents') . '</h3>' . self::table(array_merge([__('Workflow', 'agency-agents')], $head), array_map(static fn ($b) => $row($b, false), $funnel['workflows']), __('No email activity in this range.', 'agency-agents'));
        echo '<h3>' . esc_html__('Per step', 'agency-agents') . '</h3>' . self::table(array_merge([__('Workflow', 'agency-agents'), __('Step', 'agency-agents')], $head), array_map(static fn ($b) => $row($b, true), $funnel['steps']), __('No email activity in this range.', 'agency-agents'));
        echo '<p class="description">' . esc_html__('Rates are relative to emails sent. Opens and clicks count each message once and depend on provider tracking.', 'agency-agents') . '</p>';
        if ($expired) {
            $rows = array_map(static fn ($j) => [esc_html((string) ($j['workflowId'] ?? '')), esc_html((string) ($j['stepId'] ?? '')), esc_html(function_exists('wp_date') ? (string) wp_date('Y-m-d H:i', (int) ($j['dueAt'] ?? 0)) : '')], $expired);
            echo '<h3>' . esc_html__('Expired jobs', 'agency-agents') . '</h3>' . self::table([__('Workflow', 'agency-agents'), __('Step', 'agency-agents'), __('Was due', 'agency-agents')], $rows, '');
            echo '<p><a href="' . esc_url(admin_url('admin.php?page=agency-email-marketing')) . '">' . esc_html__('Re-queue them in the email editor', 'agency-agents') . '</a></p>';
        }
    }

    private static function renderWhatsApp(AgentDashboardMetrics $metrics, array $series, string $from, string $to): void
    {
        $s = $metrics->whatsappSummary($from, $to);
        $c = $s['counts'];
        echo '<h2>' . esc_html__('WhatsApp', 'agency-agents') . '</h2>';
        echo self::kpis([
            __('Conversations', 'agency-agents') => self::num($c['conversation_started']), __('Messages in', 'agency-agents') => self::num($c['message_in']), __('Messages out', 'agency-agents') => self::num($c['message_out']),
            __('Containment', 'agency-agents') => self::pct($s['containment_rate']), __('Hand-off rate', 'agency-agents') => self::pct($s['handoff_rate']),
            __('First response (median)', 'agency-agents') => self::duration($s['first_response_median_seconds']), __('Opt-outs', 'agency-agents') => self::num($c['opt_out']), __('24-hour window expiries', 'agency-agents') => self::num($c['window_expired']),
        ]);
        echo self::charts($series, [['whatsapp', 'conversations', __('Conversations', 'agency-agents')], ['whatsapp', 'messages_in', __('Messages in', 'agency-agents')], ['whatsapp', 'messages_out', __('Messages out', 'agency-agents')], ['whatsapp', 'handoffs', __('Hand-offs', 'agency-agents')]]);
        $rows = [];
        foreach ($s['dropoff'] as $node => $n) {
            $rows[] = [esc_html((string) $node), esc_html(self::num($n))];
        }
        echo '<h3>' . esc_html__('Where conversations stop', 'agency-agents') . '</h3>' . self::table([__('Last step reached', 'agency-agents'), __('Conversations', 'agency-agents')], $rows, __('No unresolved conversations in this range.', 'agency-agents'));
        echo '<p class="description">' . esc_html__('Containment: conversations the chatbot resolved without a person. Drop-off: conversations that neither resolved nor reached a person, by the last step they entered.', 'agency-agents') . '</p>';
    }

    private static function renderPinterest(AgentDashboardMetrics $metrics, array $series, string $from, string $to): void
    {
        $p = $metrics->pinterestSummary($from, $to);
        echo '<h2>' . esc_html__('Pinterest', 'agency-agents') . '</h2>';
        echo self::kpis([
            __('Pins published', 'agency-agents') => self::num($p['pins_published']), __('Impressions', 'agency-agents') => self::num($p['impressions']), __('Saves', 'agency-agents') => self::num($p['saves']),
            __('Outbound clicks', 'agency-agents') => self::num($p['outbound_clicks']), __('Attributed orders', 'agency-agents') => self::num($p['attributed_orders']) . ' · ' . self::money($p['revenue']), __('Rate-limit hits', 'agency-agents') => self::num($p['rate_limit_hits']),
        ]);
        echo self::charts($series, [['pinterest', 'pins_published', __('Pins published', 'agency-agents')], ['pinterest', 'impressions', __('Impressions', 'agency-agents')], ['pinterest', 'saves', __('Saves', 'agency-agents')], ['pinterest', 'outbound_clicks', __('Outbound clicks', 'agency-agents')]]);
        $health = null;
        $error = '';
        try {
            if (class_exists('Agency\\Modules\\PinterestEngine\\PinterestConnectionResolver')) {
                $health = (new \Agency\Modules\PinterestEngine\PinterestAgentApiClient((new \Agency\Modules\PinterestEngine\PinterestConnectionResolver())->resolve(\Agency\Modules\PinterestEngine\PinterestPluginFactory::primaryProfile())))->tokenHealth();
            } else {
                $error = __('The Pinterest module is not loaded on this site.', 'agency-agents');
            }
        } catch (\Throwable) {
            $error = __('Token health is unavailable: finish the Pinterest step in Setup or check the agent service.', 'agency-agents');
        }
        echo '<h3>' . esc_html__('Token health', 'agency-agents') . '</h3>';
        if ($health !== null) {
            $rows = [];
            foreach ($health as $key => $value) {
                $rows[] = [esc_html((string) $key), esc_html(is_scalar($value) ? (string) $value : (string) wp_json_encode($value))];
            }
            echo self::table([__('Field', 'agency-agents'), __('Value', 'agency-agents')], $rows, '');
        } else {
            echo '<p>' . esc_html($error) . '</p>';
        }
        $pull = get_option(PinterestAgentEventPuller::STATUS_OPTION, null);
        echo '<p>' . esc_html(is_array($pull) ? sprintf(__('Last telemetry pull: %1$s, %2$d events, cursor %3$d%4$s.', 'agency-agents'), function_exists('wp_date') ? wp_date('Y-m-d H:i', (int) $pull['at']) : '', (int) $pull['pulled'], (int) $pull['cursor'], $pull['error'] ? ' (' . $pull['error'] . ')' : '') : __('Telemetry has not been pulled yet.', 'agency-agents')) . '</p>';
    }

    /** user lookup for the timeline search: id or email → ['ID','email','phone'] */
    public static function lookupUser(string $kind, string $value): ?array
    {
        $user = get_user_by($kind === 'id' ? 'id' : 'email', $kind === 'id' ? (int) $value : $value);
        if (!$user) {
            return null;
        }
        return ['ID' => (int) $user->ID, 'email' => (string) $user->user_email, 'phone' => (string) get_user_meta((int) $user->ID, 'billing_phone', true)];
    }

    private static function renderCustomer(AgentDashboardMetrics $metrics): void
    {
        $q = self::query();
        echo '<h2>' . esc_html__('Customer timeline', 'agency-agents') . '</h2><form method="get"><input type="hidden" name="page" value="' . esc_attr(self::SLUG) . '"><input type="hidden" name="tab" value="customer">';
        echo '<label for="agency-agents-q">' . esc_html__('Customer user ID, email or phone', 'agency-agents') . '</label> <input id="agency-agents-q" name="q" class="regular-text" value="' . esc_attr($q) . '"> <button class="button button-primary">' . esc_html__('Show timeline', 'agency-agents') . '</button></form>';
        if ($q === '') {
            echo '<p>' . esc_html__('Every email, chat, click and attributed order for one customer across channels. Identifiers are matched by hash; nothing is stored in plain text.', 'agency-agents') . '</p>';
            return;
        }
        $events = $metrics->timeline($metrics->customerRefs($q, [self::class, 'lookupUser']));
        $rows = [];
        foreach ($events as $e) {
            $order = '';
            if ($e['order_id']) {
                $link = function_exists('wc_get_order') && ($o = wc_get_order((int) $e['order_id'])) && method_exists($o, 'get_edit_order_url') ? $o->get_edit_order_url() : admin_url('post.php?post=' . (int) $e['order_id'] . '&action=edit');
                $order = '<a href="' . esc_url($link) . '">#' . esc_html((string) $e['order_id']) . '</a>' . ($e['revenue'] !== null ? ' ' . esc_html(self::num((float) $e['revenue']) . ' ' . (string) $e['currency']) : '');
            }
            $detail = array_diff_key($e['attrs'], ['c' => 1]);
            $rows[] = [esc_html(self::time($e['occurred_at'])), esc_html(self::TABS[$e['agent']] ?? $e['agent']), esc_html($e['type']), esc_html(trim(($e['workflow_id'] ?? '') . ' / ' . ($e['step_id'] ?? ''), ' /')), $order, '<code>' . esc_html($detail ? (string) wp_json_encode($detail) : '') . '</code>'];
        }
        echo self::table([__('When', 'agency-agents'), __('Channel', 'agency-agents'), __('Event', 'agency-agents'), __('Workflow / step', 'agency-agents'), __('Order', 'agency-agents'), __('Details', 'agency-agents')], $rows, __('No agent activity for this customer.', 'agency-agents'));
    }

    private static function renderHealth(AgentDashboardMetrics $metrics): void
    {
        $status = AgentSchedulerHealth::status();
        $stored = (string) get_option(AgentsSchemaInstaller::VERSION_OPTION, '');
        echo '<h2>' . esc_html__('Health', 'agency-agents') . '</h2>';
        $schemaOk = $stored === AgentsSchemaInstaller::SCHEMA_VERSION;
        echo self::kpis([
            __('Scheduler', 'agency-agents') => $status['runner'] === 'action-scheduler' ? 'Action Scheduler' : 'WP-Cron',
            __('Last heartbeat', 'agency-agents') => ($status['heartbeat_ok'] ? '● ' : '■ ') . ($status['last_heartbeat'] ? (function_exists('wp_date') ? (string) wp_date('Y-m-d H:i', (int) $status['last_heartbeat']) : '') : __('never', 'agency-agents')),
            __('Overdue email steps', 'agency-agents') => $status['overdue_email_jobs'] === null ? '—' : self::num($status['overdue_email_jobs']),
            __('Failed email actions (24 h)', 'agency-agents') => $status['failed_email_jobs_24h'] === null ? '—' : self::num($status['failed_email_jobs_24h']),
            __('Schema', 'agency-agents') => ($schemaOk ? '● ' : '■ ') . ($stored ?: __('not installed', 'agency-agents')) . ' / ' . AgentsSchemaInstaller::SCHEMA_VERSION,
        ]);
        if (!$status['heartbeat_ok']) {
            echo '<div class="notice notice-warning inline"><p>' . esc_html__('No heartbeat in the last 15 minutes: scheduled sends and chatbot replies may be delayed. Set up a real cron job:', 'agency-agents') . '</p></div>';
        }
        $rows = [];
        foreach (AgentSchedulerHealth::cronInstructions() as $where => $line) {
            $rows[] = [esc_html($where), '<code>' . esc_html($line) . '</code>'];
        }
        echo '<h3>' . esc_html__('Real cron (recommended)', 'agency-agents') . '</h3>' . self::table([__('Where', 'agency-agents'), __('Line', 'agency-agents')], $rows, '');
        $rows = [];
        foreach ($status['next_runs'] as $hook => $at) {
            $rows[] = ['<code>' . esc_html((string) $hook) . '</code>', esc_html($at ? (function_exists('wp_date') ? (string) wp_date('Y-m-d H:i', (int) $at) : '') : __('not scheduled', 'agency-agents'))];
        }
        echo '<h3>' . esc_html__('Next runs', 'agency-agents') . '</h3>' . self::table([__('Hook', 'agency-agents'), __('Next run', 'agency-agents')], $rows, '');
        [$from, $to] = $metrics->rangeBounds(7);
        $h = $metrics->health($from, $to);
        $rows = [];
        foreach ($h['heartbeats'] as $agent => $n) {
            $rows[] = [esc_html(self::TABS[$agent] ?? $agent), esc_html(self::num($n))];
        }
        echo '<h3>' . esc_html__('Heartbeats (7 days)', 'agency-agents') . '</h3>' . self::table([__('Agent', 'agency-agents'), __('Heartbeats', 'agency-agents')], $rows, '');
        $rows = array_map(static fn ($e) => [esc_html(self::TABS[$e['agent']] ?? $e['agent']), '<code>' . esc_html($e['code']) . '</code>', esc_html(self::num($e['count'])), esc_html(self::time($e['last']))], $h['errors']);
        echo '<h3>' . esc_html__('Errors (7 days)', 'agency-agents') . '</h3>' . self::table([__('Agent', 'agency-agents'), __('Code', 'agency-agents'), __('Count', 'agency-agents'), __('Last seen', 'agency-agents')], $rows, __('No errors recorded.', 'agency-agents'));
        $rows = array_map(static fn ($r) => [esc_html(self::time($r['occurred_at'])), esc_html(self::TABS[$r['agent']] ?? $r['agent']), esc_html($r['type']), esc_html((string) ($r['attrs']['stage'] ?? '')), esc_html(isset($r['attrs']['duration_ms']) ? self::duration(((float) $r['attrs']['duration_ms']) / 1000) : '—'), esc_html(isset($r['attrs']['tokens']) ? self::num((float) $r['attrs']['tokens']) : '—'), esc_html(isset($r['attrs']['cost']) ? (string) $r['attrs']['cost'] : '—'), esc_html((string) ($r['attrs']['approver'] ?? ''))], $h['runs']);
        echo '<h3>' . esc_html__('Agent runs (7 days)', 'agency-agents') . '</h3>' . self::table([__('When', 'agency-agents'), __('Agent', 'agency-agents'), __('Event', 'agency-agents'), __('Stage', 'agency-agents'), __('Duration', 'agency-agents'), __('Tokens', 'agency-agents'), __('Cost', 'agency-agents'), __('Approver', 'agency-agents')], $rows, __('No agent runs reported to this site.', 'agency-agents'));
        if (AgentEventRecorder::$failures) {
            $rows = array_map(static fn ($f) => [esc_html((string) ($f['reason'] ?? '')), esc_html((string) ($f['type'] ?? ''))], AgentEventRecorder::$failures);
            echo '<h3>' . esc_html__('Telemetry write failures (this request)', 'agency-agents') . '</h3>' . self::table([__('Reason', 'agency-agents'), __('Type', 'agency-agents')], $rows, '');
        }
    }

    // ---- CSV -----------------------------------------------------------------------------------------------------

    public static function downloadCsv(): void
    {
        if (!self::currentUserCanView()) {
            wp_die(esc_html__('You cannot export agent data.', 'agency-agents'), '', ['response' => 403]);
        }
        check_admin_referer(self::CSV_ACTION);
        $metrics = AgentDashboardMetrics::forSite();
        $tab = self::tab();
        $days = self::days();
        if ($tab === 'customer') {
            $rows = $metrics->timelineCsvRows($metrics->timeline($metrics->customerRefs(self::query(), [self::class, 'lookupUser']), 5000));
            $name = 'agent-customer-timeline.csv';
        } else {
            try {
                AgentMetricRollup::forSite()->rollUp(2);
            } catch (\Throwable) {
            }
            $rows = $metrics->metricCsvRows(AgentMetricRollup::forSite()->series($days));
            $name = 'agent-metrics-' . $days . 'd.csv';
        }
        nocache_headers();
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="' . $name . '"');
        $out = fopen('php://output', 'w');
        foreach ($rows as $row) {
            fputcsv($out, $row, ',', '"', '');
        }
        fclose($out);
        exit;
    }
}
