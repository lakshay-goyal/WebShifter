<?php

declare(strict_types=1);

namespace Agency\Modules\WhatsAppEngine;

require_once __DIR__ . '/../../marketing-data/src/marketing-dashboard-permissions.php';
require_once __DIR__ . '/whatsapp-messaging-primitives.php';
require_once __DIR__ . '/whatsapp-conversation-and-message-orchestrator.php';

/** Adds an authoring surface (the one-time chatbot flow builder) to Tools -> WhatsApp Support. */
interface WhatsAppDashboardExtension
{
    public function enqueueAssets(string $hook): void;

    /** Render cards after the connection and runtime-settings cards. */
    public function renderSections(WhatsAppSupportDashboardController $dashboard, ?array $connection): void;

    /** Handle one posted intent; return false when the intent is not this extension's. */
    public function handleIntent(string $intent, array $form): bool;
}

/** Register and render WhatsApp connection setup, runtime settings, the conversation inbox and the approved-template campaign composer. */
final class WhatsAppSupportDashboardController
{

    /** @var list<\Closure(WhatsAppConversationOrchestrator): WhatsAppDashboardExtension> */
    private static array $extensionFactories = [];

    /** @var null|list<WhatsAppDashboardExtension> */
    private ?array $extensions = null;

    public function __construct(private readonly WhatsAppConversationOrchestrator $service)
    {
    }

    /** Called by an authoring module at load time; extensions are built lazily per request. */
    public static function registerDashboardExtension(callable $factory): void
    {
        self::$extensionFactories[] = \Closure::fromCallable($factory);
    }

    /** @return list<WhatsAppDashboardExtension> */
    private function dashboardExtensions(): array
    {
        return $this->extensions ??= array_values(array_filter(array_map(fn (\Closure $make) => $make($this->service), self::$extensionFactories), static fn ($e) => $e instanceof WhatsAppDashboardExtension));
    }

    public function registerWordPressHooks(): void
    {
        add_action('admin_menu', fn () => add_submenu_page((string) apply_filters('agency_agents_admin_menu_parent', 'tools.php'), 'WhatsApp Support', 'WhatsApp Support', \Agency\Modules\MarketingData\MarketingDashboardPermissions::getMarketingDashboardMenuCapability(), 'agency-whatsapp', [$this, 'renderMarketingDashboardPage']), 20);
        add_action('admin_enqueue_scripts', [$this, 'enqueueMarketingEditorAssets']);
        add_action('admin_post_agency_whatsapp', [$this, 'handleMarketingDashboardFormSubmission']);
        add_action('admin_post_agency_whatsapp_export', [$this, 'downloadWhatsAppConversationHistory']);
    }

    public function enqueueMarketingEditorAssets(string $hook): void
    {
        foreach ($this->dashboardExtensions() as $extension) {
            $extension->enqueueAssets($hook);
        }
    }

    public static function currentUserCanAccessMarketingDashboard(): bool
    {
        return \Agency\Modules\MarketingData\MarketingDashboardPermissions::currentUserCanAccessMarketingDashboard();
    }

    private function requireMarketingEditorAccess(): void
    {
        if (!self::currentUserCanAccessMarketingDashboard()) {
            wp_die('Administrator access required', '', ['response' => 403]);
        }
    }

    public function beginMarketingDashboardActionForm(string $intent, string $id = ''): void
    {
        echo '<form' . ($intent === 'save' ? ' id="agency-wa-save"' : '') . ' method="post" enctype="multipart/form-data" action="' . esc_url(admin_url('admin-post.php')) . '"><input type="hidden" name="action" value="agency_whatsapp"><input type="hidden" name="intent" value="' . esc_attr($intent) . '"><input type="hidden" name="conversationId" value="' . esc_attr($id) . '">';
        wp_nonce_field('agency_whatsapp');
    }

