<?php

declare(strict_types=1);

// ---- Global API used by the channel modules (each call site checks function_exists first) ----------------------

if (!function_exists('agency_agents_setting')) {
    /** Client Setup value (database, secrets decrypted), then constant AGENCY_<MODULE>_<KEY>, then agency_setting(). */
    function agency_agents_setting(string $module, string $key, mixed $default = null): mixed
    {
        return \Agency\Agents\AgentSettingsStore::value($module, $key, $default);
    }
}

if (!function_exists('agency_record_agent_event')) {
    /**
     * Record one telemetry event (contracts/agency/telemetry/agent-event.schema.json). Never throws.
     * Pass 'customer' => ['user' => id] | ['email' => e] | ['phone' => p] to have customer_ref hashed for you.
     */
    function agency_record_agent_event(array $event): bool
    {
        return \Agency\Agents\AgentEventRecorder::record($event);
    }
}

if (!function_exists('agency_agents_customer_ref')) {
    function agency_agents_customer_ref(mixed $who): ?string
    {
        return \Agency\Agents\AgentEventRecorder::customerRef($who);
    }
}
