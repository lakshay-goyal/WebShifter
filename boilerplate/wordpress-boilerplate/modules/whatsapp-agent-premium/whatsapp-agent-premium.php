<?php
/**
 * Plugin Name: Agency WhatsApp Agent Premium
 * Description: Tenant-bound dashboard and data feed for the managed WhatsApp Premium service.
 * Version: 1.0.0
 */
declare(strict_types=1);
if (!defined('ABSPATH')) { exit; }
require_once __DIR__ . '/src/premium-wordpress-plugin.php';
// The shared loader enumerates modules by name, so construct dependencies only
// after every selected module has loaded. Do not force-enable a disabled dependency.
add_action('plugins_loaded', static function (): void {
    if (!class_exists('Agency\\Modules\\WhatsAppEngine\\WhatsAppConversationRecordRepository') || !class_exists('Agency\\Modules\\MarketingData\\MarketingHistoryRecordRepository')) {
        agency_log('whatsapp-premium', 'Premium held: enable its declared WhatsApp engine and marketing-history dependencies');
        return;
    }
    \Agency\Modules\WhatsAppAgentPremium\PremiumWordPressPluginFactory::createPlugin()->registerWordPressHooks();
});
