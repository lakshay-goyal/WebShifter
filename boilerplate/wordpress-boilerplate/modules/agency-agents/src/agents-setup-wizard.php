<?php

declare(strict_types=1);

namespace Agency\Agents;

/**
 * Agency Agents → Setup (Email, WhatsApp, Pinterest, Scheduler, General) and Agency Agents → Packages.
 *
 * Server-rendered; every change is a POST to admin-post.php (action agency_agents_setup) with a per-intent nonce and
 * manage_options, then a redirect back (PRG). Notices and field errors live in per-user transients. Secrets are never
 * echoed: only "Set • ••••<last 4>". Imports only ever create drafts; publishing stays in each channel's editor.
 */
final class AgentsSetupWizard
{
    public const PAGE = 'agency-agents';
    public const PACKAGES_PAGE = 'agency-agents-packages';
    public const ACTION = 'agency_agents_setup';
    public const DOWNLOAD_ACTION = 'agency_agents_download_draft';
    public const OAUTH_ACTION = 'agency_agents_pinterest_oauth';
    public const CAPABILITY = 'manage_options';
    public const STEPS = ['email', 'whatsapp', 'pinterest', 'scheduler', 'general'];
    public const DNS_TRANSIENT = 'agency_agents_dns_check';
    public const TOKEN_TRANSIENT = 'agency_agents_token_health';
    public const PINTEREST_SCOPES = 'boards:read,pins:read,pins:write,user_accounts:read,catalogs:read';
    public const RAW_MAX_BYTES = 5000000;
    public const WORKER_AUDIT_ACTIONS = ['worker.lease_expired', 'worker.recovered'];
    private const NOTICE_PREFIX = 'agency_agents_setup_notice_';
    private const FORM_PREFIX = 'agency_agents_setup_form_';
    private const RAW_PREFIX = 'agency_agents_raw_';
    private const STATE_PREFIX = 'agency_agents_pinterest_state_';

    /** intent => [page, tab] it returns to. */
    public const INTENTS = [
        'save-email' => [self::PAGE, 'email'],
        'check-dns' => [self::PAGE, 'email'],
        'send-test-email' => [self::PAGE, 'email'],
        'generate-bridge-secret' => [self::PAGE, 'email'],
        'save-pinterest' => [self::PAGE, 'pinterest'],
        'check-token-health' => [self::PAGE, 'pinterest'],
        'pinterest-oauth-code' => [self::PAGE, 'pinterest'],
        'run-heartbeat' => [self::PAGE, 'scheduler'],
        'save-general' => [self::PAGE, 'general'],
        'import-starter' => [self::PACKAGES_PAGE, ''],
        'upload-package' => [self::PACKAGES_PAGE, ''],
        'save-raw' => [self::PACKAGES_PAGE, ''],
    ];

    public static function register(): void
    {
        add_action('admin_menu', [self::class, 'registerMenu'], 10);
        add_action('admin_post_' . self::ACTION, [self::class, 'handlePost']);
        add_action('admin_post_' . self::DOWNLOAD_ACTION, [self::class, 'handleDownload']);
        add_action('admin_post_' . self::OAUTH_ACTION, [self::class, 'handlePinterestOAuth']);
    }

    public static function registerMenu(): void
    {
        add_menu_page(__('Agency Agents', 'agency-agents'), __('Agency Agents', 'agency-agents'), self::CAPABILITY, self::PAGE, [self::class, 'renderSetupPage'], 'dashicons-superhero-alt', 58);
        add_submenu_page(self::PAGE, __('Agency Agents setup', 'agency-agents'), __('Setup', 'agency-agents'), self::CAPABILITY, self::PAGE, [self::class, 'renderSetupPage']);
        add_submenu_page(self::PAGE, __('Agent packages', 'agency-agents'), __('Packages', 'agency-agents'), self::CAPABILITY, self::PACKAGES_PAGE, [self::class, 'renderPackagesPage']);
    }

    public static function nonceAction(string $intent): string
    {
        return self::ACTION . ':' . $intent;
    }

    // ---- Pure helpers (unit-tested) ------------------------------------------------------------------------------

    /**
     * Turn the submitted Setup form for one channel into AgentSettingsStore::save() arguments.
     * Fields absent from the form are left unchanged; blank secrets keep the saved value; clear[] removes values.
     * @return array{input:array<string,mixed>, clear:list<string>}
     */
    public static function parseSettingsForm(array $post, string $channel): array
    {
        $fields = AgentSettingsStore::fields();
        $submitted = is_array($post['settings'] ?? null) ? $post['settings'] : [];
        $clearList = is_array($post['clear'] ?? null) ? array_values(array_filter($post['clear'], 'is_string')) : [];
        $input = [];
        $clear = [];
        foreach (AgentSettingsStore::channelFields($channel) as $name) {
            $field = $fields[$name];
            if ($field['type'] === 'readonly') {
                continue;
            }
            if (in_array($name, $clearList, true)) {
                $clear[] = $name;
                continue;
            }
            if (!array_key_exists($name, $submitted) || !is_scalar($submitted[$name])) {
                continue;
            }
            $raw = (string) $submitted[$name];
            switch ($field['type']) {
                case 'bool':
                    $input[$name] = in_array(strtolower(trim($raw)), ['1', 'on', 'yes', 'true'], true);
                    break;
                case 'secret':
                    if (trim($raw) !== '') {
                        $input[$name] = trim($raw);
                    }
                    break;
                case 'timezone':
                    $input[$name] = self::normalizeTimezoneChoice($raw);
                    break;
                case 'text':
                    $input[$name] = str_replace(["\r\n", "\r"], "\n", $raw);
                    break;
                default:
                    $input[$name] = trim($raw);
            }
        }
        return ['input' => $input, 'clear' => $clear];
    }

    /** wp_timezone_choice() offers manual offsets as "UTC+5.5"; DateTimeZone wants "+05:30". */
    public static function normalizeTimezoneChoice(string $raw): string
    {
        $raw = trim($raw);
        if ($raw === 'UTC' || !preg_match('/^UTC([+-])(\d{1,2})(?:\.(\d+))?$/D', $raw, $m)) {
            return $raw;
        }
        $minutes = isset($m[3]) ? (int) round(((float) ('0.' . $m[3])) * 60) : 0;
        return sprintf('%s%02d:%02d', $m[1], (int) $m[2], $minutes);
    }

    /** Text shown for a secret field; never contains more than the last four characters. */
    public static function secretStatusLabel(array $status): string
    {
        return match ($status['state'] ?? 'unset') {
            'set' => sprintf(__('Set • ••••%s', 'agency-agents'), (string) ($status['hint'] ?? '')),
            'unreadable' => __("Saved value can't be read — enter it again", 'agency-agents'),
            'agency-default' => __('Using agency default', 'agency-agents'),
            default => __('Not set', 'agency-agents'),
        };
    }

    private static function item(string $key, string $label, string $status, string $detail = '', string $help = ''): array
    {
        return ['key' => $key, 'label' => $label, 'status' => $status, 'detail' => $detail, 'help' => $help];
    }

    private static function secretItem(string $key, string $label, string $state, string $unsetDetail): array
    {
        return match ($state) {
            'set', 'agency-default' => self::item($key, $label, 'pass', $state === 'agency-default' ? __('Using the agency default.', 'agency-agents') : ''),
            'unreadable' => self::item($key, $label, 'fail', __("The saved value can't be decrypted (the encryption key changed). Enter it again.", 'agency-agents')),
            default => self::item($key, $label, 'todo', $unsetDetail),
        };
    }

    /**
     * @param array{module_loaded?:bool, resend_key?:string, webhook_secret?:string, webhook_url?:string, identity?:array,
     *   dns?:?array, package?:?array, tracking_state?:string} $state
     * @return list<array{key:string,label:string,status:'pass'|'fail'|'todo',detail:string,help:string}>
     */
    public static function emailChecklist(array $state): array
    {
        $items = [];
        if (empty($state['module_loaded'])) {
            $items[] = self::item('module', __('Email automation module loaded', 'agency-agents'), 'fail', __('The email automation module is not active on this site.', 'agency-agents'));
        }
        $items[] = self::secretItem('resend_key', __('Resend API key saved', 'agency-agents'), (string) ($state['resend_key'] ?? 'unset'), __('Without it, mail goes through wp_mail/SMTP and delivery receipts are not recorded.', 'agency-agents'));
        $items[] = self::secretItem('webhook_secret', __('Resend webhook signing secret saved', 'agency-agents'), (string) ($state['webhook_secret'] ?? 'unset'), sprintf(__('Add a Resend webhook for %s and paste its signing secret.', 'agency-agents'), (string) ($state['webhook_url'] ?? '')));
        $identity = (array) ($state['identity'] ?? []);
        $labels = ['fromName' => __('from name', 'agency-agents'), 'fromAddress' => __('from address', 'agency-agents'), 'storeName' => __('store name', 'agency-agents'), 'storeUrl' => __('store URL', 'agency-agents')];
        $missing = [];
        foreach ($labels as $key => $label) {
            if (trim((string) ($identity[$key] ?? '')) === '') {
                $missing[] = $label;
            }
        }
        $from = trim((string) ($identity['fromAddress'] ?? ''));
        if ($from !== '' && !filter_var($from, FILTER_VALIDATE_EMAIL)) {
            $items[] = self::item('sender', __('Sender identity complete', 'agency-agents'), 'fail', __('The from address is not a valid email address.', 'agency-agents'));
        } else {
            $items[] = self::item('sender', __('Sender identity complete', 'agency-agents'), $missing ? 'todo' : 'pass', $missing ? sprintf(__('Missing: %s.', 'agency-agents'), implode(', ', $missing)) : $from);
        }
        $items[] = self::item('postal_address', __('Postal address for marketing emails', 'agency-agents'), trim((string) ($identity['postalAddress'] ?? '')) !== '' ? 'pass' : 'todo', '', __('Anti-spam laws require a physical postal address in every marketing email.', 'agency-agents'));
        $dns = $state['dns'] ?? null;
        $names = ['spf' => 'SPF', 'dkim' => 'DKIM', 'dmarc' => 'DMARC'];
        foreach ($names as $key => $label) {
            $title = sprintf(__('DNS %s record', 'agency-agents'), $label);
            if (!is_array($dns)) {
                $items[] = self::item('dns_' . $key, $title, 'todo', __('Press "Check DNS" to look it up.', 'agency-agents'));
            } elseif (($dns['domain'] ?? '') === '') {
                $items[] = self::item('dns_' . $key, $title, 'todo', __('Enter a valid from address first.', 'agency-agents'));
            } else {
                $check = $dns['checks'][$key] ?? ['pass' => false, 'host' => '', 'record' => '', 'help' => ''];
                $detail = (string) $check['host'] . ($check['record'] !== '' ? ': ' . $check['record'] : ' — ' . __('no record found', 'agency-agents'));
                $items[] = self::item('dns_' . $key, $title, !empty($check['pass']) ? 'pass' : 'fail', $detail, !empty($check['pass']) ? '' : (string) $check['help']);
            }
        }
        $package = $state['package'] ?? null;
        if (!is_array($package) || isset($package['error'])) {
            $items[] = self::item('package_published', __('Email package published', 'agency-agents'), 'todo', is_array($package) ? (string) $package['error'] : '');
            $items[] = self::item('package_active', __('Email sending activated', 'agency-agents'), 'todo');
        } else {
            $published = !empty($package['publishedRevision']);
            $items[] = self::item('package_published', __('Email package published', 'agency-agents'), $published ? 'pass' : 'todo', $published ? (string) $package['publishedRevision'] : __('Import a package under Packages, then review and publish it in the email editor.', 'agency-agents'));
            $items[] = self::item('package_active', __('Email sending activated', 'agency-agents'), !empty($package['active']) ? 'pass' : 'todo', !empty($package['active']) ? '' : __('Activate the published package in the email editor.', 'agency-agents'));
        }
        $tracking = (string) ($state['tracking_state'] ?? 'unknown');
        $items[] = self::item('tracking', __('Open and click tracking state recorded', 'agency-agents'), in_array($tracking, ['enabled', 'disabled'], true) ? 'pass' : 'todo', in_array($tracking, ['enabled', 'disabled'], true) ? $tracking : __('Tell us whether tracking is on in Resend so reports read correctly.', 'agency-agents'));
        return $items;
    }