    public function renderMarketingDashboardInputField(string $key, string $title, string $value = '', string $type = 'text'): void
    {
        echo '<label style="display:block;margin:12px 0">' . esc_html($title) . '<input style="display:block;width:min(100%,520px)" type="' . esc_attr($type) . '" name="' . esc_attr($key) . '" value="' . esc_attr($value) . '" autocomplete="' . ($type === 'password' ? 'new-password' : 'off') . '"></label>';
    }

    public function handleMarketingDashboardFormSubmission(): void
    {
        $this->requireMarketingEditorAccess();
        check_admin_referer('agency_whatsapp');
        $form = wp_unslash($_POST);
        $intent = (string) ($form['intent'] ?? '');
        $id = (string) ($form['conversationId'] ?? '');
        $store = $this->service->store;
        if (in_array($intent, ['connection','verify','subscribe','disconnect','recover','runtime-settings','erase-all'], true)) {
            \Agency\Modules\MarketingData\MarketingDashboardPermissions::requireAdministratorAccess();
        }
        try {
            if ($intent === 'consent') {
                (new ApprovedWhatsAppTemplateCampaignManager($store))->recordWhatsAppMarketingConsent($id, ($form['optedIn'] ?? '') === 'yes', (string)($form['evidence'] ?? ''), (string)get_current_user_id());
            } elseif ($intent === 'review-campaign') {
                (new ApprovedWhatsAppTemplateCampaignManager($store))->createApprovedWhatsAppCampaignReview(['name' => (string)($form['templateName'] ?? ''),'language' => (string)($form['language'] ?? ''),'body' => preg_split('/\r?\n/', trim((string)($form['bodyParameters'] ?? '')), -1, PREG_SPLIT_NO_EMPTY),'header' => (string)($form['headerParameter'] ?? ''),'recipients' => preg_split('/\s+/', trim((string)($form['recipients'] ?? '')), -1, PREG_SPLIT_NO_EMPTY)], (string)get_current_user_id());
            } elseif ($intent === 'queue-campaign') {
                $this->service->queueReviewedWhatsAppTemplateCampaign((string)($form['reviewId'] ?? ''), (string)get_current_user_id());
            } elseif ($intent === 'pause-campaign') {
                $store->runWithExclusiveWorkerLock(function () use ($form, $store) {
                    $key = 'campaign:'.(string)($form['reviewId'] ?? '');
                    $campaign = $store->findRecordById($key);
                    if (!$campaign) {
                        throw new \RuntimeException('Campaign not found');
                    }$campaign['active'] = false;
                    $store->saveRecord($key, 'campaign', '', $campaign);
                });
            } elseif ($intent === 'connection') {
                if (($form['retentionConfirmed'] ?? '') !== 'yes') {
                    throw new \InvalidArgumentException('Confirm the retention period matches your privacy policy');
                } $old = $store->findRecordById('connection');
                $credentials = WhatsAppCloudApiClient::parseWhatsAppCloudApiCredentials($form, $old ? self::decryptSavedCredentialsOrNull($old) : null);
                $this->service->saveWhatsAppBusinessAccountConnection($credentials, (int) ($form['retentionDays'] ?? 0));
            } elseif ($intent === 'verify' || $intent === 'subscribe') {
                $store->runWithExclusiveWorkerLock(function () use ($intent, $store): void {
                    $connection = $store->findRecordById('connection');
                    if (!$connection) {
                        throw new \RuntimeException('Save the connection first');
                    } $c = WhatsAppCloudApiClient::decryptWhatsAppCloudApiCredentials($connection['credentials']);
                    if ($intent === 'verify') {
                        $connection['phoneLabel'] = WhatsAppCloudApiClient::verifyWhatsAppBusinessAccountCredentials($c);
                        $connection['verifiedAt'] = WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds();
                    } else {
                        if (empty($connection['verifiedAt'])) {
                            throw new \RuntimeException('Verify credentials first');
                        } $result = WhatsAppCloudApiClient::requestWhatsAppGraphApi($c, $c['wabaId'] . '/subscribed_apps', 'POST');
                        if (($result['success'] ?? false) !== true) {
                            throw new \RuntimeException('Meta did not confirm subscription');
                        } $connection['subscribedAt'] = WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds();
                    } $store->saveRecord('connection', 'connection', '', $connection);
                    $this->service->recordWhatsAppAuditEvent('connection.' . $intent);
                });
            } elseif ($intent === 'runtime-settings') {
                $this->service->saveWhatsAppRuntimeSettings($this->service->conversationResponder()
                    ? self::parseWhatsAppRuntimeSettingsForm($form)
                    : self::parseWhatsAppOptOutSettingsForm($form, $this->service->loadWhatsAppRuntimeSettings()));
            } elseif ($intent === 'activate' || $intent === 'pause') {
                $this->service->setWorkflowSendingEnabled($intent === 'activate');
            } elseif ($intent === 'disconnect') {
                $this->service->disconnectWhatsAppBusinessAccount();
            } elseif (in_array($intent, ['takeover', 'resolve', 'resume', 'reply'], true)) {
                $this->service->applyWhatsAppSupportInboxAction($id, $intent, (string) get_current_user_id(), (string) ($form['text'] ?? ''));
            } elseif ($intent === 'erase') {
                if (($form['eraseConfirmed'] ?? '') !== 'yes') {
                    throw new \InvalidArgumentException('Confirm conversation erasure');
                } $this->service->eraseStoredCustomerHistory($id);
                $id = '';
            } elseif ($intent === 'erase-all') {
                $erased = WhatsAppStoreDataErasure::eraseAllWhatsAppData((string) ($form['eraseAllConfirmation'] ?? ''));
                set_transient('agency_whatsapp_notice_' . get_current_user_id(), ['ok' => true, 'message' => sprintf('All WhatsApp data on this site was erased (%d table, %d saved settings and records). Connect again to start over.', $erased['tables'], $erased['options'])], 60);
                wp_safe_redirect(add_query_arg(['page' => 'agency-whatsapp'], admin_url('admin.php')));
                exit;
            } elseif ($intent === 'recover') {
                if (($form['recoveryConfirmed'] ?? '') !== 'yes') {
                    throw new \InvalidArgumentException('Confirm the old worker is stopped and uncertain sends were checked');
                } $this->service->recoverInterruptedWhatsAppWorker();
            } elseif (!$this->handleExtensionIntent($intent, $form)) {
                throw new \InvalidArgumentException('Unknown WhatsApp action');
            }
            set_transient('agency_whatsapp_notice_' . get_current_user_id(), ['ok' => true, 'message' => 'Saved. The dashboard shows the current stored state.'], 60);
        } catch (\Throwable $error) {
            set_transient('agency_whatsapp_notice_' . get_current_user_id(), ['ok' => false, 'message' => $error->getMessage()], 60);
        }
        if (str_contains((string) ($_SERVER['HTTP_ACCEPT'] ?? ''), 'application/json')) {
            $notice = get_transient('agency_whatsapp_notice_' . get_current_user_id());
            wp_send_json($notice, $notice['ok'] ? 200 : 400);
        }
        wp_safe_redirect(add_query_arg(array_filter(['page' => 'agency-whatsapp', 'conversation' => $id]), admin_url('admin.php')));
        exit;
    }

