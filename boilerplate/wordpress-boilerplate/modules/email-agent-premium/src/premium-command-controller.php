<?php

declare(strict_types=1);
namespace Agency\Modules\EmailAgentPremium;

final class PremiumPermissions
{
    public static function canManage(): bool { return current_user_can('manage_options'); }
    public static function canMarket(): bool { return self::canManage() || current_user_can('manage_agency_marketing'); }
    public static function requireFormPermission(string $command): void
    {
        if (!self::canMarket() || (!self::canManage() && in_array($command,
            ['connection-save','settings-save','sender-audit','retain','erase','pause','resume','erase-tenant'], true))) {
            throw new \RuntimeException('Premium marketing permission required.');
        }
        if (!wp_verify_nonce((string)($_POST['_wpnonce'] ?? ''), 'agency_email_agent_premium')) {
            throw new \RuntimeException('Premium form verification failed. Reload and try again.');
        }
    }
}

final class PremiumCommandController
{
    private const READ = ['capabilities','dashboard','reports','report','campaigns','campaign','audience','experiments','experiment','settings'];
    public function __construct(private readonly PremiumConnection $connection,
        private readonly PremiumStateStorage $state, private readonly PremiumApiClient $client) {}

    public function execute(string $command, array $input): array
    {
        PremiumPermissions::requireFormPermission($command);
        if ($command === 'connection-save') {
            $state = $this->state->state();
            $enabled = ($input['enabled'] ?? false) === true;
            if ($enabled && (!$this->connection->configured() || !$this->connection->serverEnabled)) {
                throw new \RuntimeException('Configure and enable the server connection before enabling this site.');
            }
            $wasEnabled = $state['enabled'];
            foreach (['reviews_enabled','worker_enabled'] as $key) { $state[$key] = ($input[$key] ?? false) === true; }
            $state['enabled'] = $enabled;
            $state['schedule_owner'] = ($input['schedule_owner'] ?? '') === 'plugin' ? 'plugin' : 'service';
            $state['daily_hour'] = max(0, min(23, (int)($input['daily_hour'] ?? 3)));
            $state['weekly_day'] = max(0, min(6, (int)($input['weekly_day'] ?? 1)));
            if ($wasEnabled && !$enabled) { $state['protection'] = ['operation' => 'pause','input' => ['reason' => 'WordPress premium integration disabled'],'attempts' => 0]; }
            $this->state->save($state);
            return ['status' => $enabled ? 'enabled' : 'disabled', 'schedule_owner' => $state['schedule_owner']];
        }
        if (!$this->connection->serverEnabled || !$this->state->state()['enabled']) {
            throw new \RuntimeException('Premium integration is disabled.');
        }
        if ($command === 'review') {
            if (!in_array($input['cadence'] ?? '', ['daily','weekly','monthly'], true)) { throw new \InvalidArgumentException('Invalid review cadence.'); }
            $input = ['cadence' => $input['cadence']];
        } elseif ($command === 'approve') {
            $input = ['id' => (string)($input['id'] ?? ''), 'actor' => 'wordpress-user:'.get_current_user_id()];
        } elseif ($command === 'worker') {
            // A worker tick can deliver approved messages. Keep this operational action owner-only.
            if (!PremiumPermissions::canManage()) { throw new \RuntimeException('Administrator required for delivery worker.'); }
        } elseif (in_array($command, ['erase','erase-tenant','resume'], true)) {
            if (($input['confirm'] ?? '') !== ($command === 'erase' ? ($input['customer_id'] ?? '') : $this->connection->tenantId)) {
                throw new \InvalidArgumentException('Confirmation must match the exact target.');
            }
        }
        $allowed = array_merge(self::READ, ['review','draft','journeys','preview','approve','queue','cancel',
            'experiment-create','experiment-queue','experiment-evaluate','settings-save','sender-audit','report-send',
            'sync','worker','retain','erase','pause','resume','erase-tenant']);
        if (!in_array($command, $allowed, true)) { throw new \InvalidArgumentException('Unsupported premium action.'); }
        return $this->client->execute($command, $input);
    }
}
