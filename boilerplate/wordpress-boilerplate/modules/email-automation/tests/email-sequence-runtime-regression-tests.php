<?php

declare(strict_types=1);
// No WordPress database, SMTP connection or network calls. Exercises the real module with a WP boundary double.

namespace {
    define('ABSPATH', '/not-the-private-package/public/');
    class WP_User
    {
        public function __construct(public int $ID, public string $user_email = 'buyer@example.test', public string $first_name = 'Buyer', public string $display_name = 'Buyer')
        {
        }
    }
    $options = [];
    $meta = [];
    $scheduled = [];
    $sent = [];
    $current = 1;
    $settings = ['enabled' => true, 'package_path' => '', 'postal_address' => 'Test store address'];
    function agency_config($module, $key, $default = null)
    {
        return $GLOBALS['settings'][$key] ?? $default;
    }
    function agency_setting($module, $key, $default = null)
    {
        return agency_config($module, $key, $default);
    }
    function agency_log(...$args)
    {
    }
    function add_action(...$args)
    {
    } function remove_action(...$args)
    {
    }
    function get_current_user_id()
    {
        return $GLOBALS['current'];
    }
    function get_user_by($field, $id)
    {
        return $id === 1 ? new WP_User(1) : false;
    }
    function get_user_meta($id, $key, $single = true)
    {
        return $GLOBALS['meta'][$id][$key] ?? '';
    }
    function update_user_meta($id, $key, $value)
    {
        $GLOBALS['meta'][$id][$key] = $value;
    }
    function add_option($key, $value, ...$args)
    {
        if (array_key_exists($key, $GLOBALS['options'])) {
            return false;
        } $GLOBALS['options'][$key] = $value;
        return true;
    }
    function get_option($key, $default = false)
    {
        return $GLOBALS['options'][$key] ?? $default;
    }
    function update_option($key, $value, ...$args)
    {
        $GLOBALS['options'][$key] = $value;
        return true;
    }
    function delete_option($key)
    {
        unset($GLOBALS['options'][$key]);
        return true;
    }
    function wp_next_scheduled(...$args)
    {
        return false;
    }
    function wp_schedule_single_event($when, $hook, $args)
    {
        $GLOBALS['scheduled'][] = ['when' => $when, 'job' => $args[0], 'hook' => $hook, 'args' => $args];
        return true;
    }
    function is_email($email)
    {
        return filter_var($email, FILTER_VALIDATE_EMAIL);
    }
    function get_bloginfo($key)
    {
        return 'Test store';
    }
    function home_url($path = '')
    {
        return 'https://store.example.test/' . ltrim($path, '/');
    }
    function apply_filters($hook, $value, ...$args)
    {
        return $value;
    }
    function wp_salt(...$args)
    {
        return 'test-only-salt';
    }
    function add_query_arg($args, $url)
    {
        return $url . '?' . http_build_query($args);
    }
    function wp_generate_uuid4()
    {
        return bin2hex(random_bytes(16));
    }
    function wc_get_cart_url()
    {
        return home_url('/cart');
    }
    function get_woocommerce_currency()
    {
        return 'USD';
    }
    function WC()
    {
        return (object) ['cart' => new class () {
            public function get_cart_contents_count()
            {
                return 1;
            }
            public function get_total($context)
            {
                return '29.00';
            }
            public function get_cart()
            {
                return [];
            }
        }];
    }
    function wp_mail(...$args)
    {
        $GLOBALS['sent'][] = $args;
        return true;
    }
    function check($condition, $label)
    {
        if (!$condition) {
            throw new \RuntimeException('FAIL: ' . $label);
        } echo 'PASS: ' . $label . "\n";
    }
    require __DIR__ . '/../src/email-automation-wordpress-plugin.php';
    require __DIR__ . '/../../marketing-data/tests/in-memory-marketing-history-repository.php';
    use Agency\Modules\EmailAutomation\EmailWorkflowPackageValidator;
    use Agency\Modules\EmailAutomation\EmailAutomationWordPressPlugin;

