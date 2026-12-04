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
    /** Campaign kinds the guided draft form offers (same set as the Shopify premium dashboard). */
    public const DRAFT_KINDS = ['newsletter' => 'Newsletter','new_launch' => 'Product launch','cross_sell' => 'Product recommendations','seasonal_campaign' => 'Seasonal campaign'];
    public const MAX_DRAFT_IDS = 1000;
    /** Last audience result, trimmed to what the guided draft form needs. Not autoloaded; expires after an hour. */
    public const AUDIENCE_CACHE = 'agency_email_agent_premium_audience_v1';
    public const AUDIENCE_TTL = 3600;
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
        } elseif ($command === 'draft-simple') {
            // Guided form: validated ids and a plain brief, mapped onto the same remote draft command as raw JSON.
            $input = self::guidedDraft($input);
            $command = 'draft';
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
        $result = $this->client->execute($command, $input);
        if ($command === 'audience') { self::cacheAudience($result); }
        if ($command === 'erase') { delete_option(self::AUDIENCE_CACHE); }
        return $result;
    }

    /**
     * Validate the guided draft form and build the remote draft input.
     * Customers: 1–1000 existing WordPress user ids that are not suppressed or withdrawn locally.
     * Products: up to 1000 existing WooCommerce product or variation ids. Facts stay empty: approved facts live in
     * tenant settings, never in a free-form brief.
     */
    public static function guidedDraft(array $input): array
    {
        $kind = (string)($input['kind'] ?? '');
        if (!isset(self::DRAFT_KINDS[$kind])) { throw new \InvalidArgumentException('Choose a campaign kind.'); }
        $objective = trim((string)preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', (string)($input['objective'] ?? '')));
        $length = function_exists('mb_strlen') ? mb_strlen($objective) : strlen($objective);
        if ($objective === '' || $length > 2000) { throw new \InvalidArgumentException('Write an objective of up to 2000 characters.'); }
        $customers = self::idList($input['customer_ids'] ?? [], 'customer');
        if ($customers === []) { throw new \InvalidArgumentException('Choose at least one consented customer.'); }
        foreach ($customers as $id) {
            if (!get_user_by('id', (int)$id)) { throw new \InvalidArgumentException('Customer '.$id.' does not exist on this site.'); }
            if (get_user_meta((int)$id, 'agency_email_suppressed', true) === 'yes' || get_user_meta((int)$id, 'agency_email_marketing_consent', true) === 'no') {
                throw new \InvalidArgumentException('Customer '.$id.' is suppressed or has withdrawn marketing consent.');
            }
        }
        $products = self::idList($input['product_ids'] ?? [], 'product');
        foreach ($products as $id) {
            if (!function_exists('wc_get_product') || !wc_get_product((int)$id)) { throw new \InvalidArgumentException('Product '.$id.' does not exist in WooCommerce.'); }
        }
        $draft = ['brief' => ['kind' => $kind, 'objective' => $objective, 'segment' => 'operator_selection',
            'product_ids' => $products, 'verified_facts' => new \stdClass()], 'customer_ids' => $customers];
        $scheduled = trim((string)($input['scheduled_at'] ?? ''));
        if ($scheduled !== '') {
            $at = \DateTimeImmutable::createFromFormat('!Y-m-d\\TH:i', $scheduled, new \DateTimeZone('UTC'));
            if (!$at || $at->format('Y-m-d\\TH:i') !== $scheduled) { throw new \InvalidArgumentException('Use a valid UTC schedule time.'); }
            $draft['scheduled_at'] = $at->format('Y-m-d\\TH:i:s\\Z');
        }
        return $draft;
    }

    /** @return list<string> canonical positive integer ids, unique, at most MAX_DRAFT_IDS. */
    private static function idList(mixed $value, string $label): array
    {
        if (!is_array($value)) { throw new \InvalidArgumentException('Invalid '.$label.' selection.'); }
        if (count($value) > self::MAX_DRAFT_IDS) { throw new \InvalidArgumentException('Choose at most '.self::MAX_DRAFT_IDS.' '.$label.'s.'); }
        $ids = [];
        foreach ($value as $id) {
            if (!is_scalar($id) || !preg_match('/^[1-9][0-9]{0,18}$/D', (string)$id)) { throw new \InvalidArgumentException('Invalid '.$label.' id.'); }
            $ids[(string)$id] = true;
        }
        return array_map('strval', array_keys($ids));
    }

    /** Keep only consented, non-suppressed customers and available products from an audience result. */
    public static function cacheAudience(array $audience, ?int $now = null): void
    {
        $customers = []; $products = [];
        foreach (array_slice((array)($audience['customers'] ?? []), 0, self::MAX_DRAFT_IDS) as $c) {
            if (is_array($c) && ($c['marketing_consent'] ?? null) === true && empty($c['suppressed']) && preg_match('/^[1-9][0-9]*$/D', (string)($c['id'] ?? ''))) {
                $customers[] = ['id' => (string)$c['id'], 'first_name' => substr((string)($c['first_name'] ?? ''), 0, 80)];
            }
        }
        foreach (array_slice((array)($audience['products'] ?? []), 0, self::MAX_DRAFT_IDS) as $p) {
            if (is_array($p) && !empty($p['available']) && (($p['inventory'] ?? null) === null || (int)($p['inventory'] ?? 0) > 0) && preg_match('/^[1-9][0-9]*$/D', (string)($p['id'] ?? ''))) {
                $products[] = ['id' => (string)$p['id'], 'title' => substr((string)($p['title'] ?? ''), 0, 200), 'price' => (string)($p['price'] ?? ''), 'currency' => (string)($p['currency'] ?? '')];
            }
        }
        $segments = [];
        foreach (array_slice((array)($audience['segments'] ?? []), 0, 50) as $s) {
            if (is_array($s)) { $segments[] = ['name' => (string)($s['name'] ?? ''), 'customers' => count((array)($s['customer_ids'] ?? [])), 'description' => (string)($s['description'] ?? '')]; }
        }
        $value = ['at' => $now ?? time(), 'customers' => $customers, 'products' => $products, 'segments' => $segments];
        if (!add_option(self::AUDIENCE_CACHE, $value, '', false)) { update_option(self::AUDIENCE_CACHE, $value, false); }
    }

    /** The cached audience while fresh, re-checked against local suppression and consent; null when stale or absent. */
    public static function cachedAudience(?int $now = null): ?array
    {
        $cached = get_option(self::AUDIENCE_CACHE, null);
        if (!is_array($cached) || (int)($cached['at'] ?? 0) < ($now ?? time()) - self::AUDIENCE_TTL) { return null; }
        $cached['customers'] = array_values(array_filter((array)($cached['customers'] ?? []), static fn ($c): bool => is_array($c)
            && get_user_meta((int)$c['id'], 'agency_email_suppressed', true) !== 'yes' && get_user_meta((int)$c['id'], 'agency_email_marketing_consent', true) !== 'no'));
        return $cached;
    }
}
