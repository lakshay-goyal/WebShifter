<?php

declare(strict_types=1);

namespace Agency\Modules\WhatsAppEngine;

/**
 * Optional authored-flow layer for the engine. The one-time whatsapp-automation module registers the
 * chatbot implementation; Premium and engine-only sites run without one (inbox, human replies, approved
 * template campaigns and neutral STOP/START only).
 */
interface WhatsAppConversationResponder
{
    /** Validate an authored flow package before it is saved as a draft or published. */
    public function validateWorkflowPackage(mixed $bundle): array;

    /** Authoritative interactive-choice selection for one customer event, or null. */
    public function resolveOptionSelection(?array $bundle, ?array $previous, array $event): ?array;

    /**
     * Advance one conversation through a validated published flow.
     * Returns ['conversation' => array, 'outgoing' => list, 'transitions' => list, 'lookups' => list].
     */
    public function advanceConversation(array $bundle, ?array $previous, array $runtimeEvent, string $revisionId, string $token, array $settings, array $event, string $phone): array;

    /** Run the flow's idle/24-hour expiry for one bot-active conversation; same result shape, empty transitions when unchanged. */
    public function expireIdleConversation(array $bundle, array $chat, array $settings): array;

    /** The flow's STOP words, honoured while sending is paused. */
    public function stopKeywords(array $bundle): array;
}
