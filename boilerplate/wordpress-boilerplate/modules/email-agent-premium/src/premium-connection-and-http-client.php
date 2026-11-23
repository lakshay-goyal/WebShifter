<?php

declare(strict_types=1);
namespace Agency\Modules\EmailAgentPremium;

interface PremiumHttpTransport
{
    public function request(string $method, string $url, array $headers, ?string $body): array;
}

final class WordPressPremiumHttpTransport implements PremiumHttpTransport
{
    public function request(string $method, string $url, array $headers, ?string $body): array
    {
        $options = ['method' => $method, 'headers' => $headers, 'timeout' => 55, 'redirection' => 0,
            'limit_response_size' => 20971521, 'sslverify' => true, 'reject_unsafe_urls' => true];
        if ($body !== null) {
            $options['body'] = $body;
        }
        $response = wp_safe_remote_request($url, $options);
        if (is_wp_error($response)) {
            throw new \RuntimeException('Premium service unavailable; command outcome may be unknown. No automatic replay.');
        }
        return ['status' => (int)wp_remote_retrieve_response_code($response),
            'body' => (string)wp_remote_retrieve_body($response)];
    }
}

final class PremiumConnection
{
    public function __construct(public readonly string $baseUrl, public readonly string $tenantId,
        private readonly string $operatorToken, private readonly string $snapshotToken,
        public readonly bool $serverEnabled, public readonly bool $completeEmailLedger,
        public readonly int $recordLimit = 5000)
    {
        if ($baseUrl !== '') {
            $url = parse_url($baseUrl);
            if (!$url || ($url['scheme'] ?? '') !== 'https' || empty($url['host']) || isset($url['user'])
                || isset($url['pass']) || isset($url['query']) || isset($url['fragment'])
                || (isset($url['port']) && $url['port'] !== 443) || preg_match('/[\x00-\x20]/', $baseUrl)) {
                throw new \InvalidArgumentException('Premium service must use an absolute credential-free HTTPS base URL.');
            }
        }
        if ($tenantId !== '' && !preg_match('/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/D', $tenantId)) {
            throw new \InvalidArgumentException('Invalid premium tenant ID.');
        }
        if ($recordLimit < 10 || $recordLimit > 20000) {
            throw new \InvalidArgumentException('Invalid premium record limit.');
        }
    }

    public function configured(): bool
    {
        return $this->baseUrl !== '' && $this->tenantId !== '' && strlen($this->operatorToken) >= 16
            && strlen($this->snapshotToken) >= 32;
    }
    public function headers(): array
    {
        if (!$this->configured()) {
            throw new \RuntimeException('Configure the site-specific premium service connection first.');
        }
        return ['Authorization' => 'Bearer '.$this->operatorToken, 'Accept' => 'application/json',
            'Content-Type' => 'application/json'];
    }
    public function verifySnapshotToken(string $authorization): bool
    {
        return $this->configured() && str_starts_with($authorization, 'Bearer ')
            && hash_equals($this->snapshotToken, substr($authorization, 7));
    }
    public function publicMetadata(): array
    {
        return ['configured' => $this->configured(), 'server_enabled' => $this->serverEnabled,
            'tenant_id' => $this->tenantId, 'service_url' => $this->baseUrl,
            'complete_email_ledger' => $this->completeEmailLedger, 'record_limit' => $this->recordLimit];
    }
}

final class PremiumApiClient
{
    public function __construct(private readonly PremiumConnection $connection,
        private readonly PremiumHttpTransport $transport = new WordPressPremiumHttpTransport()) {}

    /** Fixed operation names prevent this service becoming an arbitrary HTTP proxy. */
    public function execute(string $operation, array $input = []): array
    {
        $get = ['capabilities' => '/capabilities', 'dashboard' => '/dashboard', 'reports' => '/reports',
            'campaigns' => '/campaigns', 'audience' => '/audience', 'experiments' => '/experiments',
            'settings' => '/settings', 'sync' => '/sync-state'];
        $post = ['review' => '/run', 'draft' => '/campaigns', 'journeys' => '/journeys',
            'experiment-create' => '/experiments', 'settings-save' => '/settings',
            'sender-audit' => '/sender-audit', 'worker' => '/worker', 'erase' => '/privacy/erase',
            'retain' => '/privacy/retain', 'pause' => '/pause', 'resume' => '/resume',
            'erase-tenant' => '/privacy/erase-tenant'];
        $withId = ['campaign' => ['GET', '/campaigns/', ''], 'preview' => ['POST', '/campaigns/', '/preview'],
            'approve' => ['POST', '/campaigns/', '/approve'], 'queue' => ['POST', '/campaigns/', '/queue'],
            'cancel' => ['POST', '/campaigns/', '/cancel'], 'report' => ['GET', '/reports/', ''],
            'report-send' => ['POST', '/reports/', '/send'], 'experiment' => ['GET', '/experiments/', ''],
            'experiment-queue' => ['POST', '/experiments/', '/queue'], 'experiment-evaluate' => ['POST', '/experiments/', '/evaluate']];
        if (isset($get[$operation])) {
            $method = 'GET'; $path = $get[$operation];
        } elseif (isset($post[$operation])) {
            $method = 'POST'; $path = $post[$operation];
        } elseif (isset($withId[$operation])) {
            $id = (string)($input['id'] ?? '');
            if (!preg_match('/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,190}$/D', $id)) {
                throw new \InvalidArgumentException('Invalid premium record ID.');
            }
            [$method, $prefix, $suffix] = $withId[$operation];
            $path = $prefix.rawurlencode($id).$suffix; unset($input['id']);
        } else {
            throw new \InvalidArgumentException('Unsupported premium operation.');
        }
        $headers = $this->connection->headers();
        $encoded = $method === 'POST' ? json_encode($input === [] ? (object)[] : $input, JSON_THROW_ON_ERROR) : null;
        if ($encoded !== null && strlen($encoded) > 256000) {
            throw new \InvalidArgumentException('Premium request exceeds size limit.');
        }
        $response = $this->transport->request($method, rtrim($this->connection->baseUrl, '/').'/v1/tenants/'
            .rawurlencode($this->connection->tenantId).$path, $headers, $encoded);
        if (strlen($response['body']) > 20971520 || $response['status'] < 200 || $response['status'] >= 300) {
            throw new \RuntimeException('Premium service rejected or could not complete the request. Inspect service status before retrying.');
        }
        try {
            $value = json_decode($response['body'], true, 64, JSON_THROW_ON_ERROR);
        } catch (\JsonException $error) {
            throw new \RuntimeException('Premium service returned an invalid response.');
        }
        if (!is_array($value)) {
            throw new \RuntimeException('Premium service returned an invalid response.');
        }
        return $value;
    }
}
