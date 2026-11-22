<?php
declare(strict_types=1);
namespace Agency\Modules\WhatsAppAgentPremium;

/** Server-configured connection, never selected by a browser-supplied URL or client ID. */
final class PremiumServerConnection
{
    public function __construct(public readonly string $apiUrl, public readonly string $tenantId, public readonly string $viewerToken, public readonly string $operatorToken, public readonly string $feedToken)
    {
        $url = parse_url($apiUrl);
        if (!$url || ($url['scheme'] ?? '') !== 'https' || empty($url['host']) || isset($url['user']) || isset($url['pass']) || isset($url['query']) || isset($url['fragment']) || $url['host'] === 'localhost' || str_ends_with($url['host'], '.local') || str_ends_with($url['host'], '.localhost') || filter_var($url['host'], FILTER_VALIDATE_IP)) { throw new \InvalidArgumentException('Configure a public HTTPS Premium service URL'); }
        if (!preg_match('/^[a-z0-9][a-z0-9_-]{0,63}$/D', $tenantId)) { throw new \InvalidArgumentException('Configure a Premium client ID'); }
        $tokens = [$viewerToken, $operatorToken, $feedToken];
        if (count(array_unique($tokens)) !== 3 || min(array_map('strlen', $tokens)) < 32) { throw new \InvalidArgumentException('Configure three distinct server-only Premium tokens of at least 32 characters'); }
    }
}

/** Only allowlisted operations may reach this installation's fixed Premium tenant. */
final class TenantBoundPremiumApiClient
{
    public function __construct(private readonly PremiumServerConnection $connection) {}

    public function executeAllowedOperation(string $operationId, array $input, string $reviewer): mixed
    {
        $request = (new PremiumOperationRequestFactory($this->connection->tenantId, $reviewer))->createRequest($operationId, $input);
        $response = wp_safe_remote_request(rtrim($this->connection->apiUrl, '/') . '/tenants/' . rawurlencode($this->connection->tenantId) . '/' . $request['path'], [
            'method' => $request['method'], 'timeout' => 55, 'redirection' => 0, 'limit_response_size' => 5000001,
            'headers' => ['Authorization' => 'Bearer ' . ($request['method'] === 'GET' ? $this->connection->viewerToken : $this->connection->operatorToken), 'Content-Type' => 'application/json', 'Accept' => 'application/json'],
            'body' => $request['method'] === 'GET' ? null : wp_json_encode($request['body']),
        ]);
        if (is_wp_error($response)) { throw new \RuntimeException('Premium is unavailable; inspect the service audit log before retrying a send'); }
        $status = wp_remote_retrieve_response_code($response);
        if ($status < 200 || $status >= 300) { throw new \RuntimeException('Premium returned HTTP ' . $status . '; check the service audit log'); }
        $body = wp_remote_retrieve_body($response);
        if (strlen($body) > 5000000) { throw new \RuntimeException('Premium response exceeds dashboard size limit'); }
        return json_decode($body, true, 64, JSON_THROW_ON_ERROR);
    }
}