    private function handleExtensionIntent(string $intent, array $form): bool
    {
        foreach ($this->dashboardExtensions() as $extension) {
            if ($extension->handleIntent($intent, $form)) {
                return true;
            }
        }
        return false;
    }

    public function downloadWhatsAppConversationHistory(): void
    {
        $this->requireMarketingEditorAccess();
        check_admin_referer('agency_whatsapp_export');
        $id = sanitize_text_field(wp_unslash($_GET['conversationId'] ?? ''));
        $store = $this->service->store;
        $chat = $store->findRecordById($id);
        if (!$chat || !str_starts_with($id, 'conversation:')) {
            wp_die('Conversation not found', '', ['response' => 404]);
        }
        $result = ['conversation' => $chat, 'messages' => [], 'queries' => [], 'statuses' => [], 'interactions' => [], 'transitions' => []];
        foreach (['message' => 'messages', 'query' => 'queries', 'status' => 'statuses', 'interaction' => 'interactions', 'transition' => 'transitions'] as $kind => $key) {
            $offset = 0;
            do {
                $rows = $store->listRecords($kind, $id, 1000, $offset);
                foreach ($rows as $row) {
                    unset($row['value']['payload']);
                    $result[$key][] = $row['value'];
                } $offset += count($rows);
            } while (count($rows) === 1000);
        }
        nocache_headers();
        header('Content-Type: application/json');
        header('Content-Disposition: attachment; filename="whatsapp-conversation.json"');
        echo wp_json_encode($result, JSON_PRETTY_PRINT);
        exit;
    }

