<?php

declare(strict_types=1);

namespace Agency\Modules\MarketingData;

require_once __DIR__ . '/marketing-dashboard-permissions.php';
require_once __DIR__ . '/customer-marketing-report-queries.php';
/** Render customer history/report screens and handle permission-checked exports, linking, retention and deletion. */
final class MarketingHistoryDashboardController
{

    public function registerWordPressHooks(): void
    {
        add_action('admin_menu', fn () => add_submenu_page((string) apply_filters('agency_agents_admin_menu_parent', 'tools.php'), 'Customer Marketing History', 'Marketing History', MarketingDashboardPermissions::getMarketingDashboardMenuCapability(), 'agency-marketing', [$this,'renderMarketingDashboardPage']), 20);
        add_action('admin_post_agency_marketing', [$this,'handleMarketingDashboardFormSubmission']);
        add_action('admin_post_agency_marketing_export', [$this,'downloadFilteredMarketingHistory']);
    }

    private function beginMarketingDashboardActionForm(string $intent): void
    {
        echo '<form method="post" action="'.esc_url(admin_url('admin-post.php')).'"><input type="hidden" name="action" value="agency_marketing"><input type="hidden" name="intent" value="'.esc_attr($intent).'">';
        wp_nonce_field('agency_marketing');
    }

    public function handleMarketingDashboardFormSubmission(): void
    {
        MarketingDashboardPermissions::requireMarketingDashboardAccess();
        check_admin_referer('agency_marketing');
        $f = wp_unslash($_POST);
        $intent = (string)($f['intent'] ?? '');
        $store = new MarketingHistoryRecordRepository();
        try {
            if (in_array($intent, ['grant','revoke','settings'], true)) {
                MarketingDashboardPermissions::requireAdministratorAccess();
                if ($intent === 'settings') {
                    $days = (int)($f['retentionDays'] ?? 0);
                    if ($days < 1 || $days > 3650) {
                        throw new \InvalidArgumentException('Choose 1–3650 days');
                    }$store->saveRecord('settings', 'settings', '', ['retentionDays' => $days]);
                } else {
                    $user = get_user_by('id', absint($f['userId'] ?? 0));
                    if (!$user) {
                        throw new \InvalidArgumentException('User not found');
                    }if ($intent === 'grant') {
                        $user->add_cap('manage_agency_marketing');
                    } else {
                        $user->remove_cap('manage_agency_marketing');
                    }
                }
            } elseif ($intent === 'erase-incoming') {
                $key = (string)($f['incomingId'] ?? '');
                $m = $store->findRecordById($key);
                if (!str_starts_with($key, 'incoming:') || !$m || ($f['confirmed'] ?? '') !== 'yes') {
                    throw new \InvalidArgumentException('Confirm query erasure');
                }$store->saveRecord('erased-incoming:'.hash('sha256', $m['id']), 'tombstone', '', ['at' => EmailMessageHistoryLedger::getCurrentTimeInMilliseconds()]);
                $store->deleteRecordById($key);
            } elseif ($intent === 'link-incoming') {
                $key = (string)($f['incomingId'] ?? '');
                $m = $store->findRecordById($key);
                $customer = (string)($f['customerId'] ?? '');
                if (!str_starts_with($key, 'incoming:') || !$m || ($f['verified'] ?? '') !== 'yes' || !ctype_digit($customer) || !get_user_by('id', (int)$customer)) {
                    throw new \InvalidArgumentException('Verify sender and customer identity first');
                }$m['customerId'] = $customer;
                $m['linkMethod'] = 'staff_verified';
                $m['linkedBy'] = get_current_user_id();
                $store->saveRecord($key, 'incoming', $customer, $m);
            } elseif ($intent === 'retry-incoming') {
                $key = (string)($f['incomingId'] ?? '');
                $m = $store->findRecordById($key);
                if (!str_starts_with($key, 'incoming:') || !$m) {
                    throw new \InvalidArgumentException('Incoming message not found');
                }$m['status'] = 'pending';
                $m['attempts'] = 0;
                $store->saveRecord($key, 'incoming', $m['customerId'] ?? '', $m);
            } elseif ($intent === 'link' || $intent === 'unlink') {
                $id = (string)($f['conversationId'] ?? '');
                $customer = (string)($f['customerId'] ?? '');
                if (!preg_match('/^conversation:[a-f0-9]{64}$/D', $id) || !class_exists('Agency\\Modules\\WhatsAppEngine\\WhatsAppConversationRecordRepository') || !(new \Agency\Modules\WhatsAppEngine\WhatsAppConversationRecordRepository())->findRecordById($id)) {
                    throw new \InvalidArgumentException('Conversation not found');
                }
                if ($intent === 'unlink') {
                    $store->deleteRecordById($id);
                } else {
                    if (($f['verified'] ?? '') !== 'yes' || !ctype_digit($customer) || !get_user_by('id', (int)$customer)) {
                        throw new \InvalidArgumentException('Verify the customer account first');
                    }$store->saveRecord($id, 'link', $customer, ['conversationId' => $id,'customerId' => $customer,'method' => 'staff_verified','at' => EmailMessageHistoryLedger::getCurrentTimeInMilliseconds(),'actor' => get_current_user_id()]);
                }
            } elseif ($intent === 'erase') {
                if (($f['confirmed'] ?? '') !== 'yes' || !ctype_digit((string)($f['customerId'] ?? ''))) {
                    throw new \InvalidArgumentException('Confirm customer erasure');
                }(new EmailMessageHistoryLedger())->eraseCustomerEmailHistory((string)$f['customerId']);
            } elseif ($intent === 'suppress' || $intent === 'unsuppress') {
                // Owner suppression (Shopify parity): suppressing cancels the customer's pending scheduled steps.
                $customer = trim((string)($f['customer'] ?? ''));
                $done = $intent === 'suppress' ? EmailCustomerSignals::suppress($customer, 'owner') : EmailCustomerSignals::unsuppress($customer);
                if (!$done) {
                    throw new \InvalidArgumentException('Enter a customer user ID or email address');
                }
                $saved = $intent === 'suppress' ? 'Customer suppressed; pending email steps cancelled.' : 'Local suppression removed; marketing opt-in is still required.';
            } else {
                throw new \InvalidArgumentException('Unknown action');
            }
            set_transient('agency_marketing_notice_'.get_current_user_id(), $saved ?? 'Saved.', 60);
        } catch (\Throwable $e) {
            set_transient('agency_marketing_notice_'.get_current_user_id(), $e->getMessage(), 60);
        }
        wp_safe_redirect(admin_url('tools.php?page=agency-marketing'));
        exit;
    }

