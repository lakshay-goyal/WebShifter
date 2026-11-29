<?php

/**
 * Plugin Name: Agency WhatsApp Support Automation
 * Description: One-time chatbot flow builder and deterministic chatbot runtime on top of the WhatsApp engine.
 * Version: 1.0.0
 */
declare(strict_types=1);

namespace Agency\Modules\WhatsAppAutomation;

if (!defined('ABSPATH')) {
    exit;
}
// The loader enumerates modules by name, so load the engine this layer extends explicitly.
require_once __DIR__ . '/../../whatsapp-engine/src/whatsapp-engine-wordpress-plugin.php';
require_once __DIR__ . '/whatsapp-chatbot-workflow-engine.php';
require_once __DIR__ . '/woocommerce-order-status-lookup.php';
require_once __DIR__ . '/whatsapp-chatbot-conversation-responder.php';
require_once __DIR__ . '/whatsapp-chatbot-flow-builder-dashboard.php';

use Agency\Modules\WhatsAppEngine\WhatsAppConversationOrchestrator;
use Agency\Modules\WhatsAppEngine\WhatsAppSupportDashboardController;

/** Plug the chatbot flow layer into the engine's conversation worker and Tools -> WhatsApp Support page. */
final class WhatsAppAutomationWordPressPlugin
{
    public static function registerChatbotFlowLayer(): void
    {
        WhatsAppConversationOrchestrator::useDefaultConversationResponder(static fn () => new WhatsAppChatbotConversationResponder());
        WhatsAppSupportDashboardController::registerDashboardExtension(static fn (WhatsAppConversationOrchestrator $service) => new WhatsAppChatbotFlowBuilderDashboard($service));
    }
}

WhatsAppAutomationWordPressPlugin::registerChatbotFlowLayer();