    /** @return list<array{key:string,label:string,status:string,detail:string,help:string}> */
    public static function whatsappChecklist(array $state): array
    {
        if (empty($state['module_loaded'])) {
            return [self::item('module', __('WhatsApp automation module loaded', 'agency-agents'), 'fail', __('The WhatsApp automation module is not active on this site.', 'agency-agents'))];
        }
        if (!empty($state['error'])) {
            return [self::item('store', __('WhatsApp data readable', 'agency-agents'), 'fail', (string) $state['error'])];
        }
        $c = $state['connection'] ?? null;
        $items = [self::item('connection', __('Connection saved', 'agency-agents'), $c ? 'pass' : 'todo', $c ? (string) ($c['phone_label'] ?? '') : __('Enter your Meta app credentials on the WhatsApp page.', 'agency-agents'))];
        if ($c) {
            $items[] = self::item('credentials', __('Saved credentials readable', 'agency-agents'), !empty($state['reconnect_required']) ? 'fail' : 'pass', !empty($state['reconnect_required']) ? __('Reconnect required: enter the token and app secret again.', 'agency-agents') : '');
        }
        foreach (['verified' => __('Credentials verified', 'agency-agents'), 'subscribed' => __('Webhook subscription confirmed', 'agency-agents'), 'webhook_verified' => __('Callback URL verified by Meta', 'agency-agents')] as $key => $label) {
            $items[] = self::item($key, $label, !empty($c[$key]) ? 'pass' : 'todo');
        }
        $items[] = self::item('published', __('Workflow published', 'agency-agents'), !empty($state['published']) ? 'pass' : 'todo', !empty($state['published']) ? '' : __('Import a package under Packages, then publish it on the WhatsApp page.', 'agency-agents'));
        $items[] = self::item('active', __('Chatbot active', 'agency-agents'), !empty($c['active']) ? 'pass' : 'todo');
        return $items;
    }

    /** @return list<array{key:string,label:string,status:string,detail:string,help:string}> */
    public static function pinterestChecklist(array $state): array
    {
        if (empty($state['module_loaded'])) {
            return [self::item('module', __('Pinterest agent module loaded', 'agency-agents'), 'fail', __('The Pinterest agent module is not active on this site.', 'agency-agents'))];
        }
        $items = [self::item('connection', __('Agent connection settings complete', 'agency-agents'), !empty($state['connection_ok']) ? 'pass' : 'todo', !empty($state['connection_ok']) ? (string) ($state['tenant'] ?? '') : (string) ($state['connection_error'] ?? ''))];
        $health = $state['token_health'] ?? null;
        if (!is_array($health)) {
            $items[] = self::item('token_health', __('Pinterest token healthy', 'agency-agents'), 'todo', __('Press "Check token health".', 'agency-agents'));
        } else {
            $items[] = self::item('token_health', __('Pinterest token healthy', 'agency-agents'), !empty($health['ok']) ? 'pass' : 'fail', (string) ($health['detail'] ?? ''));
        }
        $items[] = self::item('app_id', __('Pinterest app ID saved', 'agency-agents'), !empty($state['app_id']) ? 'pass' : 'todo', '', __('Needed for "Authorize with Pinterest".', 'agency-agents'));
        $items[] = self::item('redirect_https', __('Authorization redirect URI uses HTTPS', 'agency-agents'), !empty($state['redirect_https']) ? 'pass' : 'fail', (string) ($state['redirect_uri'] ?? ''), !empty($state['redirect_https']) ? '' : __('Pinterest only accepts HTTPS redirects. Use the manual code form, or serve wp-admin over HTTPS.', 'agency-agents'));
        return $items;
    }

    /** @return list<array{key:string,label:string,status:string,detail:string,help:string}> */
    public static function schedulerChecklist(array $status): array
    {
        $items = [];
        $last = (int) ($status['last_heartbeat'] ?? 0);
        $items[] = self::item('heartbeat', __('Scheduler heartbeat within 15 minutes', 'agency-agents'), !empty($status['heartbeat_ok']) ? 'pass' : ($last ? 'fail' : 'todo'), $last ? '' : __('No heartbeat yet. Press "Run heartbeat now" or wait for cron.', 'agency-agents'));
        $items[] = self::item('real_cron', __('Real system cron (WP-Cron disabled)', 'agency-agents'), !empty($status['wp_cron_disabled']) ? 'pass' : 'todo', '', __('Recommended for production: WP-Cron only runs when someone visits the site.', 'agency-agents'));
        if (($status['overdue_email_jobs'] ?? null) !== null) {
            $items[] = self::item('overdue', __('No overdue email jobs', 'agency-agents'), (int) $status['overdue_email_jobs'] === 0 ? 'pass' : 'fail', (string) (int) $status['overdue_email_jobs']);
        }
        if (($status['failed_email_jobs_24h'] ?? null) !== null) {
            $items[] = self::item('failed', __('No failed email jobs in 24 hours', 'agency-agents'), (int) $status['failed_email_jobs_24h'] === 0 ? 'pass' : 'fail', (string) (int) $status['failed_email_jobs_24h']);
        }
        $pull = $status['pinterest_pull'] ?? null;
        if (is_array($pull)) {
            $items[] = self::item('pinterest_pull', __('Pinterest telemetry pull', 'agency-agents'), empty($pull['error']) ? 'pass' : 'fail', (string) ($pull['error'] ?? ''));
        }
        return $items;
    }

    /** @return list<array{key:string,label:string,status:string,detail:string,help:string}> */
    public static function generalChecklist(array $state): array
    {
        $installed = (string) ($state['schema_installed'] ?? '');
        $expected = (string) ($state['schema_expected'] ?? AgentsSchemaInstaller::SCHEMA_VERSION);
        return [
            self::item('schema', __('Database tables up to date', 'agency-agents'), $installed === $expected ? 'pass' : 'fail', sprintf(__('Installed %1$s, expected %2$s.', 'agency-agents'), $installed !== '' ? $installed : '—', $expected)),
            self::item('key', __('Encryption key in wp-config.php', 'agency-agents'), ($state['key_source'] ?? '') === 'constant' ? 'pass' : 'todo', '', __('Optional but recommended: a key kept outside the database survives a database leak.', 'agency-agents')),
        ];
    }

    /** @return array{pass:int,fail:int,todo:int,total:int,status:'pass'|'fail'|'todo'} */
    public static function summarize(array $items): array
    {
        $counts = ['pass' => 0, 'fail' => 0, 'todo' => 0];
        foreach ($items as $item) {
            $counts[$item['status']] = ($counts[$item['status']] ?? 0) + 1;
        }
        return $counts + ['total' => count($items), 'status' => $counts['fail'] ? 'fail' : ($counts['todo'] ? 'todo' : 'pass')];
    }

    public static function pinterestAuthorizeUrl(string $appId, string $redirectUri, string $state): string
    {
        return 'https://www.pinterest.com/oauth/?' . http_build_query(['client_id' => $appId, 'redirect_uri' => $redirectUri, 'response_type' => 'code', 'scope' => self::PINTEREST_SCOPES, 'state' => $state], '', '&', PHP_QUERY_RFC3986);
    }

