<?php
declare(strict_types=1);
namespace Agency\Modules\PinterestAgent;
final class PinterestConnection
{
    public function __construct(
        public readonly string $profile,
        public readonly string $tenantId,
        public readonly string $baseUrl,
        public readonly string $viewerToken,
        public readonly string $operatorToken,
        public readonly string $feedToken,
        public readonly bool $loopback = false,
    ) {}
}
final class PinterestConnectionResolver
{
    public function resolve(string $profile): PinterestConnection
    {
        $module =
            $profile === "premium"
                ? "pinterest-agent-premium"
                : "pinterest-agent";
        $read = static function (string $name) use ($module): string {
            // Launch settings: the client's Setup values first (encrypted per site), agency defaults after.
            // allow_loopback_service stays agency-only and is never read from the client store.
            if ($module === "pinterest-agent" && $name !== "allow_loopback_service" && function_exists("agency_agents_setting")) {
                return (string) agency_agents_setting($module, $name, "");
            }
            if (function_exists("agency_setting")) {
                return (string) agency_setting($module, $name, "");
            }
            return (string) getenv(
                "AGENCY_" .
                    strtoupper(str_replace("-", "_", $module)) .
                    "_" .
                    strtoupper($name),
            );
        };
        $url = rtrim($read("service_url"), "/");
        $parts = parse_url($url);
        $tenant = $read("tenant_id");
        $loopback = self::isAllowedLoopbackOrigin(
            is_array($parts) ? $parts : [],
            in_array(
                strtolower($read("allow_loopback_service")),
                ["1", "true", "yes"],
                true,
            ),
        );
        if (
            !$parts ||
            (($parts["scheme"] ?? "") !== "https" && !$loopback) ||
            empty($parts["host"]) ||
            isset($parts["user"]) ||
            isset($parts["pass"]) ||
            isset($parts["query"]) ||
            isset($parts["fragment"]) ||
            !in_array($parts["path"] ?? "", ["", "/"], true) ||
            !preg_match('/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/D', $tenant)
        ) {
            throw new \RuntimeException(
                "Configure a fixed HTTPS Pinterest service and tenant on the server",
            );
        }
        $viewer = $read("viewer_token");
        $operator = $read("operator_token");
        $feed = $read("feed_token");
        if (count(array_unique([$viewer, $operator, $feed])) !== 3) {
            throw new \RuntimeException(
                "Pinterest role credentials must be independent",
            );
        }
        foreach ([$viewer, $operator, $feed] as $secret) {
            if (strlen($secret) < 32 || strpbrk($secret, "\r\n") !== false) {
                throw new \RuntimeException(
                    "Configure server role secrets of at least 32 bytes",
                );
            }
        }
        return new PinterestConnection(
            $profile,
            $tenant,
            $url,
            $viewer,
            $operator,
            $feed,
            $loopback,
        );
    }
    /**
     * A same-VPS agent is reachable only through an explicitly enabled loopback origin.
     * wp_safe_remote_request() refuses loopback hosts, so such connections use
     * wp_remote_request() after this strict check (exact host, http(s), no credentials).
     */
    public static function isAllowedLoopbackOrigin(array $parts, bool $enabled): bool
    {
        return $enabled &&
            in_array($parts["scheme"] ?? "", ["http", "https"], true) &&
            in_array(
                strtolower((string) ($parts["host"] ?? "")),
                ["127.0.0.1", "localhost", "[::1]", "::1"],
                true,
            ) &&
            !isset($parts["user"]) &&
            !isset($parts["pass"]);
    }
}
final class PinterestAgentApiClient
{
    public function __construct(
        private PinterestConnection $connection,
        private $transport = null,
    ) {}
    public function dashboard(): array
    {
        $value = $this->request("dashboard", "GET");
        if (
            ($value["tenant_id"] ?? null) !== $this->connection->tenantId ||
            ($value["mode"] ?? null) !== $this->connection->profile
        ) {
            throw new \RuntimeException("Pinterest service identity mismatch");
        }
        return $value;
    }
    public function report(string $id): array
    {
        if (!preg_match('/^[a-f0-9]{20}$/D', $id)) {
            throw new \InvalidArgumentException("Choose a saved report");
        }
        return $this->request("reports/" . $id, "GET");
    }
    /** Product/stock change notice; the agent deduplicates by event_id. */
    public function productEvent(array $event, bool $blocking = true): array
    {
        if (!preg_match('/^[A-Za-z0-9_.:-]{8,120}$/D', (string) ($event["event_id"] ?? ""))) {
            throw new \InvalidArgumentException("Invalid product event identity");
        }
        return $this->request("events/product", "POST", $event, "", $blocking ? 5 : 2, $blocking);
    }
    /** Telemetry feed: GET /v1/tenants/{t}/events?after=<seq>&limit=<n> (viewer role). */
    public function events(int $after, int $limit = 500): array
    {
        return $this->request("events?after=" . max(0, $after) . "&limit=" . max(1, min(500, $limit)), "GET", [], "", 30);
    }
    /** GET /v1/tenants/{t}/token-health (viewer role). */
    public function tokenHealth(): array
    {
        return $this->request("token-health", "GET", [], "", 15);
    }
    /**
     * POST /v1/tenants/{t}/oauth (operator role): hand the authorization code to the agent, which exchanges and
     * stores the Pinterest tokens. The plugin never stores Pinterest tokens.
     */
    public function installOAuthGrant(string $code, string $redirectUri): array
    {
        if (!preg_match('/^[A-Za-z0-9._~-]{8,512}$/D', $code) || !str_starts_with($redirectUri, "https://")) {
            throw new \InvalidArgumentException("Invalid Pinterest authorization response");
        }
        return $this->request("oauth", "POST", ["grant" => "authorization_code", "code" => $code, "redirect_uri" => $redirectUri], "", 30);
    }
    public function command(string $command, array $payload, string $key): array
    {
        if (
            !preg_match('/^[a-z-]{2,40}$/D', $command) ||
            !preg_match('/^[A-Za-z0-9_-]{16,100}$/D', $key)
        ) {
            throw new \InvalidArgumentException("Invalid command identity");
        }
        return $this->request("commands/" . $command, "POST", $payload, $key);
    }
    private function request(
        string $path,
        string $method,
        array $payload = [],
        string $key = "",
        int $timeout = 90,
        bool $blocking = true,
    ): array {
        $url =
            $this->connection->baseUrl .
            "/v1/tenants/" .
            rawurlencode($this->connection->tenantId) .
            "/" .
            $path;
        $options = [
            "method" => $method,
            "timeout" => $timeout,
            "blocking" => $blocking,
            "redirection" => 0,
            "limit_response_size" => 5000001,
            "headers" => [
                "Authorization" =>
                    "Bearer " .
                    ($method === "GET"
                        ? $this->connection->viewerToken
                        : $this->connection->operatorToken),
                "Content-Type" => "application/json",
                "Accept" => "application/json",
            ],
        ];
        if ($method === "POST") {
            if ($key !== "") {
                $options["headers"]["Idempotency-Key"] = $key;
            }
            $options["body"] = wp_json_encode($payload);
        }
        if ($this->transport) {
            $response = ($this->transport)($url, $options);
        } elseif ($this->connection->loopback) {
            $response = wp_remote_request($url, $options);
        } else {
            $response = wp_safe_remote_request($url, $options);
        }
        if (is_wp_error($response)) {
            throw new \RuntimeException(
                "Pinterest connection interrupted. Refresh status before repeating an operation.",
            );
        }
        if (!$blocking) {
            return ["queued" => true];
        }
        $status = wp_remote_retrieve_response_code($response);
        $body = wp_remote_retrieve_body($response);
        if (!in_array($status, [200, 202], true) || strlen($body) > 5000000) {
            throw new \RuntimeException(
                "Pinterest service rejected the request. Refresh saved status and inspect the connection.",
            );
        }
        return json_decode($body, true, 64, JSON_THROW_ON_ERROR);
    }
}