    /** A salt rotation makes saved credentials undecryptable: show "reconnect required" instead of a fatal. */
    public static function decryptSavedCredentialsOrNull(array $connection): ?array
    {
        try {
            return WhatsAppCloudApiClient::decryptWhatsAppCloudApiCredentials((string) ($connection['credentials'] ?? ''));
        } catch (\Throwable) {
            return null;
        }
    }

    /** Parse "09:00-18:00, 19:00-21:00" into [["09:00","18:00"],["19:00","21:00"]]; empty means closed. */
    public static function parseBusinessHoursRanges(string $text): array
    {
        $ranges = [];
        foreach (preg_split('/\s*,\s*/', trim($text), -1, PREG_SPLIT_NO_EMPTY) as $part) {
            if (!preg_match('/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/D', $part, $m)) {
                throw new \InvalidArgumentException('Write business hours like 09:00-18:00, 19:00-21:00');
            }
            $ranges[] = [str_pad($m[1], 5, '0', STR_PAD_LEFT), str_pad($m[2], 5, '0', STR_PAD_LEFT)];
        }
        return $ranges;
    }

    public static function formatBusinessHoursRanges(array $ranges): string
    {
        return implode(', ', array_map(static fn ($r) => $r[0] . '-' . $r[1], $ranges));
    }

    /** Build runtime settings from the dashboard form; the engine normalizer validates the result. */
    public static function parseWhatsAppRuntimeSettingsForm(array $form): array
    {
        $hours = null;
        if (($form['alwaysOpen'] ?? '') !== 'yes') {
            $weekly = [];
            foreach (WhatsAppMessagingPrimitives::WEEK_DAYS as $day) {
                $ranges = self::parseBusinessHoursRanges((string) ($form['hours_' . $day] ?? ''));
                if ($ranges) {
                    $weekly[$day] = $ranges;
                }
            }
            $hours = ['timezone' => trim((string) ($form['timezone'] ?? '')), 'weekly' => $weekly];
        }
        $keywords = array_values(array_filter(array_map('trim', explode(',', (string) ($form['startKeywords'] ?? ''))), 'strlen'));
        return WhatsAppMessagingPrimitives::normalizeWhatsAppRuntimeSettings([
            'business_hours' => $hours,
            'session_timeout_minutes' => (int) ($form['sessionTimeoutMinutes'] ?? 60),
            'stop_confirmation' => (string) ($form['stopConfirmation'] ?? ''),
            'start_keywords' => $keywords ?: ['start'],
            'order_lookup_enabled' => ($form['orderLookupEnabled'] ?? '') === 'yes',
            'store_name' => (string) ($form['storeName'] ?? ''),
        ]);
    }

    /** Engine-only sites edit just the STOP confirmation and START words; other stored settings are kept. */
    public static function parseWhatsAppOptOutSettingsForm(array $form, array $current): array
    {
        $keywords = array_values(array_filter(array_map('trim', explode(',', (string) ($form['startKeywords'] ?? ''))), 'strlen'));
        return WhatsAppMessagingPrimitives::normalizeWhatsAppRuntimeSettings(array_merge($current, [
            'stop_confirmation' => (string) ($form['stopConfirmation'] ?? ''),
            'start_keywords' => $keywords ?: ['start'],
        ]));
    }