    /** Resend payload for the Setup test email. */
    public static function testEmailPayload(array $identity, string $to): array
    {
        $name = trim(preg_replace('/[\r\n<>"]+/', ' ', (string) ($identity['fromName'] ?? '')) ?? '');
        $address = (string) ($identity['fromAddress'] ?? '');
        $store = (string) ($identity['storeName'] ?? '') ?: $name;
        $subject = sprintf(__('Test email from %s', 'agency-agents'), $store !== '' ? $store : 'Agency Agents');
        $text = sprintf(__("This is a test email sent from Agency Agents → Setup.\n\nFrom: %1\$s\nReply-to: %2\$s\nPostal address: %3\$s", 'agency-agents'), $address, (string) ($identity['replyTo'] ?? '') ?: $address, (string) ($identity['postalAddress'] ?? '') ?: '—');
        $html = '<!doctype html><html><body style="font-family:Arial,sans-serif;color:#111"><h1 style="font-size:20px">' . htmlspecialchars($subject, ENT_QUOTES) . '</h1><p>' . nl2br(htmlspecialchars($text, ENT_QUOTES)) . '</p></body></html>';
        return array_filter([
            'from' => $name !== '' ? "$name <$address>" : $address,
            'reply_to' => (string) ($identity['replyTo'] ?? '') ?: null,
            'to' => [$to],
            'subject' => $subject,
            'html' => $html,
            'text' => $text,
        ], static fn ($v) => $v !== null);
    }

    // ---- State gathering -----------------------------------------------------------------------------------------

    private static function identity(): array
    {
        if (function_exists('Agency\\Modules\\EmailAutomation\\get_email_sender_identity')) {
            try {
                return \Agency\Modules\EmailAutomation\get_email_sender_identity();
            } catch (\Throwable) {
            }
        }
        $v = static fn (string $key) => (string) AgentSettingsStore::displayValue('email-automation.' . $key);
        return ['storeName' => $v('store_name'), 'storeUrl' => $v('store_url'), 'fromName' => $v('from_name'), 'fromAddress' => $v('from_address'), 'replyTo' => $v('reply_to'), 'postalAddress' => $v('postal_address'), 'preferencesUrl' => $v('preferences_url')];
    }

    public static function emailState(): array
    {
        $identity = self::identity();
        $cached = get_transient(self::DNS_TRANSIENT);
        $dns = is_array($cached) && ($cached['from'] ?? null) === ($identity['fromAddress'] ?? '') ? $cached['result'] : null;
        $package = null;
        $loaded = class_exists('Agency\\Modules\\EmailAutomation\\EmailMarketingWorkspaceRepository');
        if ($loaded) {
            try {
                $workspace = (new \Agency\Modules\EmailAutomation\EmailMarketingWorkspaceRepository())->loadEmailEditorWorkspace();
                $package = ['publishedRevision' => $workspace['publishedRevision'] ?? null, 'active' => !empty($workspace['active'])];
            } catch (\Throwable $error) {
                $package = ['error' => $error->getMessage()];
            }
        }
        return [
            'module_loaded' => $loaded,
            'resend_key' => AgentSettingsStore::secretStatus('marketing-data', 'resend_api_key')['state'],
            'webhook_secret' => AgentSettingsStore::secretStatus('marketing-data', 'webhook_secret')['state'],
            'webhook_url' => rest_url('agency-marketing/v1/receipts'),
            'identity' => $identity,
            'dns' => $dns,
            'dns_checked_at' => is_array($cached) ? (int) ($cached['at'] ?? 0) : 0,
            'package' => $package,
            'tracking_state' => (string) (AgentSettingsStore::displayValue('marketing-data.tracking_state') ?? 'unknown'),
        ];
    }

    public static function whatsappState(): array
    {
        $state = ['module_loaded' => false, 'connection' => null, 'reconnect_required' => false, 'published' => false, 'runtime' => null, 'audit' => [], 'error' => null];
        $repoClass = 'Agency\\Modules\\WhatsAppEngine\\WhatsAppConversationRecordRepository';
        if (!class_exists($repoClass)) {
            return $state;
        }
        $state['module_loaded'] = true;
        try {
            $store = new $repoClass();
            $connection = $store->findRecordById('connection');
            if ($connection) {
                $controller = 'Agency\\Modules\\WhatsAppEngine\\WhatsAppSupportDashboardController';
                $state['reconnect_required'] = class_exists($controller) && $controller::decryptSavedCredentialsOrNull($connection) === null;
                $state['connection'] = [
                    'saved' => true,
                    'verified' => !empty($connection['verifiedAt']),
                    'subscribed' => !empty($connection['subscribedAt']),
                    'webhook_verified' => !empty($connection['webhookVerifiedAt']),
                    'active' => !empty($connection['active']),
                    'phone_label' => is_scalar($connection['phoneLabel'] ?? null) ? (string) $connection['phoneLabel'] : '',
                ];
            }
            $published = $store->findRecordById('published');
            $state['published'] = (bool) $published;
            $state['published_id'] = (string) ($published['id'] ?? '');
            $orchestrator = 'Agency\\Modules\\WhatsAppEngine\\WhatsAppConversationOrchestrator';
            if (class_exists($orchestrator)) {
                $state['runtime'] = (new $orchestrator($store))->loadWhatsAppRuntimeSettings();
            }
            foreach ($store->listRecords('audit', null, 200) as $record) {
                $value = (array) ($record['value'] ?? []);
                if (in_array($value['action'] ?? '', self::WORKER_AUDIT_ACTIONS, true)) {
                    $state['audit'][] = ['action' => (string) $value['action'], 'at' => (int) (($value['at'] ?? $record['createdAt'] ?? 0) / 1000), 'details' => (array) ($value['details'] ?? [])];
                    if (count($state['audit']) >= 20) {
                        break;
                    }
                }
            }
        } catch (\Throwable $error) {
            $state['error'] = $error->getMessage();
        }
        return $state;
    }

    public static function pinterestState(): array
    {
        $redirect = self::oauthRedirectUri();
        $state = [
            'module_loaded' => class_exists('Agency\\Modules\\PinterestEngine\\PinterestConnectionResolver') && class_exists('Agency\\Modules\\PinterestEngine\\PinterestAgentApiClient'),
            'connection_ok' => false, 'connection_error' => '', 'tenant' => '',
            'token_health' => null,
            'app_id' => (string) AgentSettingsStore::value('pinterest-agent', 'pinterest_app_id', ''),
            'redirect_uri' => $redirect,
            'redirect_https' => str_starts_with($redirect, 'https://'),
        ];
        if ($state['module_loaded']) {
            try {
                $connection = (new \Agency\Modules\PinterestEngine\PinterestConnectionResolver())->resolve(\Agency\Modules\PinterestEngine\PinterestPluginFactory::primaryProfile());
                $state['connection_ok'] = true;
                $state['tenant'] = $connection->tenantId;
            } catch (\Throwable $error) {
                $state['connection_error'] = $error->getMessage();
            }
        }
        $health = get_transient(self::TOKEN_TRANSIENT);
        $state['token_health'] = is_array($health) ? $health : null;
        return $state;
    }

    public static function generalState(): array
    {
        return [
            'schema_installed' => (string) get_option(AgentsSchemaInstaller::VERSION_OPTION, ''),
            'schema_expected' => AgentsSchemaInstaller::SCHEMA_VERSION,
            'key_source' => AgentSecretBox::source(),
        ];
    }

    public static function oauthRedirectUri(): string
    {
        return admin_url('admin-post.php?action=' . self::OAUTH_ACTION);
    }

    /** One OAuth state per user, valid 10 minutes, deleted on first use. */
    private static function oauthState(): string
    {
        $key = self::STATE_PREFIX . get_current_user_id();
        $state = get_transient($key);
        if (!is_string($state) || strlen($state) !== 64) {
            $state = bin2hex(random_bytes(32));
            set_transient($key, $state, 600);
        }
        return $state;
    }

    private static function pinterestClient(): object
    {
        if (!class_exists('Agency\\Modules\\PinterestEngine\\PinterestAgentApiClient')) {
            throw new \RuntimeException(__('The Pinterest agent module is not loaded on this site.', 'agency-agents'));
        }
        return new \Agency\Modules\PinterestEngine\PinterestAgentApiClient((new \Agency\Modules\PinterestEngine\PinterestConnectionResolver())->resolve(\Agency\Modules\PinterestEngine\PinterestPluginFactory::primaryProfile()));
    }

    // ---- Notices -------------------------------------------------------------------------------------------------

    /** @param list<array{path:string,message:string}> $errors */
    private static function notice(string $type, string $message, array $errors = [], array $links = []): void
    {
        $key = self::NOTICE_PREFIX . get_current_user_id();
        $notices = get_transient($key);
        $notices = is_array($notices) ? $notices : [];
        $notices[] = ['type' => $type, 'message' => $message, 'errors' => array_slice($errors, 0, 100), 'links' => $links];
        set_transient($key, $notices, 300);
    }

    private static function renderNotices(): void
    {
        $key = self::NOTICE_PREFIX . get_current_user_id();
        $notices = get_transient($key);
        delete_transient($key);
        foreach (is_array($notices) ? $notices : [] as $notice) {
            $type = in_array($notice['type'], ['success', 'error', 'warning', 'info'], true) ? $notice['type'] : 'info';
            echo '<div class="notice notice-' . esc_attr($type) . '" role="' . ($type === 'error' ? 'alert' : 'status') . '"><p>' . esc_html((string) $notice['message']) . '</p>';
            if (!empty($notice['errors'])) {
                echo '<ul class="aa-errors">';
                foreach ($notice['errors'] as $error) {
                    echo '<li><code>' . esc_html((string) ($error['path'] ?? '$')) . '</code>: ' . esc_html((string) ($error['message'] ?? '')) . '</li>';
                }
                echo '</ul>';
            }
            foreach ((array) $notice['links'] as $label => $url) {
                echo '<p><a class="button" href="' . esc_url((string) $url) . '">' . esc_html((string) $label) . '</a></p>';
            }
            echo '</div>';
        }
    }

    // ---- Request handlers ----------------------------------------------------------------------------------------

    private static function requireCapability(): void
    {
        if (!current_user_can(self::CAPABILITY)) {
            wp_die(esc_html__('You are not allowed to manage Agency Agents.', 'agency-agents'), '', ['response' => 403]);
        }
    }

    private static function redirect(string $page, string $tab = ''): void
    {
        $args = ['page' => $page];
        if ($tab !== '') {
            $args['tab'] = $tab;
        }
        wp_safe_redirect(add_query_arg($args, admin_url('admin.php')));
        exit;
    }