    public function downloadFilteredMarketingHistory(): void
    {
        MarketingDashboardPermissions::requireMarketingDashboardAccess();
        check_admin_referer('agency_marketing_export');
        $f = CustomerMarketingReportQueries::parseMarketingHistoryFilters(wp_unslash($_GET));
        $r = new CustomerMarketingReportQueries();
        $store = $r->store;
        nocache_headers();
        header('Content-Type: application/x-ndjson');
        header('Content-Disposition: attachment; filename="marketing-history.ndjson"');
        for ($offset = 0;;$offset += 100) {
            $rows = $r->listRecordedEmailsForReport($f, $offset, 100);
            foreach ($rows as $m) {
                echo wp_json_encode(['type' => 'message','value' => $m + EmailMessageHistoryLedger::calculateObservedEmailEngagementTimes($m)])."\n";
                for ($p = 0;;$p += 1000) {
                    $events = $store->listRecords('event', $m['id'], 1000, $p);
                    foreach ($events as $e) {
                        echo wp_json_encode(['type' => 'event','messageId' => $m['id'],'value' => $e['value']])."\n";
                    }if (count($events) < 1000) {
                        break;
                    }
                }
            }if (count($rows) < 100) {
                break;
            }
        }for ($p = 0;;$p += 1000) {
            $batch = $r->listIncomingEmailQueriesForReport($f, $p, 1000);
            foreach ($batch as $incoming) {
                echo wp_json_encode(['type' => 'incoming','value' => $incoming['value']])."\n";
            }if (count($batch) < 1000) {
                break;
            }
        }exit;
    }

    private static function formatMarketingTimestamp(?int $at): string
    {
        return $at ? CustomerMarketingReportQueries::formatInSiteTimezone((int)($at / 1000), 'Y-m-d H:i') : '—';
    }

