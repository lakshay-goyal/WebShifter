<?php

declare(strict_types=1);
namespace Agency\Modules\EmailAgentPremium;

final class PremiumDashboardController
{
    public function __construct(private readonly PremiumConnection $connection, private readonly PremiumStateStorage $state,
        private readonly PremiumApiClient $client, private readonly PremiumCommandController $commands,
        private readonly PremiumFeedbackSynchronizer $feedback) {}
    public function register(): void
    {
        add_action('admin_menu', function (): void {
            $cap = PremiumPermissions::canManage() ? 'manage_options' : 'manage_agency_marketing';
            add_management_page('Email Agent Premium', 'Email Agent Premium', $cap,
                'agency-email-agent-premium', [$this, 'render']);
        });
    }
    private function form(string $command, string $label, string $fields = ''): string
    {
        ob_start(); wp_nonce_field('agency_email_agent_premium'); $nonce = (string)ob_get_clean();
        return '<form method="post" class="premium-form">'.$nonce.'<input type="hidden" name="premium_command" value="'
            .esc_attr($command).'">'.$fields.'<p><button class="button button-secondary" type="submit">'.esc_html($label).'</button></p></form>';
    }
    private function jsonFields(string $label, string $hint, string $json = '{}'): string
    {
        return '<p><label>'.esc_html($label).'<br><textarea class="large-text code" name="premium_payload" rows="6" required maxlength="256000">'
            .esc_textarea($json).'</textarea></label></p><p class="description">'.esc_html($hint).'</p>';
    }
    private function idField(string $label = 'Campaign ID'): string
    {
        return '<p><label>'.esc_html($label).' <input type="text" name="premium_id" required maxlength="191" class="regular-text"></label></p>';
    }
    private function table(array $rows, array $columns): string
    {
        if ($rows === []) { return '<p>No observed records are available yet.</p>'; }
        $html = '<div class="premium-table-scroll"><table class="widefat striped"><thead><tr>';
        foreach ($columns as $key => $label) { $html .= '<th scope="col">'.esc_html($label).'</th>'; }
        $html .= '</tr></thead><tbody>';
        foreach (array_slice($rows,0,50) as $row) {
            $html .= '<tr>';
            foreach ($columns as $key => $label) {
                $value = $row[$key] ?? null;
                $shown = $value === null ? 'Unknown' : (is_bool($value) ? ($value ? 'Yes' : 'No') : (is_scalar($value) ? (string)$value : wp_json_encode($value)));
                $html .= '<td>'.esc_html($shown).'</td>';
            }
            $html .= '</tr>';
        }
        return $html.'</tbody></table></div>'.(count($rows)>50 ? '<p>Showing the first 50 records. Open individual records for details.</p>' : '');
    }
    private function metrics(array $metrics): string
    {
        $rows = [];
        foreach ($metrics as $key => $value) {
            if (is_array($value)) { continue; }
            if (str_ends_with((string)$key,'_rate') && is_numeric($value)) { $value = number_format((float)$value*100,2).'%'; }
            $rows[] = ['metric' => ucwords(str_replace('_',' ',(string)$key)), 'value' => $value];
        }
        return $this->table($rows,['metric' => 'Metric','value' => 'Observed value']);
    }
    private function reportSummary(array $report): string
    {
        $analysis = $report['analysis'] ?? []; $insights = $report['insights'] ?? [];
        $html = '<p>'.esc_html((string)($insights['summary'] ?? 'No summary available.')).'</p>';
        $html .= $this->metrics((array)($analysis['metrics'] ?? []));
        if (!empty($insights['next_actions'])) {
            $html .= '<h3>Next actions</h3><ul>';
            foreach ($insights['next_actions'] as $action) { $html .= '<li>'.esc_html((string)$action).'</li>'; }
            $html .= '</ul>';
        }
        if (!empty($analysis['limitations'])) {
            $html .= '<details><summary>Coverage and measurement limitations</summary><ul>';
            foreach ($analysis['limitations'] as $item) { $html .= '<li>'.esc_html((string)$item).'</li>'; }
            $html .= '</ul></details>';
        }
        return $html;
    }
    private function result(array $data): string
    {
        $html = '';
        if (isset($data['analysis'])) { $html .= $this->reportSummary($data); }
        if (!empty($data['latest_report']) && is_array($data['latest_report'])) { $html .= $this->reportSummary($data['latest_report']); }
        if (isset($data['reports'])) { $html .= $this->table($data['reports'],['id'=>'Report','cadence'=>'Cadence','period'=>'Period']); }
        if (isset($data['campaigns'])) { $html .= $this->table($data['campaigns'],['id'=>'Campaign','status'=>'Status','scheduled_at'=>'Scheduled','subject'=>'Subject']); }
        if (isset($data['experiments'])) { $html .= $this->table($data['experiments'],['experiment_id'=>'Experiment','status'=>'Status','spec_digest'=>'Version']); }
        if (isset($data['customers'])) { $html .= $this->table($data['customers'],['id'=>'Customer','first_name'=>'Name','marketing_consent'=>'Consent','suppressed'=>'Suppressed']); }
        if (isset($data['segments'])) {
            $segments=[]; foreach ($data['segments'] as $segment) { $segments[]=['name'=>$segment['name'],'customers'=>count($segment['customer_ids'] ?? []),'description'=>$segment['description'] ?? '']; }
            $html .= '<h3>Observed segments</h3>'.$this->table($segments,['name'=>'Segment','customers'=>'Customers','description'=>'Evidence rule']);
        }
        if (isset($data['operations']['outbox'])) { $html .= '<h3>Premium outbox</h3>'.$this->metrics($data['operations']['outbox']); }
        if (isset($data['status']) && is_scalar($data['status'])) { $html .= '<p><strong>Status: '.esc_html((string)$data['status']).'</strong></p>'; }
        $json = wp_json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
        return $html.'<details><summary>Structured details</summary><pre class="premium-result">'.esc_html(strlen($json)>256000 ? substr($json,0,256000).'\nDisplay limit reached; use individual record actions for the complete record.' : $json).'</pre></details>';
    }
    public function render(): void
    {
        if (!PremiumPermissions::canMarket()) { wp_die('Marketing access required', '', ['response' => 403]); }
        $result = null; $error = ''; $preview = null;
        if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
            try {
                $command = (string)($_POST['premium_command'] ?? '');
                $raw = isset($_POST['premium_payload']) ? wp_unslash((string)$_POST['premium_payload']) : '{}';
                if (strlen($raw) > 256000) { throw new \InvalidArgumentException('Premium input exceeds size limit.'); }
                // Preserve nested JSON objects: PHP associative decoding turns {} into [],
                // which changes typed API inputs such as verified_facts and settings.
                $decoded = json_decode($raw, false, 64, JSON_THROW_ON_ERROR);
                if (!$decoded instanceof \stdClass) { throw new \InvalidArgumentException('Use a JSON object for this action.'); }
                $input = get_object_vars($decoded);
                if (isset($_POST['premium_id'])) { $input['id'] = sanitize_text_field(wp_unslash((string)$_POST['premium_id'])); }
                if ($command === 'connection-save') {
                    $input = ['enabled' => isset($_POST['premium_enabled']), 'reviews_enabled' => isset($_POST['premium_reviews']),
                        'worker_enabled' => isset($_POST['premium_worker']), 'schedule_owner' => (string)($_POST['premium_schedule_owner'] ?? 'service'),
                        'daily_hour' => (int)($_POST['premium_daily_hour'] ?? 3), 'weekly_day' => (int)($_POST['premium_weekly_day'] ?? 1)];
                }
                if ($command === 'sync') {
                    PremiumPermissions::requireFormPermission($command);
                    if (!$this->connection->serverEnabled || !$this->state->state()['enabled']) { throw new \RuntimeException('Premium integration is disabled.'); }
                    $result = $this->feedback->synchronize();
                } else { $result = $this->commands->execute($command, $input); }
                if ($command === 'preview') { $preview = $result; }
            } catch (\InvalidArgumentException|\RuntimeException|\JsonException $e) { $error = $e->getMessage(); }
            catch (\Throwable $e) { $error = 'Premium request could not complete. Inspect remote status before retrying.'; }
        }
        $state = $this->state->state(); $metadata = $this->connection->publicMetadata();
        $enabled = $this->connection->serverEnabled && $state['enabled']; $dashboard = null;
        if ($enabled) {
            try { $dashboard = $this->client->execute('dashboard'); }
            catch (\Throwable $e) { if ($error === '') { $error = 'Premium dashboard is unavailable. Connection is configured but has not been verified.'; } }
        }
        echo '<div class="wrap premium-admin"><h1>Email Agent Premium</h1><p>Continuous email intelligence, reviewed campaigns and customer journeys.</p>';
        echo '<style>.premium-admin{max-width:1200px}.premium-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:20px}.premium-panel{background:#fff;border:1px solid #c3c4c7;padding:20px;margin:16px 0}.premium-result{overflow:auto;max-height:480px;background:#f6f7f7;padding:16px;white-space:pre-wrap;word-break:break-word}.premium-form{border-bottom:1px solid #ddd;padding:12px 0}.premium-preview{width:100%;height:560px;border:1px solid #bbb}.premium-admin textarea{max-width:100%}.premium-admin{overflow-wrap:anywhere}.premium-panel{min-width:0}.premium-table-scroll{overflow-x:auto;max-width:100%}.premium-table-scroll td{overflow-wrap:anywhere}.premium-form input[type=text]{max-width:100%;box-sizing:border-box}</style>';
        if ($error !== '') { echo '<div class="notice notice-error"><p>'.esc_html($error).'</p></div>'; }
        if ($result !== null) { echo '<section class="premium-panel" aria-live="polite"><h2>Action result</h2>'.$this->result($result).'</section>'; }
        if ($preview !== null && isset($preview['html'])) {
            echo '<section class="premium-panel"><h2>Campaign preview</h2><iframe class="premium-preview" title="Reviewed campaign preview" sandbox="" srcdoc="'.esc_attr((string)$preview['html']).'"></iframe></section>';
        }
        echo '<section class="premium-panel"><h2>Connection and operations</h2><p>Status: <strong>'
            .esc_html(!$metadata['configured'] ? 'Not configured' : ($enabled ? ($dashboard !== null ? 'Connected' : 'Unverified connection') : 'Disabled'))
            .'</strong></p><p>Tenant: '.esc_html($metadata['tenant_id'] ?: 'Not configured').'</p>';
        echo '<p>Source feed: <code>'.esc_html(rest_url('agency-email-premium/v1/snapshot')).'</code>. Tokens and OpenAI credentials are never sent to this browser.</p>';
        echo '<p>Sending and source integrations require client configuration. A report or preview does not submit marketing email. Queueing requires separate approval.</p>';
        if (PremiumPermissions::canManage()) {
            $fields = '<p><label><input type="checkbox" name="premium_enabled" '.($state['enabled'] ? 'checked' : '').'> Enable this site’s configured integration</label></p>'
                .'<p><label>Schedule owner <select name="premium_schedule_owner"><option value="service" '.($state['schedule_owner'] === 'service' ? 'selected' : '').'>Python service cron</option><option value="plugin" '.($state['schedule_owner'] === 'plugin' ? 'selected' : '').'>WordPress cron</option></select></label></p>'
                .'<p><label><input type="checkbox" name="premium_reviews" '.($state['reviews_enabled'] ? 'checked' : '').'> Run daily/weekly/monthly reviews when WordPress owns scheduling</label></p>'
                .'<p><label><input type="checkbox" name="premium_worker" '.($state['worker_enabled'] ? 'checked' : '').'> Process already approved due campaigns when WordPress owns scheduling</label></p>'
                .'<p><label>Daily review hour (site timezone) <input type="number" name="premium_daily_hour" min="0" max="23" value="'.(int)$state['daily_hour'].'"></label></p>'
                .'<p><label>Weekly review weekday (0 Sunday–6 Saturday) <input type="number" name="premium_weekly_day" min="0" max="6" value="'.(int)$state['weekly_day'].'"></label></p>';
            echo $this->form('connection-save', 'Save connection and scheduling', $fields);
        }
        echo $this->result(['operations' => $dashboard['operations'] ?? [], 'local_jobs' => $state['jobs'],
            'last_sync' => $state['last_sync'], 'pending_remote_privacy' => count($state['privacy']), 'pending_pause' => $state['protection'] !== null]);
        echo '</section>';
        if (!$enabled) { echo '<p>Configure the module’s server-side environment settings, then enable the integration. No source feed or ordinary remote jobs are available while disabled.</p></div>'; return; }
        echo '<div class="premium-grid"><section class="premium-panel"><h2>Performance reports and AI insights</h2>';
        echo $this->result(['reports' => $dashboard['reports'] ?? [], 'latest_report' => $dashboard['latest_report'] ?? null]);
        foreach (['daily','weekly','monthly'] as $cadence) { echo $this->form('review', 'Run '.$cadence.' review', '<input type="hidden" name="premium_payload" value="'.esc_attr(wp_json_encode(['cadence' => $cadence])).'">'); }
        echo $this->form('report', 'Read report', $this->idField('Report ID')).$this->form('report-send', 'Email report to configured service contacts', $this->idField('Report ID')).'</section>';
        echo '<section class="premium-panel"><h2>Customer intelligence and journeys</h2><p>Verified segments, products, recommendations and data limitations.</p>';
        echo $this->form('audience', 'Refresh audience, segments and recommendations');
        echo $this->form('journeys', 'Propose adaptive journeys', '<input type="hidden" name="premium_payload" value="'.esc_attr('{"create_drafts":false,"limit":25}').'">');
        echo $this->form('journeys', 'Create journey drafts for review', '<input type="hidden" name="premium_payload" value="'.esc_attr('{"create_drafts":true,"limit":25}').'">');
        echo $this->form('sync', 'Sync suppressions and premium message history').'</section>';
        echo '<section class="premium-panel"><h2>Campaigns and approvals</h2>'.$this->result(['campaigns' => $dashboard['campaigns'] ?? []]);
        echo $this->form('draft', 'Compose campaign draft', $this->jsonFields('Campaign brief and audience', 'Use verified customer/product IDs from the audience result. Facts must already be approved in tenant settings.', '{"brief":{"kind":"newsletter","objective":"","segment":"","product_ids":[],"verified_facts":{}},"customer_ids":[]}'));
        foreach (['campaign' => 'Read campaign','preview' => 'Preview campaign','approve' => 'Approve this exact version','queue' => 'Queue approved campaign','cancel' => 'Cancel campaign'] as $command => $label) { echo $this->form($command, $label, $this->idField()); }
        echo '</section><section class="premium-panel"><h2>Controlled experiments</h2>'.$this->result(['experiments' => $dashboard['experiments'] ?? []]);
        echo $this->form('experiment-create', 'Prepare control, variant and holdout plan', $this->jsonFields('Experiment specification', 'Set immutable start/end, eligible customer IDs and two grounded briefs. Approve returned campaign drafts separately.', '{"experiment_id":"","control_brief":{},"variant_brief":{},"customer_ids":[],"start":"","end":"","primary_metric":"conversion_rate"}'));
        foreach (['experiment' => 'Read experiment','experiment-queue' => 'Queue approved active arms','experiment-evaluate' => 'Evaluate observation window'] as $command => $label) { echo $this->form($command, $label, $this->idField('Experiment ID')); }
        echo '</section></div>';
        if (PremiumPermissions::canManage()) {
            echo '<section class="premium-panel"><h2>Brand, calendar, AI and sending policy</h2><p>Changes persist in the premium service and invalidate existing campaign approvals. Keep live sending off until client acceptance.</p>';
            echo $this->form('settings', 'Read current settings and revision');
            echo $this->form('settings-save', 'Save reviewed tenant settings', $this->jsonFields('Settings and expected revision', 'Read the current revision first. Approved facts can include newsletter.date/objective, product care, B2B information and verified program terms. Never put API keys here.', '{"settings":{},"expected_revision":""}'));
            echo $this->form('sender-audit', 'Audit configured sender domain', $this->jsonFields('Domain identifiers', 'Read-only SPF/DKIM provider evidence; DMARC requires independent DNS verification.', '{"domain_id":"","domain":""}'));
            echo $this->form('pause', 'Pause premium sending', '<input type="hidden" name="premium_payload" value="'.esc_attr('{"reason":"Paused by WordPress administrator"}').'">');
            echo $this->form('resume', 'Resume premium in dry-run mode', $this->jsonFields('Confirm tenant', 'Resume does not enable live delivery.', wp_json_encode(['confirm' => $this->connection->tenantId])));
            echo $this->form('retain', 'Apply configured remote retention');
            echo '<details><summary>Customer privacy request</summary>'.$this->form('erase', 'Erase this customer from premium storage', $this->jsonFields('Customer ID and repeated confirmation', 'Only submit after verifying the privacy request. WordPress privacy erasers also queue this propagation.', '{"customer_id":"","confirm":""}')).'</details></section>';
        }
        echo '</div>';
    }
}
