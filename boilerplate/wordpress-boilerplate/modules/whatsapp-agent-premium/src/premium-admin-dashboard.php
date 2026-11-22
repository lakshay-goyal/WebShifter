<?php
declare(strict_types=1);
namespace Agency\Modules\WhatsAppAgentPremium;

/** Render labelled, nonce-protected forms without exposing server credentials. */
final class PremiumAdminDashboard
{
    private function beginActionForm(string $operation): void
    {
        echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">';
        wp_nonce_field('agency_whatsapp_premium');
        echo '<input type="hidden" name="action" value="agency_whatsapp_premium"><input type="hidden" name="operation" value="' . esc_attr($operation) . '">';
    }
    private function renderServiceResult(mixed $value, int $depth = 0): void
    {
        if ($depth > 6) { echo '<p>Open the saved report for further detail.</p>'; return; }
        if (!is_array($value)) { echo '<span style="overflow-wrap:anywhere;white-space:pre-wrap">' . esc_html($value === null ? 'Unavailable' : (is_bool($value) ? ($value ? 'Yes' : 'No') : (string) $value)) . '</span>'; return; }
        if (!$value) { echo '<p>No records returned.</p>'; return; }
        echo '<dl>';
        foreach (array_slice($value, 0, 100, true) as $key => $entry) {
            echo '<dt style="font-weight:600;margin-top:8px">' . esc_html(is_int($key) ? 'Record ' . ($key+1) : ($key === 'digest' ? 'Review fingerprint' : ucwords(str_replace('_', ' ', $key)))) . '</dt><dd>';
            $this->renderServiceResult($entry, $depth + 1); echo '</dd>';
        }
        if (count($value) > 100) { echo '<p>Showing the first 100 entries. Open the saved report for full detail.</p>'; }
        echo '</dl>';
    }
    public function renderDashboard(bool $configured, bool $enabled, string $tenant, ?array $result): void
    {
        echo '<div class="wrap"><h1>WhatsApp Premium</h1><p>Daily performance checks, weekly improvement reports, reviewed outreach and customer assistance.</p><div class="card" style="max-width:1000px"><h2>Premium connection</h2>';
        echo '<p>' . esc_html($configured ? 'Client: ' . $tenant . ' · ' . ($enabled ? 'Enabled' : 'Disabled') : 'Setup pending: ask your agency to configure this client’s Premium service connection.') . '</p>';
        if ($configured) {
            $this->beginActionForm($enabled ? 'disable' : 'enable');
            echo '<button class="button button-primary">' . esc_html($enabled ? 'Disable Premium dashboard and data feed' : 'Enable Premium dashboard and data feed') . '</button></form>';
        }
        echo '<p>Daily and weekly jobs run on the Premium server’s scheduler. Pause sending before retiring the connection. Provider credentials and OpenAI settings stay on that server.</p></div>';
        if ($result) {
            echo '<div role="status" class="notice ' . ($result['success'] ? 'notice-success' : 'notice-error') . '"><h2>' . ($result['success'] ? 'Service result' : 'Action needs attention') . '</h2>';
            $this->renderServiceResult($result['success'] ? $result['result'] : $result['error']);
            echo '</div>';
        }
        if ($enabled) {
            echo '<p>Campaign drafts need a separate fingerprint approval. Actual delivery also requires current Meta approval, consent, budget and an enabled live-sending policy. Releasing Premium handoff leaves the support bot paused until resumed in its inbox.</p>';
            $group = '';
            foreach (PremiumOperationRequestFactory::listAvailableOperations() as $operation) {
                if ($group !== $operation['group']) { $group = $operation['group']; echo '<h2>' . esc_html($group) . '</h2>'; }
                echo '<details class="card" style="max-width:1000px"><summary style="cursor:pointer;padding:8px">' . esc_html($operation['label']) . '</summary>';
                $this->beginActionForm($operation['id']);
                foreach ($operation['fields'] as $field) {
                    echo '<p><label>' . esc_html($field['label']) . '<br>';
                    $required = str_starts_with($field['type'], 'optional_') ? '' : ' required';
                    if (in_array($field['type'], ['textarea','list','optional_list','json'], true)) { echo '<textarea class="large-text" name="' . esc_attr($field['name']) . '" rows="3" maxlength="64000"' . $required . '></textarea>'; }
                    else { echo '<input class="regular-text" name="' . esc_attr($field['name']) . '" type="' . (str_ends_with($field['type'], 'number') ? 'number" min="0" step="any' : 'text') . '"' . $required . '>'; }
                    echo '</label></p>';
                }
                if ($operation['confirm']) { echo '<p><label><input type="checkbox" name="confirm" value="yes" required> I reviewed the audience, message or customer action and approve proceeding.</label></p>'; }
                echo '<button class="button button-primary">' . esc_html($operation['label']) . '</button></form></details>';
            }
        }
        echo '</div>';
    }
}