    /** Administrator-only: erase every WhatsApp record, credential and setting on this site after a typed confirmation. */
    private function renderEraseAllWhatsAppDataCard(): void
    {
        echo '<section class="card" style="max-width:none"><h2>Erase all WhatsApp data</h2><details><summary>Remove every WhatsApp conversation, message, credential and setting from this site</summary><p>This disconnects WhatsApp, deletes all conversations, messages, consent records, chatbot workflows and saved credentials, and stops the WhatsApp jobs. Messages already delivered stay on customers\' phones. Email and marketing history are kept. This cannot be undone.</p>';
        $this->beginMarketingDashboardActionForm('erase-all');
        echo '<p><label>Type <code>' . esc_html(WhatsAppStoreDataErasure::CONFIRMATION) . '</code> to confirm <input name="eraseAllConfirmation" required autocomplete="off" pattern="' . esc_attr(WhatsAppStoreDataErasure::CONFIRMATION) . '"></label></p><button class="button button-link-delete">Erase all WhatsApp data</button></form></details></section>';
    }

    private function renderWhatsAppRuntimeSettingsCard(): void
    {
        $s = $this->service->loadWhatsAppRuntimeSettings();
        $hours = $s['business_hours'];
        if (!$this->service->conversationResponder()) {
            echo '<section class="card" style="max-width:none"><h2>Opt-out settings</h2><p>Customers who send STOP or UNSUBSCRIBE are suppressed until they send one of your START words.</p>';
            $this->beginMarketingDashboardActionForm('runtime-settings');
            echo '<label style="display:block;margin:12px 0">STOP confirmation (blank sends none)<textarea name="stopConfirmation" maxlength="1024" rows="2" style="display:block;width:min(100%,520px)">' . esc_textarea($s['stop_confirmation']) . '</textarea></label>';
            $this->renderMarketingDashboardInputField('startKeywords', 'Words that re-subscribe after STOP (comma separated)', implode(', ', $s['start_keywords']));
            echo '<button class="button button-primary">Save opt-out settings</button></form></section>';
            return;
        }
        $woo = function_exists('wc_get_order');
        $days = ['mon' => 'Monday', 'tue' => 'Tuesday', 'wed' => 'Wednesday', 'thu' => 'Thursday', 'fri' => 'Friday', 'sat' => 'Saturday', 'sun' => 'Sunday'];
        echo '<section class="card" style="max-width:none"><h2>Chatbot runtime settings</h2><p>Business hours decide when a hand-off goes to your after-hours message. Times use your timezone; leave a day empty when you are closed.</p>';
        $this->beginMarketingDashboardActionForm('runtime-settings');
        $this->renderMarketingDashboardInputField('timezone', 'Timezone (IANA, for example Asia/Kolkata)', $hours['timezone'] ?? (function_exists('wp_timezone_string') ? wp_timezone_string() : 'UTC'));
        echo '<p><label><input type="checkbox" name="alwaysOpen" value="yes"' . ($hours === null ? ' checked' : '') . '> Always open (no business hours)</label></p>';
        foreach ($days as $key => $label) {
            $this->renderMarketingDashboardInputField('hours_' . $key, $label . ' hours (for example 09:00-18:00, 19:00-21:00)', self::formatBusinessHoursRanges($hours['weekly'][$key] ?? []));
        }
        $this->renderMarketingDashboardInputField('sessionTimeoutMinutes', 'End an idle chat after (minutes, 0 = never, 5–1380)', (string) $s['session_timeout_minutes'], 'number');
        echo '<label style="display:block;margin:12px 0">STOP confirmation (blank uses the chatbot stop message)<textarea name="stopConfirmation" maxlength="1024" rows="2" style="display:block;width:min(100%,520px)">' . esc_textarea($s['stop_confirmation']) . '</textarea></label>';
        $this->renderMarketingDashboardInputField('startKeywords', 'Words that re-subscribe after STOP (comma separated)', implode(', ', $s['start_keywords']));
        $this->renderMarketingDashboardInputField('storeName', 'Store name used in messages', $s['store_name']);
        echo '<p><label><input type="checkbox" name="orderLookupEnabled" value="yes"' . ($s['order_lookup_enabled'] ? ' checked' : '') . (!$woo ? ' disabled' : '') . '> Let customers check an order by number (the number must match their WhatsApp phone or email on the order)</label>' . (!$woo ? '<br><small>WooCommerce is not active, so order lookups go to a person.</small>' : '') . '</p>';
        echo '<button class="button button-primary">Save runtime settings</button></form></section>';
    }

