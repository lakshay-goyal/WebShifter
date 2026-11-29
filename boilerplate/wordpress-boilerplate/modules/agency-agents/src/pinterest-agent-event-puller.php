<?php

declare(strict_types=1);

namespace Agency\Agents;

/**
 * Pull Pinterest agent telemetry with GET /v1/tenants/{t}/events?after=<seq> and a stored cursor.
 * The agent re-emits a changed daily aggregate with a new seq and the same event_key, so aggregates are upserted
 * by id = "pinterest:<event_key>".
 */
final class PinterestAgentEventPuller
{
    public const CURSOR_OPTION = 'agency_agents_pinterest_cursor';
    public const STATUS_OPTION = 'agency_agents_pinterest_pull';
    private const AGGREGATES = ['pin_impression', 'pin_save', 'pin_click'];
    /** Agent event types without a telemetry type of their own. */
    private const AS_ERROR = ['pin_rate_limited', 'pin_uncertain'];

    /** @param callable(): ?object $client returns a PinterestAgentApiClient (or a test double with events()) */
    public function __construct(private $client, private readonly AgentEventStore $store, private readonly string $tenant)
    {
    }

    public static function forSite(): self
    {
        $factory = static function (): ?object {
            if (!class_exists('Agency\\Modules\\PinterestEngine\\PinterestConnectionResolver')) {
                return null;
            }
            try {
                return new \Agency\Modules\PinterestEngine\PinterestAgentApiClient((new \Agency\Modules\PinterestEngine\PinterestConnectionResolver())->resolve(\Agency\Modules\PinterestEngine\PinterestPluginFactory::primaryProfile()));
            } catch (\Throwable) {
                return null;
            }
        };
        return new self($factory, AgentEventRecorder::store(), AgentEventRecorder::tenant());
    }

    public static function runScheduled(): void
    {
        self::forSite()->pull();
    }

    /** Map one agent event to an agent_event row; null when the type has no telemetry meaning. */
    public function map(array $e): ?array
    {
        $type = (string) ($e['event_type'] ?? '');
        $key = (string) ($e['event_key'] ?? '');
        if ($key === '' || ($type !== 'pin_published' && !in_array($type, self::AGGREGATES, true) && !in_array($type, self::AS_ERROR, true))) {
            return null;
        }
        $attrs = array_filter([
            'value' => in_array($type, self::AGGREGATES, true) ? (float) ($e['value'] ?? 0) : null,
            'provider_pin_id' => is_scalar($e['provider_pin_id'] ?? null) ? (string) $e['provider_pin_id'] : null,
            'product_id' => is_scalar($e['product_id'] ?? null) ? (string) $e['product_id'] : null,
            'seq' => (int) ($e['seq'] ?? 0),
            'code' => in_array($type, self::AS_ERROR, true) ? $type : null,
        ], static fn ($v) => $v !== null);
        return AgentEventRecorder::normalize([
            'id' => 'pinterest:' . $key,
            'tenant' => $this->tenant,
            'agent' => 'pinterest',
            'type' => in_array($type, self::AS_ERROR, true) ? 'error' : $type,
            'step_id' => is_scalar($e['pin_id'] ?? null) ? (string) $e['pin_id'] : null,
            'attrs' => $attrs,
            'occurred_at' => (string) ($e['occurred_at'] ?? ''),
        ]);
    }

    /** @return array{pulled:int, cursor:int, error:?string} */
    public function pull(int $maxPages = 20): array
    {
        $client = ($this->client)();
        $cursor = (int) get_option(self::CURSOR_OPTION, 0);
        $pulled = 0;
        $error = null;
        if (!$client) {
            $error = 'not_configured';
        } else {
            try {
                for ($page = 0; $page < $maxPages; $page++) {
                    $response = $client->events($cursor, 500);
                    $events = is_array($response['events'] ?? null) ? $response['events'] : [];
                    foreach ($events as $event) {
                        $row = is_array($event) ? $this->map($event) : null;
                        if ($row) {
                            in_array($event['event_type'], self::AGGREGATES, true) ? $this->store->upsert($row) : $this->store->insert($row);
                            $pulled++;
                        }
                        $cursor = max($cursor, (int) ($event['seq'] ?? 0));
                    }
                    $next = (int) ($response['next_after'] ?? $cursor);
                    $cursor = max($cursor, $next);
                    update_option(self::CURSOR_OPTION, $cursor, false);
                    if (count($events) < 500) {
                        break;
                    }
                }
            } catch (\Throwable $e) {
                $error = 'pull_failed';
                AgentEventRecorder::record(['agent' => 'pinterest', 'type' => 'error', 'attrs' => ['code' => 'events_pull_failed']]);
            }
        }
        update_option(self::STATUS_OPTION, ['at' => time(), 'pulled' => $pulled, 'cursor' => $cursor, 'error' => $error], false);
        return ['pulled' => $pulled, 'cursor' => $cursor, 'error' => $error];
    }
}