    $root = sys_get_temp_dir() . '/agency-email-wp-' . bin2hex(random_bytes(5));
    mkdir($root);
    mkdir("$root/workflows");
    mkdir("$root/content");
    mkdir("$root/templates/hello/en", 0777, true);
    $settings['package_path'] = $root;
    $email = ['subject' => 'Hi {{ customer.first_name }}', 'html' => '<p>{{ customer.first_name }}</p><p>{{ store.postal_address }}</p><a href="{{ unsubscribe_url | url }}">Unsubscribe</a><a href="{{ preferences_url | url }}">Preferences</a>', 'text' => 'Hi {{ customer.first_name }}'];
    $workflow = ['schema' => 'urn:emailkit:workflow', 'schema_version' => '1-0-0', 'status' => 'validated', 'workflow_id' => 'welcome', 'trigger' => ['event' => 'customer.login'], 'legal_class' => 'commercial', 'guard' => ['all' => [['fact' => 'consent.marketing_email', 'op' => 'eq', 'value' => true]]], 'variables' => array_map(fn ($path) => ['path' => $path, 'required' => true], ['customer.first_name', 'store.postal_address', 'unsubscribe_url', 'preferences_url']), 'start_at' => 'send', 'steps' => [['id' => 'send', 'type' => 'send_email', 'email_id' => 'hello', 'next' => 'end'], ['id' => 'end', 'type' => 'exit']]];
    file_put_contents("$root/content/hello.en.content.json", json_encode(['subject' => $email['subject']]));
    file_put_contents("$root/templates/hello/en/email.html", $email['html']);
    file_put_contents("$root/templates/hello/en/email.txt", $email['text']);
    $write = function ($w) use ($root) {
        file_put_contents("$root/workflows/welcome.workflow.json", json_encode($w));
    };
    try {
        $write($workflow);
        check(count(EmailWorkflowPackageValidator::loadEmailAutomationPackageFromDirectory($root)['workflows']) === 1, 'loads supported package');
        $bad = $workflow;
        $bad['steps'][0]['next'] = 'send';
        $write($bad);
        try {
            EmailWorkflowPackageValidator::loadEmailAutomationPackageFromDirectory($root);
            check(false, 'cycle rejection');
        } catch (\RuntimeException $e) {
            check(true, 'rejects cyclic workflow');
        }
        $bad = $workflow;
        $bad['guard']['all'][0]['fact'] = 'unknown';
        $write($bad);
        try {
            EmailWorkflowPackageValidator::loadEmailAutomationPackageFromDirectory($root);
            check(false, 'guard rejection');
        } catch (\RuntimeException $e) {
            check(true, 'rejects unimplemented guards');
        }
        $write($workflow);
        check(EmailWorkflowPackageValidator::renderEmailTemplateWithCustomerValues('{{ name }}', ['name' => '<script>'], true) === '&lt;script&gt;', 'escapes recipient HTML');
        try {
            EmailWorkflowPackageValidator::renderEmailTemplateWithCustomerValues('{{ missing }}', [], true);
            check(false, 'missing variable');
        } catch (\RuntimeException $e) {
            check(true, 'fails closed on missing values');
        }
        $meta[1]['agency_email_marketing_consent'] = 'yes';
        $plugin = new EmailAutomationWordPressPlugin(new \Agency\Modules\MarketingData\EmailMessageHistoryLedger(new \MarketingTestStore()));
        $plugin->enrollVerifiedCustomerAfterLogin('buyer', new WP_User(1));
        $job = $scheduled[0]['job'];
        $plugin->processScheduledEmailSequenceStep($job);
        $plugin->processScheduledEmailSequenceStep($job);
        check(count($sent) === 1, 'duplicate execution sends once');
        $options = [];
        $scheduled = [];
        $sent = [];
        $plugin = new EmailAutomationWordPressPlugin(new \Agency\Modules\MarketingData\EmailMessageHistoryLedger(new \MarketingTestStore()));
        $plugin->enrollVerifiedCustomerAfterLogin('buyer', new WP_User(1));
        $meta[1]['agency_email_marketing_consent'] = 'no';
        $plugin->processScheduledEmailSequenceStep($scheduled[0]['job']);
        check(!$sent, 'rechecks withdrawn consent');
        $options = [];
        $scheduled = [];
        $sent = [];
        $meta[1]['agency_email_marketing_consent'] = 'yes';
        $current = 0;
        $plugin->captureAuthenticatedCartActivity();
        $plugin->enrollVerifiedCustomerFromCustomEvent('order.placed', 1, 'order:1');
        check(!$scheduled, 'ignores guest carts and forged customer events');
        $current = 1;
        $workflow['trigger']['event'] = 'cart.abandoned';
        $write($workflow);
        $plugin = new EmailAutomationWordPressPlugin(new \Agency\Modules\MarketingData\EmailMessageHistoryLedger(new \MarketingTestStore()));
        $plugin->captureAuthenticatedCartActivity();
        check($scheduled[0]['when'] >= time() + 3599, 'abandonment starts after one hour of inactivity');
        $settings['inactivity_delay_seconds'] = 900;
        $scheduled = [];
        $plugin->captureAuthenticatedCartActivity();
        check($scheduled[0]['when'] >= time() + 899 && $scheduled[0]['when'] <= time() + 901, 'honours the client inactivity threshold');
        check($scheduled[0]['hook'] === 'agency_email_automation_activity_v2' && !array_filter(array_keys($options), fn ($k) => str_starts_with($k, 'agency_email_enter_')), 'cart updates write no dedupe option and schedule only a derivation check');
        $meta[1]['agency_email_activity']['time'] = time() - 901;
        $scheduled = [];
        $plugin->deriveAbandonmentAfterInactivity(1, 'cart');
        check(count($scheduled) === 1 && $scheduled[0]['job']['activity'] === $meta[1]['agency_email_activity']['token'] && $scheduled[0]['job']['values']['cart.line_items'] === [], 'inactivity derivation enrolls the latest cart snapshot once');
        $job = $scheduled[0]['job'];
        $job['due_at'] = time();
        $meta[1]['agency_email_ordered_at'] = time();
        $plugin->processScheduledEmailSequenceStep($job);
        check(!$sent, 'purchase cancels cart reminders');
        $meta[1]['agency_email_ordered_at'] = 0;
        $meta[1]['agency_email_activity']['token'] = 'new-activity';
        $plugin->processScheduledEmailSequenceStep($job);
        check(!$sent, 'new activity invalidates old cart timer');
        $workflow['trigger']['event'] = 'customer.login';
        $write($workflow);
        $options = [];
        $scheduled = [];
        $plugin = new EmailAutomationWordPressPlugin(new \Agency\Modules\MarketingData\EmailMessageHistoryLedger(new \MarketingTestStore()));
        $plugin->enrollVerifiedCustomerAfterLogin('buyer', new WP_User(1));
        $job = $scheduled[0]['job'];
        $workflow['name'] = 'replacement';
        $write($workflow);
        $plugin = new EmailAutomationWordPressPlugin(new \Agency\Modules\MarketingData\EmailMessageHistoryLedger(new \MarketingTestStore()));
        $plugin->processScheduledEmailSequenceStep($job);
        check(!$sent, 'package replacement invalidates queued work');
        check(EmailWorkflowPackageValidator::parseEmailSequenceDelayInSeconds('PT1H') === 3600 && EmailWorkflowPackageValidator::parseEmailSequenceDelayInSeconds('P31D') === 0, 'bounds workflow delays');

        // Tier-neutral verified events: native sources are captured directly above, signed storefront events enroll here.
        $workflow['name'] = 'welcome';
        $write($workflow);
        $plugin = new EmailAutomationWordPressPlugin(new \Agency\Modules\MarketingData\EmailMessageHistoryLedger(new \MarketingTestStore()));
        $before = count($scheduled);
        foreach (['woocommerce', 'email-automation', 'custom-hook'] as $source) {
            $plugin->enrollFromVerifiedMarketingEvent('customer.login', 1, 'customer:1-' . $source, [], ['source' => $source]);
        }
        check(count($scheduled) === $before, 'verified events from native sources are not enrolled a second time');
        $plugin->enrollFromVerifiedMarketingEvent('customer.login', 1, 'customer:1-signed', [], ['source' => 'signed-rest']);
        check(count($scheduled) === $before + 1 && end($scheduled)['job']['subject'] === 'customer:1-signed', 'a signed storefront event enrolls native sequences');

        // Owner suppression cancels the customer's pending steps (WP-Cron path).
        if (!function_exists('_get_cron_array')) {
            function _get_cron_array()
            {
                $cron = [];
                foreach ($GLOBALS['scheduled'] as $i => $s) {
                    $cron[$s['when']][$s['hook']]['k' . $i] = ['args' => $s['args']];
                }
                return $cron;
            }
            function wp_unschedule_event($when, $hook, $args)
            {
                foreach ($GLOBALS['scheduled'] as $i => $s) {
                    if ($s['when'] === $when && $s['hook'] === $hook && $s['args'] === $args) {
                        unset($GLOBALS['scheduled'][$i]);
                        return true;
                    }
                }
                return false;
            }
            function wp_clear_scheduled_hook($hook, $args = [])
            {
                return 0;
            }
        }
        $scheduled[] = ['when' => 1, 'job' => ['user' => 2, 'workflow' => 'welcome'], 'hook' => \Agency\Modules\EmailAutomation\EmailSequenceJobQueue::JOB, 'args' => [['user' => 2, 'workflow' => 'welcome']]];
        $mine = count(array_filter($scheduled, fn ($s) => $s['hook'] === \Agency\Modules\EmailAutomation\EmailSequenceJobQueue::JOB && ($s['job']['user'] ?? 0) === 1 && empty($s['job']['guest'])));
        check($mine > 0 && $plugin->cancelPendingStepsForSuppressedCustomer(1, 'owner') === $mine, 'suppression cancels every pending step of that customer');
        check(count(array_filter($scheduled, fn ($s) => ($s['job']['user'] ?? 0) === 1 && $s['hook'] === \Agency\Modules\EmailAutomation\EmailSequenceJobQueue::JOB)) === 0 && count(array_filter($scheduled, fn ($s) => ($s['job']['user'] ?? 0) === 2)) === 1, 'other customers keep their pending steps');
    } finally {
        foreach (new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($root, \FilesystemIterator::SKIP_DOTS), \RecursiveIteratorIterator::CHILD_FIRST) as $p) {
            $p->isDir() ? rmdir($p->getPathname()) : unlink($p->getPathname());
        } rmdir($root);
    }
}
