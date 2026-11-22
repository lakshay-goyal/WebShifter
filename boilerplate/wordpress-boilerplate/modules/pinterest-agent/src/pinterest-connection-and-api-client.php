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
        if (
            !$parts ||
            ($parts["scheme"] ?? "") !== "https" ||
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
        );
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
    ): array {
        $url =
            $this->connection->baseUrl .
            "/v1/tenants/" .
            rawurlencode($this->connection->tenantId) .
            "/" .
            $path;
        $options = [
            "method" => $method,
            "timeout" => 90,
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
            $options["headers"]["Idempotency-Key"] = $key;
            $options["body"] = wp_json_encode($payload);
        }
        $response = $this->transport
            ? ($this->transport)($url, $options)
            : wp_safe_remote_request($url, $options);
        if (is_wp_error($response)) {
            throw new \RuntimeException(
                "Pinterest connection interrupted. Refresh status before repeating an operation.",
            );
        }
        $status = wp_remote_retrieve_response_code($response);
        $body = wp_remote_retrieve_body($response);
        if ($status !== 200 || strlen($body) > 5000000) {
            throw new \RuntimeException(
                "Pinterest service rejected the request. Refresh saved status and inspect the connection.",
            );
        }
        return json_decode($body, true, 64, JSON_THROW_ON_ERROR);
    }
}
