<?php
/** WordPress module entry for email_agent_premium (Email Agent Premium). */
declare(strict_types=1);
if (!defined('ABSPATH')) { exit; }
require_once __DIR__.'/src/premium-wordpress-plugin.php';
try {
    (new \Agency\Modules\EmailAgentPremium\PremiumPluginFactory())->create()->register();
} catch (\Throwable $error) {
    agency_log('email-agent-premium','Premium connection configuration rejected; inspect server-side settings.');
}