    public static function handlePost(): void
    {
        self::requireCapability();
        $intent = isset($_POST['intent']) ? sanitize_key(wp_unslash((string) $_POST['intent'])) : '';
        if (!isset(self::INTENTS[$intent])) {
            wp_die(esc_html__('Unknown request.', 'agency-agents'), '', ['response' => 400]);
        }
        check_admin_referer(self::nonceAction($intent), '_agency_nonce');
        $post = wp_unslash($_POST);
        [$page, $tab] = self::INTENTS[$intent];
        try {
            self::dispatch($intent, is_array($post) ? $post : []);
        } catch (AgentPackageValidationError $error) {
            self::notice('error', __('Nothing was imported or saved. Fix these problems and try again:', 'agency-agents'), $error->errors);
        } catch (\Throwable $error) {
            self::notice('error', $error->getMessage());
        }
        self::redirect($page, $tab);
    }

    private static function dispatch(string $intent, array $post): void
    {
        switch ($intent) {
            case 'save-email':
            case 'save-pinterest':
            case 'save-general':
                $channel = substr($intent, 5);
                $parsed = self::parseSettingsForm($post, $channel);
                $errors = AgentSettingsStore::save($parsed['input'], $parsed['clear']);
                if ($errors) {
                    $old = [];
                    foreach ($parsed['input'] as $name => $value) {
                        if ((AgentSettingsStore::fields()[$name]['type'] ?? '') !== 'secret') {
                            $old[$name] = $value;
                        }
                    }
                    set_transient(self::FORM_PREFIX . get_current_user_id(), ['errors' => $errors, 'old' => $old], 600);
                    self::notice('error', __('Nothing was saved. Fix the highlighted fields.', 'agency-agents'));
                    return;
                }
                if ($channel === 'pinterest') {
                    delete_transient(self::TOKEN_TRANSIENT);
                }
                self::notice('success', __('Settings saved.', 'agency-agents'));
                return;
            case 'generate-bridge-secret':
                $secret = bin2hex(random_bytes(32));
                $errors = AgentSettingsStore::save(['marketing-data.bridge_secret' => $secret]);
                if ($errors) {
                    self::notice('error', __('The bridge secret was not saved.', 'agency-agents'), $errors);
                    return;
                }
                // Shown once: only the last four characters are visible after this notice.
                self::notice('success', sprintf(__('New storefront bridge secret saved. Copy it to your storefront server now (it is not shown again): %s', 'agency-agents'), $secret));
                return;
            case 'check-dns':
                $from = (string) (self::identity()['fromAddress'] ?? '');
                if (EmailDomainAuthenticationCheck::domainOf($from) === '') {
                    self::notice('error', __('Save a valid from address before checking DNS.', 'agency-agents'));
                    return;
                }
                $result = EmailDomainAuthenticationCheck::check($from);
                set_transient(self::DNS_TRANSIENT, ['from' => $from, 'at' => time(), 'result' => $result], 600);
                $failed = array_keys(array_filter($result['checks'], static fn ($c) => !$c['pass']));
                self::notice($failed ? 'warning' : 'success', $failed ? sprintf(__('DNS checked for %1$s. Missing or invalid: %2$s.', 'agency-agents'), $result['domain'], strtoupper(implode(', ', $failed))) : sprintf(__('SPF, DKIM and DMARC found for %s.', 'agency-agents'), $result['domain']));
                return;
            case 'send-test-email':
                self::sendTestEmail();
                return;
            case 'check-token-health':
                try {
                    $result = self::pinterestClient()->tokenHealth();
                    // The agent returns {status: healthy|expiring_soon|static_token|refresh_failed|expired|missing, ...}.
                    $ok = in_array((string) ($result['status'] ?? ''), ['healthy', 'expiring_soon', 'static_token'], true) && empty($result['error']);
                    $detail = [];
                    foreach ($result as $key => $value) {
                        if (is_scalar($value) && !preg_match('/token|secret/i', (string) $key)) {
                            $detail[] = $key . ': ' . (is_bool($value) ? ($value ? 'yes' : 'no') : (string) $value);
                        }
                    }
                    $health = ['ok' => $ok, 'at' => time(), 'detail' => implode(' · ', array_slice($detail, 0, 8))];
                } catch (\Throwable $error) {
                    $health = ['ok' => false, 'at' => time(), 'detail' => $error->getMessage()];
                }
                set_transient(self::TOKEN_TRANSIENT, $health, 600);
                self::notice($health['ok'] ? 'success' : 'error', $health['ok'] ? __('Pinterest token is healthy.', 'agency-agents') : sprintf(__('Token health check failed: %s', 'agency-agents'), $health['detail']));
                return;
            case 'pinterest-oauth-code':
                self::installPinterestGrant(trim((string) ($post['code'] ?? '')));
                return;
            case 'run-heartbeat':
                $written = AgentSchedulerHealth::beat();
                self::notice('success', sprintf(__('Heartbeat recorded for %d agent(s).', 'agency-agents'), $written));
                return;
            case 'import-starter':
                $result = AgentPackageLibrary::importStarter(sanitize_text_field((string) ($post['id'] ?? '')), !empty($post['replace']));
                $package = AgentPackageLibrary::findPackage(sanitize_text_field((string) ($post['id'] ?? '')));
                self::importedNotice((string) ($package['channel'] ?? 'email'), $result);
                return;
            case 'upload-package':
                self::handleUpload($post);
                return;
            case 'save-raw':
                self::handleRawSave($post);
                return;
        }
    }

    private static function reviewLinks(string $channel): array
    {
        return $channel === 'whatsapp'
            ? [__('Review and publish on the WhatsApp page', 'agency-agents') => admin_url('admin.php?page=agency-whatsapp')]
            : [__('Review and publish in the email editor', 'agency-agents') => admin_url('admin.php?page=agency-email-marketing')];
    }

    private static function importedNotice(string $channel, array $result): void
    {
        self::notice('success', __('Imported as a draft. Nothing was published or sent — review the draft and publish it when ready.', 'agency-agents'), [], self::reviewLinks($channel));
    }

    private static function sendTestEmail(): void
    {
        $identity = self::identity();
        $user = wp_get_current_user();
        $to = (string) ($user->user_email ?? '');
        if (!filter_var((string) ($identity['fromAddress'] ?? ''), FILTER_VALIDATE_EMAIL) || !is_email($to)) {
            self::notice('error', __('Save a valid from address (and make sure your user profile has an email) before sending a test.', 'agency-agents'));
            return;
        }
        $payload = self::testEmailPayload($identity, $to);
        $ledger = 'Agency\\Modules\\MarketingData\\EmailMessageHistoryLedger';
        $result = null;
        if (class_exists($ledger) && method_exists($ledger, 'submitProviderEmail')) {
            try {
                $result = $ledger::submitProviderEmail($payload, 'setup_test_' . bin2hex(random_bytes(8)));
            } catch (\Throwable $error) {
                self::notice('error', sprintf(__('Resend did not accept the test email: %s', 'agency-agents'), $error->getMessage()));
                return;
            }
        }
        if (is_array($result)) {
            if (($result['status'] ?? '') === 'accepted') {
                self::notice('success', sprintf(__('Test email accepted by Resend (id %1$s) for %2$s.', 'agency-agents'), (string) $result['id'], $to));
            } else {
                self::notice('warning', sprintf(__('Resend is busy (HTTP %1$s). Try again%2$s.', 'agency-agents'), (string) ($result['http'] ?? ''), !empty($result['retry_after']) ? sprintf(__(' after %s seconds', 'agency-agents'), (string) $result['retry_after']) : ''));
            }
            return;
        }
        $headers = ['Content-Type: text/html; charset=UTF-8', 'From: ' . $payload['from']];
        if (!empty($payload['reply_to'])) {
            $headers[] = 'Reply-To: ' . $payload['reply_to'];
        }
        $sent = wp_mail($to, $payload['subject'], $payload['html'], $headers);
        self::notice($sent ? 'success' : 'error', $sent ? sprintf(__('No Resend key is saved, so the test went through wp_mail to %s. Check your inbox.', 'agency-agents'), $to) : __('wp_mail could not send the test email. Check the site SMTP settings.', 'agency-agents'));
    }

    private static function installPinterestGrant(string $code): void
    {
        $redirect = self::oauthRedirectUri();
        if (!str_starts_with($redirect, 'https://')) {
            self::notice('error', __('The authorization redirect URI must use HTTPS. Serve wp-admin over HTTPS and register that URI in your Pinterest app.', 'agency-agents'));
            return;
        }
        if ($code === '') {
            self::notice('error', __('Paste the authorization code from Pinterest.', 'agency-agents'));
            return;
        }
        self::pinterestClient()->installOAuthGrant($code, $redirect);
        delete_transient(self::TOKEN_TRANSIENT);
        self::notice('success', __('Pinterest authorized. The agent now holds the Pinterest tokens; this site never stores them.', 'agency-agents'));
    }

    public static function handlePinterestOAuth(): void
    {
        self::requireCapability();
        $key = self::STATE_PREFIX . get_current_user_id();
        $expected = get_transient($key);
        $state = isset($_GET['state']) ? sanitize_text_field(wp_unslash((string) $_GET['state'])) : '';
        if (!is_string($expected) || $expected === '' || !hash_equals($expected, $state)) {
            self::notice('error', __('The Pinterest authorization expired or did not start here. Press "Authorize with Pinterest" again.', 'agency-agents'));
            self::redirect(self::PAGE, 'pinterest');
        }
        delete_transient($key);
        try {
            if (isset($_GET['error'])) {
                throw new \RuntimeException(sprintf(__('Pinterest did not authorize: %s', 'agency-agents'), sanitize_text_field(wp_unslash((string) $_GET['error']))));
            }
            self::installPinterestGrant(isset($_GET['code']) ? sanitize_text_field(wp_unslash((string) $_GET['code'])) : '');
        } catch (\Throwable $error) {
            self::notice('error', $error->getMessage());
        }
        self::redirect(self::PAGE, 'pinterest');
    }

