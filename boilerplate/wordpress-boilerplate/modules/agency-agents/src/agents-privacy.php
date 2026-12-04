<?php

declare(strict_types=1);

namespace Agency\Agents;

/** WordPress personal-data exporter and eraser for agent_event rows (Tools → Export/Erase Personal Data). */
final class AgentsPrivacy
{
    public static function register(): void
    {
        add_filter('wp_privacy_personal_data_exporters', static function (array $exporters): array {
            $exporters['agency-agents-events'] = ['exporter_friendly_name' => __('Agent activity (email, WhatsApp, attribution)', 'agency-agents'), 'callback' => [self::class, 'export']];
            return $exporters;
        });
        add_filter('wp_privacy_personal_data_erasers', static function (array $erasers): array {
            $erasers['agency-agents-events'] = ['eraser_friendly_name' => __('Agent activity (email, WhatsApp, attribution)', 'agency-agents'), 'callback' => [self::class, 'erase']];
            return $erasers;
        });
        add_action('delete_user', static function (int $userId): void {
            AgentEventRecorder::store()->deleteByCustomerRefs(AgentEventRecorder::tenant(), array_filter([AgentEventRecorder::customerRef($userId)]));
        });
    }

    private const MARKETING_PRIVACY = 'Agency\\Modules\\MarketingData\\CustomerMarketingPrivacyRequests';

    /** @var object|null marketing-data privacy requests (phone-matched WhatsApp numbers); tests inject one */
    private static ?object $marketingPrivacy = null;

    public static function useMarketingPrivacy(?object $privacy): void
    {
        self::$marketingPrivacy = $privacy;
    }

    /**
     * Every customer_ref this person can appear under: user id, email address, the account phone (or, for a guest,
     * the phone on their orders) and the WhatsApp numbers of conversations matched by that phone.
     */
    public static function refsFor(string $email): array
    {
        $refs = [AgentEventRecorder::customerRef(['email' => $email])];
        $user = function_exists('get_user_by') ? get_user_by('email', $email) : null;
        if ($user) {
            $refs[] = AgentEventRecorder::customerRef((int) $user->ID);
        }
        foreach (self::phonesFor($email, $user ?: null) as $phone) {
            $refs[] = AgentEventRecorder::customerRef(['phone' => $phone]);
        }
        return array_values(array_unique(array_filter($refs)));
    }

    /** @return list<string> */
    private static function phonesFor(string $email, ?object $user): array
    {
        $class = self::MARKETING_PRIVACY;
        if (class_exists($class)) {
            $phones = $class::customerPhoneDigitsForEmail($email);
            try {
                $privacy = self::$marketingPrivacy ?? new $class();
                $phones = array_merge($phones, $privacy->phoneMatchedWhatsAppNumbers($email));
            } catch (\Throwable) {
                // WhatsApp history unavailable: the account and order phones still apply.
            }
            return array_values(array_unique($phones));
        }
        $phone = $user && function_exists('get_user_meta') ? (string) get_user_meta((int) $user->ID, 'billing_phone', true) : '';
        return $phone !== '' ? [$phone] : [];
    }

    public static function export(string $email, int $page = 1): array
    {
        $refs = self::refsFor($email);
        $rows = $refs ? AgentEventRecorder::store()->query(['tenant' => AgentEventRecorder::tenant(), 'customer_refs' => $refs], 100, (max(1, $page) - 1) * 100) : [];
        $data = [];
        foreach ($rows as $row) {
            $data[] = ['group_id' => 'agency-agents-events', 'group_label' => __('Agent activity', 'agency-agents'), 'item_id' => 'agent-event-' . md5($row['id']), 'data' => [
                ['name' => __('Channel', 'agency-agents'), 'value' => $row['agent']],
                ['name' => __('Event', 'agency-agents'), 'value' => $row['type']],
                ['name' => __('Workflow or intent', 'agency-agents'), 'value' => (string) ($row['workflow_id'] ?? '')],
                ['name' => __('Step', 'agency-agents'), 'value' => (string) ($row['step_id'] ?? '')],
                ['name' => __('Order', 'agency-agents'), 'value' => (string) ($row['order_id'] ?? '')],
                ['name' => __('Time (UTC)', 'agency-agents'), 'value' => $row['occurred_at']],
            ]];
        }
        return ['data' => $data, 'done' => count($rows) < 100];
    }

    public static function erase(string $email, int $page = 1): array
    {
        $refs = self::refsFor($email);
        $removed = $refs ? AgentEventRecorder::store()->deleteByCustomerRefs(AgentEventRecorder::tenant(), $refs) : 0;
        return ['items_removed' => $removed, 'items_retained' => false, 'messages' => $removed ? [sprintf(__('Removed %d agent activity records.', 'agency-agents'), $removed)] : [], 'done' => true];
    }
}