    public function renderMarketingDashboardPage(): void
    {
        $this->requireMarketingEditorAccess();
        $store = $this->service->store;
        $connection = $store->findRecordById('connection');
        $c = $connection ? self::decryptSavedCredentialsOrNull($connection) : null;
        $reconnectRequired = $connection && $c === null;
        $page = min(10000, absint($_GET['chatPage'] ?? 0));
        $messagePage = min(10000, absint($_GET['messagePage'] ?? 0));
        $conversations = $store->listRecords('conversation', null, 30, $page * 30);
        $id = sanitize_text_field(wp_unslash($_GET['conversation'] ?? ($conversations[0]['id'] ?? '')));
        $chat = $id && str_starts_with($id, 'conversation:') ? $store->findRecordById($id) : null;
        $notice = get_transient('agency_whatsapp_notice_' . get_current_user_id());
        delete_transient('agency_whatsapp_notice_' . get_current_user_id());
        echo '<div class="wrap" style="max-width:1440px"><h1>WhatsApp support</h1>';
        if ($notice) {
            echo '<div class="notice ' . ($notice['ok'] ? 'notice-success' : 'notice-error') . '"><p>' . esc_html($notice['message']) . '</p></div>';
        }
        if ($reconnectRequired) {
            echo '<div class="notice notice-error"><p><strong>Reconnect required:</strong> saved credentials can no longer be decrypted (WordPress salts changed). Re-enter the token and app secret below, then update the verify token in Meta and verify again. The chatbot cannot send until you reconnect.</p></div>';
        }
        if (current_user_can('manage_options')) {
            echo '<section class="card" style="max-width:none"><h2>Connect your WhatsApp Business account</h2><details' . (!$c ? ' open' : '') . '><summary>Manage your client-owned WhatsApp connection</summary><p>Use your own Meta app, registered Cloud API number and system-user token with WhatsApp management and messaging permissions. A personal WhatsApp login cannot connect here.</p>';
            $this->beginMarketingDashboardActionForm('connection');
            foreach (['appId' => 'Meta app ID', 'wabaId' => 'WhatsApp account ID', 'phoneId' => 'Phone-number ID', 'apiVersion' => 'Graph API version'] as $key => $label) {
                $this->renderMarketingDashboardInputField($key, $label, $c[$key] ?? ($key === 'apiVersion' ? 'v27.0' : ''));
            } $this->renderMarketingDashboardInputField('token', $c ? 'System-user token (blank keeps the saved token)' : 'System-user access token', '', 'password');
            $this->renderMarketingDashboardInputField('appSecret', $c ? 'Meta app secret (blank keeps the saved secret)' : 'Meta app secret', '', 'password');
            $this->renderMarketingDashboardInputField('retentionDays', 'History retention (days)', (string) ($connection['retentionDays'] ?? 90), 'number');
            echo '<p><label><input type="checkbox" name="retentionConfirmed" value="yes" required> This retention period matches our privacy policy.</label></p><button class="button button-primary">Save connection securely</button></form>';
            if ($c) {
                echo '<p>Token and app secret stay encrypted on the server. Saving credentials pauses the bot and resets checks.</p><p>Callback URL: <code>' . esc_html(rest_url('agency-whatsapp/v1/webhook')) . '</code></p><p>Webhook verify token: <code>' . esc_html($c['verifyToken']) . '</code></p><p>Set this callback and verify token in your dedicated Meta app, then subscribe to the messages webhook field.</p>';
                $this->beginMarketingDashboardActionForm('verify');
                echo '<button class="button">Verify credentials and number</button></form>';
                $this->beginMarketingDashboardActionForm('subscribe');
                echo '<button class="button">Subscribe app to account</button></form>';
                $this->beginMarketingDashboardActionForm('disconnect');
                echo '<button class="button">Disconnect and remove saved credentials</button></form><p>Credentials: ' . (!empty($connection['verifiedAt']) ? 'verified' : 'pending') . ' · Subscription: ' . (!empty($connection['subscribedAt']) ? 'confirmed' : 'pending') . ' · Callback: ' . (!empty($connection['webhookVerifiedAt']) ? 'verified' : 'pending') . '</p>';
            }
            echo '</details></section>';
            $this->renderWhatsAppRuntimeSettingsCard();
            $this->renderEraseAllWhatsAppDataCard();
        }
        $extensions = $this->dashboardExtensions();
        foreach ($extensions as $extension) {
            $extension->renderSections($this, $connection);
        }
        if (!$this->service->conversationResponder()) {
            echo '<section class="card" style="max-width:none"><h2>Sending</h2><p>Activate sending after the connection checks pass. Human replies and approved-template campaigns send only while active.</p>';
            $this->beginMarketingDashboardActionForm(!empty($connection['active']) ? 'pause' : 'activate');
            echo '<button class="button">' . (!empty($connection['active']) ? 'Pause sending' : 'Activate sending') . '</button></form><p>Sending: ' . (!empty($connection['active']) ? 'active' : 'paused') . '.</p></section>';
        }
        echo '<section class="card" style="max-width:none"><h2>Conversations and support queries</h2><p><a href="' . esc_url(admin_url('admin.php?page=agency-marketing')) . '">Customer history and button/path reports</a></p><p><a href="' . esc_url(add_query_arg(['page' => 'agency-whatsapp', 'chatPage' => max(0, $page - 1)], admin_url('admin.php'))) . '">Previous conversations</a> · <a href="' . esc_url(add_query_arg(['page' => 'agency-whatsapp', 'chatPage' => $page + 1], admin_url('admin.php'))) . '">Next conversations</a></p><ul>';
        foreach ($conversations as $row) {
            echo '<li><a href="' . esc_url(add_query_arg(['page' => 'agency-whatsapp', 'chatPage' => $page, 'conversation' => $row['id']], admin_url('admin.php'))) . '">' . esc_html($row['value']['contact']) . '</a> — ' . esc_html($row['value']['status']) . '</li>';
        } echo '</ul>';
        if ($chat) {
            echo '<h3>' . esc_html($chat['contact']) . '</h3><p>Status: ' . esc_html($chat['status']) . ' · Workflow: ' . esc_html($chat['revision']) . ' · Assignee: ' . esc_html($chat['assignedTo'] ?: 'unassigned') . '</p>';
            $this->beginMarketingDashboardActionForm('reply', $id);
            echo '<p><label>Human reply or resolution note<textarea name="text" rows="3" maxlength="4096" style="display:block;width:100%"></textarea></label></p><button class="button button-primary" name="intent" value="reply">Queue human reply</button> <button class="button" name="intent" value="takeover">Take over</button> <button class="button" name="intent" value="resolve">Resolve</button> <button class="button" name="intent" value="resume">Resume bot at main menu</button></form><ol>';
            foreach (array_reverse($store->listRecords('message', $id, 50, $messagePage * 50)) as $row) {
                $m = $row['value'];
                echo '<li><strong>' . esc_html($m['actor']) . '</strong> <time>' . esc_html(gmdate('c', (int) ($m['occurredAt'] / 1000))) . '</time><p style="white-space:pre-wrap;overflow-wrap:anywhere">' . esc_html($m['body']) . '</p><small>' . esc_html($m['status'] . (isset($m['error']) ? ' — ' . $m['error'] : '')) . '</small></li>';
            } echo '</ol><p>';
            foreach (['Newer messages' => max(0, $messagePage - 1), 'Older messages' => $messagePage + 1] as $label => $number) {
                echo '<a href="' . esc_url(add_query_arg(['page' => 'agency-whatsapp', 'conversation' => $id, 'messagePage' => $number], admin_url('admin.php'))) . '">' . esc_html($label) . '</a> ';
            } echo '</p><details><summary>Captured support queries (same page as messages)</summary><ul>';
            foreach ($store->listRecords('query', $id, 50, $messagePage * 50) as $row) {
                echo '<li>' . esc_html($row['value']['text'] . ' — ' . $row['value']['status']) . '</li>';
            } echo '</ul></details>';
            echo '<p><a href="' . esc_url(wp_nonce_url(add_query_arg(['action' => 'agency_whatsapp_export', 'conversationId' => $id], admin_url('admin-post.php')), 'agency_whatsapp_export')) . '">Export this conversation</a></p>';
            $this->beginMarketingDashboardActionForm('erase', $id);
            echo '<p><label><input type="checkbox" name="eraseConfirmed" value="yes" required> Erase this conversation and its stored history.</label></p><button class="button">Erase conversation</button></form>';
        } else {
            echo '<p>No conversations yet. New inbound messages appear after webhook setup.</p>';
        } echo '</section>';
        echo '<section class="card" style="max-width:none"><h2>WhatsApp marketing campaigns</h2><p>Use an approved Meta text template and recorded WhatsApp marketing consent. Review the rendered message before queuing. Up to 100 existing contacts per campaign; provider charges apply.</p>';
        $this->beginMarketingDashboardActionForm('consent');
        echo '<label>Conversation ID <input name="conversationId" required></label><p><label>Consent evidence <textarea name="evidence" required maxlength="1000"></textarea></label></p><label><input type="checkbox" name="optedIn" value="yes"> Customer explicitly opted into WhatsApp marketing</label> <button class="button">Save consent record</button></form>';
        $this->beginMarketingDashboardActionForm('review-campaign');
        echo '<label>Approved template name <input name="templateName" required></label> <label>Language <input name="language" value="en_US" required></label><p><label>Message values, one per line in template order <textarea name="bodyParameters" placeholder="First value&#10;Second value"></textarea></label></p><label>Header text parameter (optional) <input name="headerParameter"></label><p><label>Recipient conversation IDs (one per line) <textarea name="recipients" required></textarea></label></p><button class="button">Review approved campaign</button></form>';
        foreach ($store->listRecords('campaign-review', null, 10) as $row) {
            $r = $row['value'];
            echo '<details><summary>'.esc_html($r['template']['name'].' · '.count($r['recipients']).' recipients').'</summary><pre style="white-space:pre-wrap">'.esc_html($r['body']).'</pre><p>Recipients: '.esc_html(implode(', ', $r['recipients'])).'</p>';
            $this->beginMarketingDashboardActionForm('queue-campaign');
            echo '<input type="hidden" name="reviewId" value="'.esc_attr($r['id']).'"><button class="button">Confirm and queue this reviewed campaign</button></form></details>';
        }
        foreach ($store->listRecords('campaign', null, 20) as $row) {
            $c = $row['value'];
            echo '<p>'.esc_html($c['template']['name'].' · '.($c['active'] ? 'queued/active' : 'paused')).'</p>';
            $this->beginMarketingDashboardActionForm('pause-campaign');
            echo '<input type="hidden" name="reviewId" value="'.esc_attr($c['id']).'"><button class="button">Pause remaining sends</button></form>';
        }echo '</section>';
        if ($store->findRecordById('lock')) {
            echo '<section class="card"><h2>Worker recovery</h2>';
            $this->beginMarketingDashboardActionForm('recover');
            echo '<p><label><input type="checkbox" name="recoveryConfirmed" value="yes" required> The previous worker is stopped and uncertain sends were checked in Meta.</label></p><button class="button">Hold uncertain sends and release lock</button></form></section>';
        }
        echo '</div>';
    }
}