    private static function formatElapsedEmailEngagementTime(?float $seconds): string
    {
        return $seconds === null ? 'Unknown' : floor($seconds / 3600).'h '.floor(fmod($seconds, 3600) / 60).'m';
    }

    public function renderMarketingDashboardPage(): void
    {
        MarketingDashboardPermissions::requireMarketingDashboardAccess();
        $input = wp_unslash($_GET);
        try {
            $f = CustomerMarketingReportQueries::parseMarketingHistoryFilters($input);
        } catch (\Throwable) {
            $f = CustomerMarketingReportQueries::parseMarketingHistoryFilters([]);
        }
        $r = new CustomerMarketingReportQueries();
        $rows = $r->listRecordedEmailsForReport($f, $f['page'] * 50);
        $campaigns = $r->summarizeEmailWorkflowEngagement($f);
        $wa = $r->summarizeWhatsAppSelectionsAndPaths($f);
        $store = $r->store;
        echo '<div class="wrap"><h1>Customer marketing history</h1><p>Email engagement and WhatsApp selections. Dates use the site timezone ('.esc_html(CustomerMarketingReportQueries::siteTimezone()->getName()).'). Opens/clicks are observed events and may include automated activity.</p>';
        $notice = get_transient('agency_marketing_notice_'.get_current_user_id());
        delete_transient('agency_marketing_notice_'.get_current_user_id());
        if ($notice) {
            echo '<p role="status">'.esc_html($notice).'</p>';
        }
        echo '<form method="get"><input type="hidden" name="page" value="agency-marketing"><label>From <input type="date" name="from" value="'.esc_attr(CustomerMarketingReportQueries::formatInSiteTimezone((int)($f['from'] / 1000), 'Y-m-d')).'"></label> <label>To <input type="date" name="to" value="'.esc_attr(CustomerMarketingReportQueries::formatInSiteTimezone((int)($f['to'] / 1000), 'Y-m-d')).'"></label> <label>Customer user ID <input name="customer" value="'.esc_attr($f['customer']).'"></label> <label>Workflow ID <input name="workflow" value="'.esc_attr($f['workflow']).'"></label> <button class="button">Filter</button></form>';
        if (!(string)EmailMessageHistoryLedger::readMarketingSetting('webhook_secret', '')) {
            echo '<p role="status">Email event collection needs a Resend webhook signing secret and provider setup. SMTP history remains available.</p>';
        }
        $params = ['action' => 'agency_marketing_export','from' => CustomerMarketingReportQueries::formatInSiteTimezone((int)($f['from'] / 1000), 'Y-m-d'),'to' => CustomerMarketingReportQueries::formatInSiteTimezone((int)($f['to'] / 1000), 'Y-m-d'),'customer' => $f['customer'],'workflow' => $f['workflow']];
        echo '<p><a href="'.esc_url(wp_nonce_url(add_query_arg($params, admin_url('admin-post.php')), 'agency_marketing_export')).'">Export all matching messages and events</a></p>';
        echo '<h2>Email customer history</h2><div style="overflow-x:auto"><table class="widefat striped"><caption>50 messages per page</caption><thead><tr>';
        foreach (['Customer','Workflow / template','Subject / status','Sent','First observed open','Without observed open','Clicks'] as $h) {
            echo '<th scope="col">'.esc_html($h).'</th>';
        }echo '</tr></thead><tbody>';
        foreach ($rows as $m) {
            $metrics = EmailMessageHistoryLedger::calculateObservedEmailEngagementTimes($m);
            $customerUrl = add_query_arg(['page' => 'agency-marketing','customer' => $m['customerId']], admin_url('tools.php'));
            $detail = add_query_arg(['page' => 'agency-marketing','message' => $m['id']], admin_url('tools.php'));
            echo '<tr><td><a href="'.esc_url($customerUrl).'">'.esc_html($m['customerId']).'</a><br>'.esc_html($m['to']).'</td><td>'.esc_html($m['workflowId'].' / '.$m['templateId']).'</td><td><a href="'.esc_url($detail).'">'.esc_html($m['subject']).'</a><br>'.esc_html($m['status']).'</td><td>'.esc_html(self::formatMarketingTimestamp($m['sentAt'])).'</td><td>'.esc_html(self::formatMarketingTimestamp($m['firstOpenedAt'])).'<br>'.esc_html(self::formatElapsedEmailEngagementTime($metrics['firstObservedOpenSeconds'])).'</td><td>'.esc_html($metrics['noObservedOpenSeconds'] === null ? '—' : 'No observed open after '.self::formatElapsedEmailEngagementTime($metrics['noObservedOpenSeconds'])).'<br>Tracking: '.esc_html($m['tracking']).'</td><td>'.esc_html((string)$m['clicks']).'</td></tr>';
        }
        echo '</tbody></table></div><p>';
        foreach (['Previous' => max(0, $f['page'] - 1),'Next' => $f['page'] + 1] as $label => $page) {
            echo '<a href="'.esc_url(add_query_arg(array_merge($input, ['historyPage' => $page]), admin_url('tools.php'))).'">'.esc_html($label).'</a> ';
        }echo '</p><p>Reading duration is unavailable in ordinary email clients. No observed open does not prove an email is unread.</p>';
        $id = (string)($input['message'] ?? '');
        $m = preg_match('/^[a-f0-9]{64}$/D', $id) ? $store->findRecordById('email:'.$id) : null;
        if ($m) {
            echo '<details open><summary>'.esc_html($m['subject']).' — retained message and timeline</summary><p>Customer: '.esc_html($m['customerId']).' · Revision: '.esc_html($m['revision']).'</p><pre style="white-space:pre-wrap">'.esc_html($m['text'] ?: wp_strip_all_tags($m['html'] ?? '')).'</pre><ol>';
            $eventPage = max(0, (int)($input['eventPage'] ?? 0));
            foreach ($store->listRecords('event', $id, 50, $eventPage * 50) as $e) {
                echo '<li>'.esc_html(self::formatMarketingTimestamp($e['value']['at']).' · '.$e['value']['type'].' · '.$e['value']['link']).'</li>';
            }echo '</ol><p><a href="'.esc_url(add_query_arg(array_merge($input, ['eventPage' => max(0, $eventPage - 1)]), admin_url('tools.php'))).'">Newer events</a> · <a href="'.esc_url(add_query_arg(array_merge($input, ['eventPage' => $eventPage + 1]), admin_url('tools.php'))).'">Older events</a></p></details>';
        }
        echo '<h2>Incoming email queries</h2><p>Requires a Resend receiving domain. Sender addresses are unverified identities and do not authenticate a customer.</p>';
        foreach ($r->listIncomingEmailQueriesForReport($f, $f['page'] * 50) as $row) {
            $m = $row['value'];
            echo '<details><summary>'.esc_html($m['from'].' · '.$m['subject'].' · '.$m['status']).'</summary><p>'.esc_html(self::formatMarketingTimestamp($m['at'])).'</p><pre style="white-space:pre-wrap">'.esc_html($m['text'] ?: wp_strip_all_tags($m['html'] ?? '')).'</pre>';
            if (!empty($m['bodyTruncated'])) {
                echo '<p>Body exceeds the retained size limit.</p>';
            }foreach ($m['attachments'] as $a) {
                echo '<p>'.esc_html($a['filename'].' ('.$a['content_type'].')').'</p>';
            }$this->beginMarketingDashboardActionForm('retry-incoming');
            echo '<input type="hidden" name="incomingId" value="'.esc_attr($row['id']).'"><button class="button">Retry content retrieval</button></form>';
            $this->beginMarketingDashboardActionForm('link-incoming');
            echo '<input type="hidden" name="incomingId" value="'.esc_attr($row['id']).'"><label>Customer user ID <input name="customerId" required></label><label><input type="checkbox" name="verified" value="yes" required> I verified the sender’s customer identity.</label><button class="button">Associate query with customer</button></form>';
            $this->beginMarketingDashboardActionForm('erase-incoming');
            echo '<input type="hidden" name="incomingId" value="'.esc_attr($row['id']).'"><label><input type="checkbox" name="confirmed" value="yes" required> Erase this incoming query</label><button class="button">Erase query</button></form></details>';
        }
        echo '<p>Uses the history page controls; incoming queries remain separate until customer identity is verified.</p>';
        echo '<h2>Campaign performance</h2><p>Counts describe messages created in the selected range. Opened/clicked counts are unique messages with observed activity across their retained lifetime.</p><table class="widefat"><thead><tr>';
        foreach (['Workflow','Messages','Sent','Delivered','Observed opens','Observed clicks','Bounces','Complaints'] as $h) {
            echo '<th>'.esc_html($h).'</th>';
        }echo '</tr></thead><tbody>';
        foreach ($campaigns as $c) {
            echo '<tr>';
            foreach (['workflow','total','sent','delivered','opened','clicked','bounced','complained'] as $k) {
                echo '<td>'.esc_html((string)$c[$k]).'</td>';
            }echo '</tr>';
        }echo '</tbody></table>';
        echo '<h2>WhatsApp buttons and paths</h2><p>Uses the date and customer filters; the workflow filter applies to email only. Earlier selections may be unavailable.</p><table class="widefat"><thead><tr><th>Source step</th><th>Option</th><th>Accepted</th><th>Selections</th></tr></thead><tbody>';
        foreach ($wa['buttons'] as $b) {
            echo '<tr><td>'.esc_html($b['node']).'</td><td>'.esc_html($b['label'].' ('.$b['option_id'].')').'</td><td>'.esc_html((string)$b['accepted']).'</td><td>'.esc_html((string)$b['count']).'</td></tr>';
        }echo '</tbody></table><ul>';
        foreach ($wa['paths'] as $p) {
            echo '<li>'.esc_html(($p['source'] ?: 'Start').' → '.$p['destination'].': '.$p['count']).'</li>';
        }echo '</ul>';
        foreach ($store->listRecords('link', $f['customer'] ?: null, 50, $f['page'] * 50) as $link) {
            $l = $link['value'];
            echo '<p><a href="'.esc_url(add_query_arg(['page' => 'agency-whatsapp','conversation' => $l['conversationId']], admin_url('tools.php'))).'">'.esc_html($l['conversationId']).'</a> → <a href="'.esc_url(add_query_arg(['page' => 'agency-marketing','customer' => $l['customerId']], admin_url('tools.php'))).'">Customer '.esc_html($l['customerId']).'</a> ('.esc_html($l['method']).')</p>';
        }
        $this->beginMarketingDashboardActionForm('link');
        echo '<label>Conversation ID <input name="conversationId" required></label> <label>Customer user ID <input name="customerId"></label><p><label><input type="checkbox" name="verified" value="yes"> I verified this WhatsApp contact owns this customer account.</label></p><button class="button" name="intent" value="link">Link customer</button> <button class="button" name="intent" value="unlink">Unlink</button></form>';
        if (current_user_can('manage_options')) {
            $settings = $store->findRecordById('settings');
            echo '<h2>Access and retention</h2>';
            $this->beginMarketingDashboardActionForm('grant');
            echo '<label>Staff user ID <input name="userId" required></label> <button class="button" name="intent" value="grant">Grant marketing access</button> <button class="button" name="intent" value="revoke">Revoke access</button></form>';
            $this->beginMarketingDashboardActionForm('settings');
            echo '<label>Email history retention (days) <input type="number" name="retentionDays" min="1" max="3650" value="'.esc_attr((string)($settings['retentionDays'] ?? 365)).'"></label> <button class="button">Save retention</button></form>';
        }
        echo '<h2>Email suppression</h2><p>Stop all automated email to one customer. Suppressing cancels their pending scheduled steps. Removing a suppression does not opt them back in to marketing.</p>';
        $this->beginMarketingDashboardActionForm('suppress');
        echo '<label>Customer user ID or email <input name="customer" required></label> <button class="button" name="intent" value="suppress">Suppress</button> <button class="button" name="intent" value="unsuppress">Remove suppression</button></form>';
        echo '<h2>Customer email history erasure</h2>';
        $this->beginMarketingDashboardActionForm('erase');
        echo '<label>Customer user ID <input name="customerId" required></label><p><label><input type="checkbox" name="confirmed" value="yes" required> Erase this customer’s retained email content and engagement history.</label></p><button class="button">Erase email history</button></form></div>';
    }
}
