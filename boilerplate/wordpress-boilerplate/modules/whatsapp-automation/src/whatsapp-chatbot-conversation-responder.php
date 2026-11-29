<?php

declare(strict_types=1);

namespace Agency\Modules\WhatsAppAutomation;

require_once __DIR__ . '/../../whatsapp-engine/src/whatsapp-conversation-responder.php';
require_once __DIR__ . '/whatsapp-chatbot-workflow-engine.php';
require_once __DIR__ . '/woocommerce-order-status-lookup.php';

use Agency\Modules\WhatsAppEngine\WhatsAppConversationResponder;

/** Answer engine conversations through the published chatbot flow, running order_status lookups between turns. */
final class WhatsAppChatbotConversationResponder implements WhatsAppConversationResponder
{
    /** @var null|callable(array, string): array Test seam for the order_status adapter. */
    public $orderStatusLookup = null;

    public function validateWorkflowPackage(mixed $bundle): array
    {
        return WhatsAppChatbotWorkflowEngine::validateWhatsAppChatbotWorkflowPackage($bundle);
    }

    public function resolveOptionSelection(?array $bundle, ?array $previous, array $event): ?array
    {
        return WhatsAppChatbotWorkflowEngine::resolveAuthoritativeWhatsAppOptionSelection($bundle, $previous, $event);
    }

    public function stopKeywords(array $bundle): array
    {
        return $bundle['graph']['keywords']['stop'] ?? [];
    }

    public function expireIdleConversation(array $bundle, array $chat, array $settings): array
    {
        return WhatsAppChatbotWorkflowEngine::expireIdleWhatsAppChatbotConversation($bundle, $chat, ['token' => bin2hex(random_bytes(8)), 'settings' => $settings, 'contact' => $chat['contact'] ?? '']);
    }

    /** Run engine turns until no lookup is pending; the adapter verifies order number plus phone/email. */
    public function advanceConversation(array $bundle, ?array $previous, array $runtimeEvent, string $revisionId, string $token, array $settings, array $event, string $phone): array
    {
        $lookupAvailable = $this->orderStatusLookup !== null || WooCommerceOrderStatusLookup::isAvailable();
        $options = ['settings' => $settings, 'context' => ['customer_first_name' => $event['event']['profileName'] ?? '', 'locale' => ''], 'lookups' => ['order_status' => $settings['order_lookup_enabled'] && $lookupAvailable]];
        $result = WhatsAppChatbotWorkflowEngine::advanceWhatsAppChatbotConversation($bundle, $previous, $runtimeEvent, $revisionId, $token, null, $options);
        $outgoing = $result['outgoing'];
        $transitions = $result['transitions'];
        $lookups = [];
        for ($n = 1; isset($result['lookup']) && $n <= 5; $n++) {
            $lookup = $result['lookup'];
            try {
                $answer = $this->orderStatusLookup !== null ? ($this->orderStatusLookup)($lookup['inputs'], $phone) : WooCommerceOrderStatusLookup::lookUpOrderStatus($lookup['inputs'], $phone);
            } catch (\Throwable) {
                $answer = ['outcome' => 'error', 'values' => []];
            }
            $lookups[] = ['node' => $lookup['node'] ?? '', 'outcome' => in_array($answer['outcome'] ?? null, ['found', 'not_found', 'error'], true) ? $answer['outcome'] : 'error'];
            $result = WhatsAppChatbotWorkflowEngine::advanceWhatsAppChatbotConversation($bundle, $result['conversation'], ['kind' => 'lookup_result', 'outcome' => $answer['outcome'] ?? 'error', 'values' => $answer['values'] ?? [], 'contact' => $runtimeEvent['contact'], 'timestamp' => $runtimeEvent['timestamp']], $revisionId, $token . '_l' . $n, null, $options);
            $outgoing = array_merge($outgoing, $result['outgoing']);
            $transitions = array_merge($transitions, $result['transitions']);
        }
        return ['conversation' => $result['conversation'], 'outgoing' => $outgoing, 'transitions' => $transitions, 'lookups' => $lookups];
    }
}