    private static function handleUpload(array $post): void
    {
        $channel = sanitize_key((string) ($post['channel'] ?? ''));
        if (!in_array($channel, AgentPackageLibrary::CHANNELS, true)) {
            throw new \InvalidArgumentException(__('Choose email or WhatsApp.', 'agency-agents'));
        }
        $file = $_FILES['package'] ?? null;
        if (!is_array($file) || (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || !is_uploaded_file((string) $file['tmp_name'])) {
            throw new \RuntimeException(__('Choose a .bundle.json file to upload.', 'agency-agents'));
        }
        $bytes = (int) filesize((string) $file['tmp_name']);
        if ($bytes > AgentPackageLibrary::MAX_BYTES[$channel]) {
            throw new \RuntimeException(sprintf(__('The file is larger than the %s MB limit.', 'agency-agents'), number_format_i18n(AgentPackageLibrary::MAX_BYTES[$channel] / 1000000, 1)));
        }
        $bundle = AgentPackageLibrary::decode((string) file_get_contents((string) $file['tmp_name']), $channel);
        $result = AgentPackageLibrary::importBundle($channel, $bundle, !empty($post['replace']), 'upload:' . sanitize_file_name((string) ($file['name'] ?? 'package')));
        self::importedNotice($channel, $result);
    }

    private static function handleRawSave(array $post): void
    {
        $channel = sanitize_key((string) ($post['channel'] ?? ''));
        if (!in_array($channel, AgentPackageLibrary::CHANNELS, true)) {
            throw new \InvalidArgumentException(__('Choose email or WhatsApp.', 'agency-agents'));
        }
        $raw = (string) ($post['json'] ?? '');
        $version = sanitize_text_field((string) ($post['version'] ?? ''));
        try {
            if (strlen($raw) > self::RAW_MAX_BYTES) {
                throw new AgentPackageValidationError([['path' => '$', 'message' => __('The JSON is larger than 5 MB.', 'agency-agents')]]);
            }
            $result = AgentPackageLibrary::saveRawDraft($channel, $raw, $version, !empty($post['replace']));
        } catch (AgentPackageValidationError $error) {
            if (strlen($raw) <= self::RAW_MAX_BYTES) {
                set_transient(self::RAW_PREFIX . get_current_user_id() . '_' . $channel, ['json' => $raw, 'errors' => $error->errors], 900);
            }
            throw $error;
        }
        delete_transient(self::RAW_PREFIX . get_current_user_id() . '_' . $channel);
        self::notice('success', __('Draft saved. Nothing was published — review and publish it when ready.', 'agency-agents'), [], self::reviewLinks($channel));
    }

    public static function handleDownload(): void
    {
        self::requireCapability();
        $channel = isset($_GET['channel']) ? sanitize_key(wp_unslash((string) $_GET['channel'])) : '';
        if (!in_array($channel, AgentPackageLibrary::CHANNELS, true)) {
            wp_die(esc_html__('Unknown channel.', 'agency-agents'), '', ['response' => 400]);
        }
        check_admin_referer(self::DOWNLOAD_ACTION . ':' . $channel);
        try {
            $draft = AgentPackageLibrary::currentDraft($channel);
        } catch (\Throwable $error) {
            wp_die(esc_html($error->getMessage()), '', ['response' => 409]);
        }
        nocache_headers();
        header('Content-Type: application/json; charset=utf-8');
        header('X-Content-Type-Options: nosniff');
        header('Content-Disposition: attachment; filename="agency-' . $channel . '-draft-' . gmdate('Ymd-His') . '.json"');
        echo $draft['json']; // phpcs:ignore WordPress.Security.EscapeOutput -- JSON attachment, not HTML
        exit;
    }

    // ---- Rendering helpers ---------------------------------------------------------------------------------------

    private static function styles(): void
    {
        echo '<style>.aa-wrap{max-width:1100px}.aa-checklist{list-style:none;margin:0 0 1em;padding:0}.aa-checklist li{padding:6px 0;border-bottom:1px solid #eee}.aa-badge{display:inline-block;min-width:64px;text-align:center;padding:1px 8px;border-radius:10px;font-size:12px;margin-right:8px;font-weight:600}.aa-pass{background:#d1fae5;color:#065f46}.aa-fail{background:#fee2e2;color:#991b1b}.aa-todo{background:#fef3c7;color:#92400e}.aa-detail{color:#50575e;margin-left:8px}.aa-help{display:block;color:#50575e;margin:2px 0 0 80px}.aa-field-error{color:#b32d2e;font-weight:600}.aa-card{background:#fff;border:1px solid #c3c4c7;padding:12px 16px;margin:16px 0}.aa-card h2{margin-top:0}.aa-wrap textarea.aa-json{width:100%;min-height:360px;font-family:monospace;font-size:12px}.aa-wrap code.aa-block{display:block;white-space:pre-wrap;padding:8px;margin:4px 0}.aa-inline{display:inline-block;margin-right:8px}</style>';
    }

    private static function statusLabel(string $status): string
    {
        return match ($status) {
            'pass' => __('Done', 'agency-agents'),
            'fail' => __('Problem', 'agency-agents'),
            default => __('To do', 'agency-agents'),
        };
    }

    private static function renderChecklist(array $items, string $title): void
    {
        $summary = self::summarize($items);
        echo '<div class="aa-card"><h2>' . esc_html($title) . ' <span class="aa-badge aa-' . esc_attr($summary['status']) . '">' . esc_html(sprintf('%d/%d', $summary['pass'], $summary['total'])) . '</span></h2><ul class="aa-checklist">';
        foreach ($items as $item) {
            echo '<li><span class="aa-badge aa-' . esc_attr($item['status']) . '">' . esc_html(self::statusLabel($item['status'])) . '</span>' . esc_html($item['label']);
            if ($item['detail'] !== '') {
                echo '<span class="aa-detail">' . esc_html($item['detail']) . '</span>';
            }
            if ($item['help'] !== '') {
                echo '<span class="aa-help">' . esc_html($item['help']) . '</span>';
            }
            echo '</li>';
        }
        echo '</ul></div>';
    }

    private static function formOpen(string $intent, bool $multipart = false, string $class = ''): void
    {
        echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '"' . ($multipart ? ' enctype="multipart/form-data"' : '') . ($class !== '' ? ' class="' . esc_attr($class) . '"' : '') . '>';
        echo '<input type="hidden" name="action" value="' . esc_attr(self::ACTION) . '"><input type="hidden" name="intent" value="' . esc_attr($intent) . '">';
        wp_nonce_field(self::nonceAction($intent), '_agency_nonce');
    }

    private static function fieldId(string $name): string
    {
        return 'aa-' . preg_replace('/[^a-z0-9]+/', '-', strtolower($name));
    }

    private static function renderSettingsForm(string $channel, string $legend): void
    {
        $formState = get_transient(self::FORM_PREFIX . get_current_user_id());
        if (is_array($formState)) {
            delete_transient(self::FORM_PREFIX . get_current_user_id());
        }
        $errors = (array) ($formState['errors'] ?? []);
        $old = (array) ($formState['old'] ?? []);
        $fields = AgentSettingsStore::fields();
        self::formOpen('save-' . $channel, false, 'aa-card');
        echo '<fieldset><legend><h2>' . esc_html($legend) . '</h2></legend><table class="form-table" role="presentation"><tbody>';
        foreach (AgentSettingsStore::channelFields($channel) as $name) {
            self::renderField($name, $fields[$name], $errors[$name] ?? null, $old);
        }
        echo '</tbody></table></fieldset>';
        submit_button(__('Save settings', 'agency-agents'));
        echo '</form>';
    }

    private static function renderField(string $name, array $field, ?string $error, array $old): void
    {
        $id = self::fieldId($name);
        $input = 'settings[' . $name . ']';
        [$module, $key] = explode('.', $name, 2);
        $value = array_key_exists($name, $old) ? $old[$name] : AgentSettingsStore::displayValue($name);
        $describedBy = trim(($error !== null ? $id . '-error ' : '') . (!empty($field['help']) ? $id . '-help' : ''));
        $aria = ($describedBy !== '' ? ' aria-describedby="' . esc_attr($describedBy) . '"' : '') . ($error !== null ? ' aria-invalid="true"' : '');
        echo '<tr><th scope="row"><label for="' . esc_attr($id) . '">' . esc_html((string) $field['label']) . '</label></th><td>';
        switch ($field['type']) {
            case 'bool':
                echo '<input type="hidden" name="' . esc_attr($input) . '" value="0"><input type="checkbox" id="' . esc_attr($id) . '" name="' . esc_attr($input) . '" value="1"' . checked((bool) $value, true, false) . $aria . '>';
                break;
            case 'int':
                echo '<input type="number" class="small-text" id="' . esc_attr($id) . '" name="' . esc_attr($input) . '" value="' . esc_attr((string) $value) . '"' . (isset($field['min']) ? ' min="' . (int) $field['min'] . '"' : '') . (isset($field['max']) ? ' max="' . (int) $field['max'] . '"' : '') . $aria . '>';
                break;
            case 'enum':
                echo '<select id="' . esc_attr($id) . '" name="' . esc_attr($input) . '"' . $aria . '>';
                foreach ((array) $field['options'] as $option => $label) {
                    echo '<option value="' . esc_attr((string) $option) . '"' . selected((string) $value, (string) $option, false) . '>' . esc_html((string) $label) . '</option>';
                }
                echo '</select>';
                break;
            case 'time':
                echo '<input type="time" id="' . esc_attr($id) . '" name="' . esc_attr($input) . '" value="' . esc_attr((string) $value) . '"' . $aria . '>';
                break;
            case 'timezone':
                $tz = (string) ($value ?: (function_exists('wp_timezone_string') ? wp_timezone_string() : 'UTC'));
                if (function_exists('wp_timezone_choice')) {
                    echo '<select id="' . esc_attr($id) . '" name="' . esc_attr($input) . '"' . $aria . '>' . wp_timezone_choice($tz, get_user_locale()) . '</select>'; // phpcs:ignore -- core-escaped options
                } else {
                    echo '<input type="text" class="regular-text" id="' . esc_attr($id) . '" name="' . esc_attr($input) . '" value="' . esc_attr($tz) . '"' . $aria . '>';
                }
                break;
            case 'text':
                echo '<textarea class="large-text" rows="3" id="' . esc_attr($id) . '" name="' . esc_attr($input) . '"' . $aria . '>' . esc_textarea((string) $value) . '</textarea>';
                break;
            case 'secret':
                $status = AgentSettingsStore::secretStatus($module, $key);
                echo '<p id="' . esc_attr($id) . '-status"><strong>' . esc_html(self::secretStatusLabel($status)) . '</strong></p>';
                echo '<input type="password" class="regular-text" id="' . esc_attr($id) . '" name="' . esc_attr($input) . '" value="" autocomplete="new-password" spellcheck="false" placeholder="' . esc_attr($status['state'] === 'set' ? __('Leave blank to keep the saved value', 'agency-agents') : __('Paste the value', 'agency-agents')) . '" aria-describedby="' . esc_attr(trim($id . '-status ' . $describedBy)) . '"' . ($error !== null ? ' aria-invalid="true"' : '') . '>';
                if ($status['state'] === 'set' || $status['state'] === 'unreadable') {
                    echo ' <label><input type="checkbox" name="clear[]" value="' . esc_attr($name) . '"> ' . esc_html__('Clear', 'agency-agents') . '</label>';
                }
                break;
            case 'readonly':
                $fallback = AgentSettingsStore::fallback($module, $key, null);
                $shown = $fallback === null || $fallback === '' ? __('Not set', 'agency-agents') : (is_bool($fallback) ? ($fallback ? __('On', 'agency-agents') : __('Off', 'agency-agents')) : (string) $fallback);
                echo '<output id="' . esc_attr($id) . '"' . $aria . '>' . esc_html($shown) . '</output>';
                break;
            default:
                $type = $field['type'] === 'email' ? 'email' : ($field['type'] === 'url' ? 'url' : 'text');
                echo '<input type="' . esc_attr($type) . '" class="regular-text" id="' . esc_attr($id) . '" name="' . esc_attr($input) . '" value="' . esc_attr((string) $value) . '"' . $aria . '>';
        }
        if ($error !== null) {
            echo '<p class="aa-field-error" id="' . esc_attr($id) . '-error">' . esc_html($error) . '</p>';
        }
        if (!empty($field['help'])) {
            echo '<p class="description" id="' . esc_attr($id) . '-help">' . esc_html((string) $field['help']) . '</p>';
        }
        echo '</td></tr>';
    }

    private static function when(?int $timestamp): string
    {
        return $timestamp ? wp_date('Y-m-d H:i:s T', $timestamp) : '—';
    }

    // ---- Setup page ----------------------------------------------------------------------------------------------

    public static function renderSetupPage(): void
    {
        self::requireCapability();
        $tab = isset($_GET['tab']) ? sanitize_key(wp_unslash((string) $_GET['tab'])) : 'email';
        $tab = in_array($tab, self::STEPS, true) ? $tab : 'email';
        $email = self::emailState();
        $whatsapp = self::whatsappState();
        $pinterest = self::pinterestState();
        $scheduler = AgentSchedulerHealth::status();
        $general = self::generalState();
        $lists = [
            'email' => self::emailChecklist($email),
            'whatsapp' => self::whatsappChecklist($whatsapp),
            'pinterest' => self::pinterestChecklist($pinterest),
            'scheduler' => self::schedulerChecklist($scheduler),
            'general' => self::generalChecklist($general),
        ];
        $titles = ['email' => __('Email', 'agency-agents'), 'whatsapp' => __('WhatsApp', 'agency-agents'), 'pinterest' => __('Pinterest', 'agency-agents'), 'scheduler' => __('Scheduler', 'agency-agents'), 'general' => __('General', 'agency-agents')];
        echo '<div class="wrap aa-wrap"><h1>' . esc_html__('Agency Agents setup', 'agency-agents') . '</h1>';
        self::styles();
        self::renderNotices();
        echo '<table class="widefat striped" style="max-width:640px"><caption class="screen-reader-text">' . esc_html__('Setup summary', 'agency-agents') . '</caption><thead><tr><th scope="col">' . esc_html__('Channel', 'agency-agents') . '</th><th scope="col">' . esc_html__('Status', 'agency-agents') . '</th><th scope="col">' . esc_html__('Done', 'agency-agents') . '</th></tr></thead><tbody>';
        foreach ($lists as $step => $items) {
            $s = self::summarize($items);
            echo '<tr><th scope="row"><a href="' . esc_url(add_query_arg(['page' => self::PAGE, 'tab' => $step], admin_url('admin.php'))) . '">' . esc_html($titles[$step]) . '</a></th><td><span class="aa-badge aa-' . esc_attr($s['status']) . '">' . esc_html($s['status'] === 'pass' ? __('Ready', 'agency-agents') : self::statusLabel($s['status'])) . '</span></td><td>' . esc_html(sprintf('%d/%d', $s['pass'], $s['total'])) . '</td></tr>';
        }
        echo '</tbody></table>';
        echo '<nav class="nav-tab-wrapper" aria-label="' . esc_attr__('Setup steps', 'agency-agents') . '">';
        foreach ($titles as $step => $title) {
            echo '<a class="nav-tab' . ($step === $tab ? ' nav-tab-active" aria-current="page' : '') . '" href="' . esc_url(add_query_arg(['page' => self::PAGE, 'tab' => $step], admin_url('admin.php'))) . '">' . esc_html($title) . '</a>';
        }
        echo '</nav>';
        self::renderChecklist($lists[$tab], sprintf(__('%s checklist', 'agency-agents'), $titles[$tab]));
        match ($tab) {
            'email' => self::renderEmailStep($email),
            'whatsapp' => self::renderWhatsAppStep($whatsapp),
            'pinterest' => self::renderPinterestStep($pinterest),
            'scheduler' => self::renderSchedulerStep($scheduler),
            'general' => self::renderGeneralStep($general),
        };
        echo '</div>';
    }

    private static function renderEmailStep(array $state): void
    {
        echo '<div class="aa-card"><h2>' . esc_html__('Resend webhook', 'agency-agents') . '</h2><p>' . esc_html__('In Resend → Webhooks, add this endpoint for delivered, bounced, complained, opened and clicked events, then paste its signing secret below:', 'agency-agents') . '</p><p><code>' . esc_html((string) $state['webhook_url']) . '</code></p></div>';
        self::renderSettingsForm('email', __('Email settings', 'agency-agents'));
        echo '<div class="aa-card"><h2>' . esc_html__('Domain authentication (SPF, DKIM, DMARC)', 'agency-agents') . '</h2>';
        $dns = $state['dns'];
        if (is_array($dns) && $dns['domain'] !== '') {
            echo '<p>' . esc_html(sprintf(__('Checked %1$s at %2$s.', 'agency-agents'), $dns['domain'], self::when((int) $state['dns_checked_at']))) . '</p><table class="widefat striped"><thead><tr><th scope="col">' . esc_html__('Record', 'agency-agents') . '</th><th scope="col">' . esc_html__('Result', 'agency-agents') . '</th><th scope="col">' . esc_html__('Host', 'agency-agents') . '</th><th scope="col">' . esc_html__('Value found / what to do', 'agency-agents') . '</th></tr></thead><tbody>';
            foreach ($dns['checks'] as $key => $check) {
                echo '<tr><th scope="row">' . esc_html(strtoupper((string) $key)) . '</th><td><span class="aa-badge aa-' . ($check['pass'] ? 'pass' : 'fail') . '">' . esc_html($check['pass'] ? __('Pass', 'agency-agents') : __('Fail', 'agency-agents')) . '</span></td><td><code>' . esc_html($check['host']) . '</code></td><td>' . ($check['record'] !== '' ? '<code>' . esc_html($check['record']) . '</code>' : '') . (!$check['pass'] ? '<p>' . esc_html($check['help']) . '</p>' : '') . '</td></tr>';
            }
            echo '</tbody></table>';
        } else {
            echo '<p>' . esc_html__('Not checked yet (results are kept for 10 minutes).', 'agency-agents') . '</p>';
        }
        self::formOpen('check-dns');
        submit_button(__('Check DNS', 'agency-agents'), 'secondary', 'submit', false);
        echo '</form></div>';
        $user = wp_get_current_user();
        echo '<div class="aa-card"><h2>' . esc_html__('Send a test email', 'agency-agents') . '</h2><p>' . esc_html(sprintf(__('Sends one test message to %s using the sender identity above (Resend when a key is saved, otherwise wp_mail).', 'agency-agents'), (string) ($user->user_email ?? ''))) . '</p>';
        echo '<div class="aa-card"><h2>' . esc_html__('Headless storefront bridge', 'agency-agents') . '</h2><p>' . esc_html__('A headless storefront server can send signed events, back-in-stock requests and product views. It signs the raw JSON body with HMAC-SHA256 and sends the hex digest in the X-Agency-Email-Signature header. Endpoints:', 'agency-agents') . '</p><p><code>' . esc_html(rest_url('agency-marketing/v1/events')) . '</code> <code>' . esc_html(rest_url('agency-marketing/v1/notify-me')) . '</code> <code>' . esc_html(rest_url('agency-marketing/v1/product-view')) . '</code></p><p>' . esc_html(self::secretStatusLabel(AgentSettingsStore::secretStatus('marketing-data', 'bridge_secret'))) . '</p>';
        self::formOpen('generate-bridge-secret');
        submit_button(__('Generate bridge secret', 'agency-agents'), 'secondary', 'submit', false);
        echo '</form></div>';
        self::formOpen('send-test-email');
        submit_button(__('Send test email', 'agency-agents'), 'secondary', 'submit', false);
        echo '</form><p><a href="' . esc_url(admin_url('admin.php?page=agency-email-marketing')) . '">' . esc_html__('Open the email editor', 'agency-agents') . '</a> · <a href="' . esc_url(add_query_arg('page', self::PACKAGES_PAGE, admin_url('admin.php'))) . '">' . esc_html__('Import a package', 'agency-agents') . '</a></p></div>';
    }

    private static function renderWhatsAppStep(array $state): void
    {
        echo '<div class="aa-card"><h2>' . esc_html__('WhatsApp connection', 'agency-agents') . '</h2>';
        if (!$state['module_loaded']) {
            echo '<p>' . esc_html__('The WhatsApp automation module is not active on this site.', 'agency-agents') . '</p></div>';
            return;
        }
        if (!empty($state['reconnect_required'])) {
            echo '<div class="notice notice-error inline" role="alert"><p><strong>' . esc_html__('Reconnect required', 'agency-agents') . '</strong> — ' . esc_html__('saved credentials can no longer be decrypted. Re-enter the token and app secret on the WhatsApp page.', 'agency-agents') . '</p></div>';
        }
        $c = $state['connection'];
        $yes = static fn ($v) => $v ? __('Yes', 'agency-agents') : __('No', 'agency-agents');
        echo '<table class="widefat striped" style="max-width:640px"><tbody>';
        foreach ([
            __('Saved', 'agency-agents') => $yes((bool) $c),
            __('Phone number', 'agency-agents') => (string) ($c['phone_label'] ?? '') ?: '—',
            __('Credentials verified', 'agency-agents') => $yes(!empty($c['verified'])),
            __('Webhook subscribed', 'agency-agents') => $yes(!empty($c['subscribed'])),
            __('Callback verified', 'agency-agents') => $yes(!empty($c['webhook_verified'])),
            __('Chatbot active', 'agency-agents') => $yes(!empty($c['active'])),
            __('Published workflow', 'agency-agents') => !empty($state['published']) ? (string) ($state['published_id'] ?? '') : __('None', 'agency-agents'),
        ] as $label => $value) {
            echo '<tr><th scope="row">' . esc_html($label) . '</th><td>' . esc_html($value) . '</td></tr>';
        }
        echo '</tbody></table><p>' . esc_html__('Callback URL for your Meta app:', 'agency-agents') . ' <code>' . esc_html(rest_url('agency-whatsapp/v1/webhook')) . '</code></p>';
        echo '<p><a class="button button-primary" href="' . esc_url(admin_url('admin.php?page=agency-whatsapp')) . '">' . esc_html__('Enter or update WhatsApp credentials', 'agency-agents') . '</a></p>';
        if (!empty($state['error'])) {
            echo '<p class="aa-field-error">' . esc_html((string) $state['error']) . '</p>';
        }
        echo '</div>';
        if (is_array($state['runtime'])) {
            echo '<div class="aa-card"><h2>' . esc_html__('Runtime settings', 'agency-agents') . '</h2><table class="widefat striped" style="max-width:800px"><tbody>';
            foreach ($state['runtime'] as $key => $value) {
                $shown = is_bool($value) ? $yes($value) : (is_scalar($value) ? (string) $value : (string) wp_json_encode($value));
                echo '<tr><th scope="row">' . esc_html((string) $key) . '</th><td>' . esc_html(mb_strimwidth($shown, 0, 200, '…')) . '</td></tr>';
            }
            echo '</tbody></table><p class="description">' . esc_html__('Change these on the WhatsApp page.', 'agency-agents') . '</p></div>';
        }
        echo '<div class="aa-card"><h2>' . esc_html__('Worker recoveries (last 20)', 'agency-agents') . '</h2>';
        if (!$state['audit']) {
            echo '<p>' . esc_html__('No expired or recovered worker leases recorded.', 'agency-agents') . '</p>';
        } else {
            echo '<table class="widefat striped"><thead><tr><th scope="col">' . esc_html__('When', 'agency-agents') . '</th><th scope="col">' . esc_html__('Event', 'agency-agents') . '</th><th scope="col">' . esc_html__('Details', 'agency-agents') . '</th></tr></thead><tbody>';
            foreach ($state['audit'] as $row) {
                echo '<tr><td>' . esc_html(self::when($row['at'])) . '</td><td>' . esc_html($row['action']) . '</td><td><code>' . esc_html(mb_strimwidth((string) wp_json_encode($row['details']), 0, 300, '…')) . '</code></td></tr>';
            }
            echo '</tbody></table>';
        }
        echo '</div>';
    }

    private static function renderPinterestStep(array $state): void
    {
        self::renderSettingsForm('pinterest', __('Pinterest agent settings', 'agency-agents'));
        echo '<div class="aa-card"><h2>' . esc_html__('Authorize Pinterest', 'agency-agents') . '</h2><p>' . esc_html__('Register this redirect URI in your Pinterest app (developers.pinterest.com → your app → Redirect URIs):', 'agency-agents') . '</p><p><code>' . esc_html($state['redirect_uri']) . '</code></p>';
        if (!$state['redirect_https']) {
            echo '<p class="aa-field-error">' . esc_html__('This URI is not HTTPS, so Pinterest will refuse it. Serve wp-admin over HTTPS, or ask your agency to authorize on your behalf.', 'agency-agents') . '</p>';
        } elseif ($state['app_id'] === '') {
            echo '<p>' . esc_html__('Save your Pinterest app ID above to enable authorization.', 'agency-agents') . '</p>';
        } else {
            echo '<p><a class="button button-primary" href="' . esc_url(self::pinterestAuthorizeUrl($state['app_id'], $state['redirect_uri'], self::oauthState())) . '">' . esc_html__('Authorize with Pinterest', 'agency-agents') . '</a></p>';
        }
        echo '<details><summary>' . esc_html__('Paste an authorization code instead', 'agency-agents') . '</summary><p>' . esc_html__('Use this when Pinterest redirected to a different registered URI. The code must have been issued for the redirect URI shown above.', 'agency-agents') . '</p>';
        self::formOpen('pinterest-oauth-code');
        echo '<p><label for="aa-pinterest-code">' . esc_html__('Authorization code', 'agency-agents') . '</label><br><input type="text" class="regular-text" id="aa-pinterest-code" name="code" autocomplete="off" spellcheck="false" required></p>';
        submit_button(__('Install authorization', 'agency-agents'), 'secondary', 'submit', false);
        echo '</form></details></div>';
        echo '<div class="aa-card"><h2>' . esc_html__('Token health', 'agency-agents') . '</h2>';
        if (is_array($state['token_health'])) {
            echo '<p><span class="aa-badge aa-' . ($state['token_health']['ok'] ? 'pass' : 'fail') . '">' . esc_html($state['token_health']['ok'] ? __('Healthy', 'agency-agents') : __('Problem', 'agency-agents')) . '</span>' . esc_html((string) $state['token_health']['detail']) . ' <span class="aa-detail">' . esc_html(self::when((int) $state['token_health']['at'])) . '</span></p>';
        }
        self::formOpen('check-token-health');
        submit_button(__('Check token health', 'agency-agents'), 'secondary', 'submit', false);
        echo '</form></div>';
    }

    private static function renderSchedulerStep(array $status): void
    {
        $yes = static fn ($v) => $v ? __('Yes', 'agency-agents') : __('No', 'agency-agents');
        echo '<div class="aa-card"><h2>' . esc_html__('Scheduler status', 'agency-agents') . '</h2><table class="widefat striped" style="max-width:800px"><tbody>';
        $rows = [
            __('Runner', 'agency-agents') => $status['runner'] === 'action-scheduler' ? 'Action Scheduler' : 'WP-Cron',
            __('WP-Cron disabled (real cron)', 'agency-agents') => $yes(!empty($status['wp_cron_disabled'])),
            __('Last heartbeat', 'agency-agents') => self::when($status['last_heartbeat'] ? (int) $status['last_heartbeat'] : null) . ' — ' . ($status['heartbeat_ok'] ? __('ok', 'agency-agents') : __('stale', 'agency-agents')),
            __('Overdue email jobs', 'agency-agents') => $status['overdue_email_jobs'] === null ? '—' : (string) $status['overdue_email_jobs'],
            __('Failed email jobs (24 h)', 'agency-agents') => $status['failed_email_jobs_24h'] === null ? '—' : (string) $status['failed_email_jobs_24h'],
        ];
        $pull = $status['pinterest_pull'];
        $rows[__('Pinterest last pull', 'agency-agents')] = is_array($pull) ? self::when((int) ($pull['at'] ?? 0)) . sprintf(' — %d', (int) ($pull['pulled'] ?? 0)) . (!empty($pull['error']) ? ' — ' . (string) $pull['error'] : '') : '—';
        foreach ($rows as $label => $value) {
            echo '<tr><th scope="row">' . esc_html($label) . '</th><td>' . esc_html($value) . '</td></tr>';
        }
        echo '</tbody></table><h3>' . esc_html__('Next runs', 'agency-agents') . '</h3><table class="widefat striped" style="max-width:800px"><tbody>';
        foreach ($status['next_runs'] as $hook => $next) {
            echo '<tr><th scope="row"><code>' . esc_html((string) $hook) . '</code></th><td>' . esc_html($next ? self::when((int) $next) : __('Not scheduled', 'agency-agents')) . '</td></tr>';
        }
        echo '</tbody></table>';
        self::formOpen('run-heartbeat');
        submit_button(__('Run heartbeat now', 'agency-agents'), 'secondary', 'submit', false);
        echo '</form></div><div class="aa-card"><h2>' . esc_html__('Use a real cron (recommended)', 'agency-agents') . '</h2>';
        foreach (AgentSchedulerHealth::cronInstructions() as $label => $code) {
            echo '<p><strong>' . esc_html((string) $label) . '</strong></p><code class="aa-block">' . esc_html((string) $code) . '</code>';
        }
        echo '</div>';
    }

    private static function renderGeneralStep(array $state): void
    {
        self::renderSettingsForm('general', __('General settings', 'agency-agents'));
        echo '<div class="aa-card"><h2>' . esc_html__('Encryption and database', 'agency-agents') . '</h2><p>' . esc_html($state['key_source'] === 'constant' ? __('Secrets are encrypted with AGENCY_AGENTS_ENCRYPTION_KEY from wp-config.php or the environment.', 'agency-agents') : __('Secrets are encrypted with a random key stored in this site\'s database.', 'agency-agents')) . '</p><p>' . esc_html__('For stronger protection, add a key outside the database (base64 of 32 random bytes, for example from "openssl rand -base64 32"):', 'agency-agents') . '</p><code class="aa-block">define(\'AGENCY_AGENTS_ENCRYPTION_KEY\', \'&lt;base64 key&gt;\');</code><p>' . esc_html__('Values saved earlier keep working after you add it; re-save secrets to move them to the new key.', 'agency-agents') . '</p>';
        echo '<p>' . esc_html(sprintf(__('Database schema: installed %1$s, this version expects %2$s.', 'agency-agents'), $state['schema_installed'] !== '' ? $state['schema_installed'] : '—', $state['schema_expected'])) . '</p></div>';
    }

    // ---- Packages page -------------------------------------------------------------------------------------------

    /** @return array{available:bool, exists:bool, draft:?array, error:string} */
    private static function channelDraft(string $channel): array
    {
        try {
            $draft = AgentPackageLibrary::currentDraft($channel);
            $decoded = json_decode($draft['json'], true);
            $exists = $channel === 'email' ? (!empty($decoded['flows']) || !empty($decoded['base']['workflows'])) : !empty($decoded);
            return ['available' => true, 'exists' => $exists, 'draft' => $draft, 'error' => ''];
        } catch (\Throwable $error) {
            return ['available' => false, 'exists' => false, 'draft' => null, 'error' => $error->getMessage()];
        }
    }

    public static function renderPackagesPage(): void
    {
        self::requireCapability();
        $drafts = [];
        foreach (AgentPackageLibrary::CHANNELS as $channel) {
            $drafts[$channel] = self::channelDraft($channel);
        }
        $names = ['email' => __('Email', 'agency-agents'), 'whatsapp' => __('WhatsApp', 'agency-agents')];
        echo '<div class="wrap aa-wrap"><h1>' . esc_html__('Agent packages', 'agency-agents') . '</h1>';
        self::styles();
        self::renderNotices();
        echo '<p>' . esc_html__('Importing a package or saving JSON only creates a draft. Nothing is published or sent until you review and publish it in the channel editor.', 'agency-agents') . '</p>';

        echo '<div class="aa-card"><h2>' . esc_html__('Starter and sample packages', 'agency-agents') . '</h2>';
        $packages = AgentPackageLibrary::listPackages();
        if (!$packages) {
            echo '<p>' . esc_html__('No packages found. Put *.bundle.json files in agent-packages/email or agent-packages/whatsapp, or upload one below.', 'agency-agents') . '</p>';
        } else {
            echo '<table class="widefat striped"><thead><tr><th scope="col">' . esc_html__('Package', 'agency-agents') . '</th><th scope="col">' . esc_html__('Channel', 'agency-agents') . '</th><th scope="col">' . esc_html__('Source', 'agency-agents') . '</th><th scope="col">' . esc_html__('Size', 'agency-agents') . '</th><th scope="col">' . esc_html__('Details', 'agency-agents') . '</th><th scope="col">' . esc_html__('Import', 'agency-agents') . '</th></tr></thead><tbody>';
            foreach ($packages as $package) {
                $meta = $package['meta'];
                $details = array_filter([
                    isset($meta['tenant']) && is_scalar($meta['tenant']) ? sprintf(__('Tenant: %s', 'agency-agents'), (string) $meta['tenant']) : null,
                    isset($meta['package_revision']) && is_scalar($meta['package_revision']) ? sprintf(__('Revision: %s', 'agency-agents'), mb_strimwidth((string) $meta['package_revision'], 0, 24, '…')) : null,
                    isset($meta['generated_at']) && is_scalar($meta['generated_at']) ? sprintf(__('Generated: %s', 'agency-agents'), (string) $meta['generated_at']) : null,
                    isset($meta['workflows']) ? sprintf($package['channel'] === 'email' ? __('Workflows: %d', 'agency-agents') : __('Nodes: %d', 'agency-agents'), (int) $meta['workflows']) : null,
                ]);
                echo '<tr><th scope="row">' . esc_html($package['label']) . '</th><td>' . esc_html($names[$package['channel']] ?? $package['channel']) . '</td><td>' . esc_html($package['source'] === 'starter' ? __('Starter', 'agency-agents') : __('Sample', 'agency-agents')) . '</td><td>' . esc_html(size_format($package['bytes'])) . '</td><td>' . esc_html(implode(' · ', $details));
                if ($package['public']) {
                    echo '<p class="aa-field-error">' . esc_html__('Warning: this folder is inside the public web root, so anyone can download this file. Move agent-packages outside the web root or set AGENCY_AGENTS_PACKAGES_DIR.', 'agency-agents') . '</p>';
                }
                if ($package['error']) {
                    echo '<p class="aa-field-error">' . esc_html($package['error']) . '</p>';
                }
                echo '</td><td>';
                if (!$package['error'] && $drafts[$package['channel']]['available']) {
                    $replaceId = 'aa-replace-' . $package['id'];
                    self::formOpen('import-starter');
                    echo '<input type="hidden" name="id" value="' . esc_attr($package['id']) . '">';
                    if ($drafts[$package['channel']]['exists']) {
                        echo '<p><label for="' . esc_attr($replaceId) . '"><input type="checkbox" id="' . esc_attr($replaceId) . '" name="replace" value="1" required> ' . esc_html__('Replace my current draft', 'agency-agents') . '</label></p>';
                    }
                    submit_button(__('Import as draft', 'agency-agents'), 'secondary', 'submit', false, ['aria-label' => sprintf(__('Import %s as draft', 'agency-agents'), $package['label'])]);
                    echo '</form>';
                } elseif (!$drafts[$package['channel']]['available']) {
                    echo esc_html($drafts[$package['channel']]['error']);
                }
                echo '</td></tr>';
            }
            echo '</tbody></table>';
        }
        echo '</div>';

        self::formOpen('upload-package', true, 'aa-card');
        echo '<fieldset><legend><h2>' . esc_html__('Upload a package', 'agency-agents') . '</h2></legend><p><label for="aa-upload-file">' . esc_html__('Package file (.bundle.json)', 'agency-agents') . '</label><br><input type="file" id="aa-upload-file" name="package" accept=".json,application/json" required></p><p><label for="aa-upload-channel">' . esc_html__('Channel', 'agency-agents') . '</label><br><select id="aa-upload-channel" name="channel">';
        foreach ($names as $channel => $name) {
            echo '<option value="' . esc_attr($channel) . '">' . esc_html(sprintf('%s (%s)', $name, size_format(AgentPackageLibrary::MAX_BYTES[$channel]))) . '</option>';
        }
        echo '</select></p><p><label for="aa-upload-replace"><input type="checkbox" id="aa-upload-replace" name="replace" value="1"> ' . esc_html__('Replace my current draft if one exists', 'agency-agents') . '</label></p></fieldset>';
        submit_button(__('Upload and import as draft', 'agency-agents'), 'secondary', 'submit', false);
        echo '</form>';

        foreach (AgentPackageLibrary::CHANNELS as $channel) {
            self::renderRawEditor($channel, $names[$channel], $drafts[$channel]);
        }
        echo '</div>';
    }

    private static function renderRawEditor(string $channel, string $name, array $state): void
    {
        echo '<div class="aa-card"><h2>' . esc_html(sprintf(__('%s draft JSON', 'agency-agents'), $name)) . '</h2>';
        if (!$state['available']) {
            echo '<p>' . esc_html($state['error']) . '</p></div>';
            return;
        }
        $key = self::RAW_PREFIX . get_current_user_id() . '_' . $channel;
        $kept = get_transient($key);
        if (is_array($kept)) {
            delete_transient($key);
        }
        $draft = $state['draft'];
        $id = 'aa-raw-' . $channel;
        if (is_array($kept) && !empty($kept['errors'])) {
            echo '<div class="notice notice-error inline" role="alert"><p>' . esc_html__('Not saved. Your edited text is kept below. Problems:', 'agency-agents') . '</p><ul class="aa-errors">';
            foreach ($kept['errors'] as $error) {
                echo '<li><code>' . esc_html((string) ($error['path'] ?? '$')) . '</code>: ' . esc_html((string) ($error['message'] ?? '')) . '</li>';
            }
            echo '</ul></div>';
        }
        echo '<p>' . esc_html($channel === 'email' ? __('Edit the email editor document (agency-email-editor/v1), or paste a whole agency-email-bundle/v1 package to import it as a draft.', 'agency-agents') : __('Edit the WhatsApp runtime bundle.', 'agency-agents')) . ' <a href="' . esc_url(wp_nonce_url(add_query_arg(['action' => self::DOWNLOAD_ACTION, 'channel' => $channel], admin_url('admin-post.php')), self::DOWNLOAD_ACTION . ':' . $channel)) . '">' . esc_html__('Download draft JSON', 'agency-agents') . '</a></p>';
        self::formOpen('save-raw');
        echo '<input type="hidden" name="channel" value="' . esc_attr($channel) . '"><input type="hidden" name="version" value="' . esc_attr((string) $draft['version']) . '">';
        echo '<p><label for="' . esc_attr($id) . '">' . esc_html(sprintf(__('%s draft (JSON)', 'agency-agents'), $name)) . '</label></p><textarea class="aa-json" id="' . esc_attr($id) . '" name="json" spellcheck="false">' . esc_textarea(is_array($kept) ? (string) $kept['json'] : (string) $draft['json']) . '</textarea>';
        if ($channel === 'whatsapp' && $state['exists']) {
            echo '<p><label><input type="checkbox" name="replace" value="1"> ' . esc_html__('Replace my current draft', 'agency-agents') . '</label></p>';
        }
        submit_button(__('Save as draft', 'agency-agents'), 'primary', 'submit', false);
        echo '</form></div>';
    }
}
