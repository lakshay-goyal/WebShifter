<?php

declare(strict_types=1);

namespace Agency\Modules\MarketingData;

require_once __DIR__ . '/email-verified-event-dispatcher.php';

/**
 * Signed server-to-server storefront requests, with the same contract as the Shopify engine
 * (email-storefront-signed-request.server.ts) so one storefront signer works for both platforms:
 *
 *   X-Agency-Email-Signature: hex(HMAC-SHA256(bridge secret, exact raw request body))
 *
 * The body carries `timestamp` (milliseconds) and must be at most five minutes old. Browsers never hold the
 * secret or choose the customer ID: a headless front end's server signs the body after it has identified the
 * customer. Pure functions, so the standalone tests can run them without WordPress.
 */
final class EmailStorefrontSignedRequest
{
    public const HEADER = 'x-agency-email-signature';
    public const WINDOW_MS = 300000;
    public const REPLAY_TTL = 900;

    public static function sign(string $body, string $secret): string
    {
        return hash_hmac('sha256', $body, $secret);
    }

    /**
     * @param list<string> $secrets candidate secrets (blank ones are ignored)
     * @return int 0 when valid, else the HTTP status to answer (404 bridge off, 413 too large, 401 bad signature)
     */
    public static function verify(string $body, string $signature, array $secrets, int $maxBytes): int
    {
        $secrets = array_values(array_filter($secrets, static fn ($s) => is_string($s) && $s !== ''));
        if (!$secrets) {
            return 404;
        }
        if (strlen($body) > $maxBytes) {
            return 413;
        }
        $signature = strtolower(trim($signature));
        if (!preg_match('/^[a-f0-9]{64}$/D', $signature)) {
            return 401;
        }
        foreach ($secrets as $secret) {
            if (hash_equals(self::sign($body, $secret), $signature)) {
                return 0;
            }
        }
        return 401;
    }

    public static function isFresh(mixed $timestamp, int $nowMs): bool
    {
        return is_int($timestamp) && abs($nowMs - $timestamp) <= self::WINDOW_MS;
    }

    /** A positive WordPress user ID given as an integer or a digit string. */
    public static function positiveId(mixed $value): int
    {
        if (is_int($value)) {
            return max(0, $value);
        }
        return is_string($value) && preg_match('/^[1-9]\d{0,19}$/D', $value) ? (int) $value : 0;
    }

    /** Replays are refused for the signature window: keyed by the payload's own id, else by the signature. */
    public static function replayKey(string $route, array $payload, string $signature): string
    {
        $id = isset($payload['id']) && is_string($payload['id']) && $payload['id'] !== '' ? 'id:' . substr($payload['id'], 0, 200) : 'sig:' . strtolower($signature);
        return 'agency_mkt_signed_' . substr(hash('sha256', $route . '|' . $id), 0, 40);
    }

    /** The optional `shop` field must name this site when present (Shopify binds it to the verified shop). */
    public static function shopMatches(array $payload, string $siteHost): bool
    {
        return !array_key_exists('shop', $payload) || (is_string($payload['shop']) && $siteHost !== '' && strtolower($payload['shop']) === strtolower($siteHost));
    }
}

/** REST routes agency-marketing/v1/{events,notify-me,product-view}, registered in every email tier. */
final class EmailStorefrontSignedEndpoints
{
    public const NAMESPACE = 'agency-marketing/v1';
    /** route => body size cap (bytes), matching the Shopify routes. */
    public const ROUTES = ['/events' => 65536, '/notify-me' => 4096, '/product-view' => 8192];

    /** Setup-wizard value (encrypted in Agency Agents), else AGENCY_MARKETING_DATA_BRIDGE_SECRET from config/env. */
    public static function bridgeSecret(): string
    {
        if (function_exists('agency_agents_setting')) {
            return (string) agency_agents_setting('marketing-data', 'bridge_secret', '');
        }
        return function_exists('agency_setting') ? (string) agency_setting('marketing-data', 'bridge_secret', '') : '';
    }

    public function registerRoutes(): void
    {
        foreach (['/events' => 'receiveEvent', '/notify-me' => 'receiveNotifyMe', '/product-view' => 'receiveProductView'] as $route => $callback) {
            register_rest_route(self::NAMESPACE, $route, [
                'methods' => 'POST',
                'permission_callback' => fn (\WP_REST_Request $request) => $this->verifySignature($request, self::ROUTES[$route]),
                'callback' => [$this, $callback],
            ]);
        }
    }

    /** permission_callback: size cap and HMAC over the exact raw body, compared with hash_equals. */
    public function verifySignature(\WP_REST_Request $request, int $maxBytes): bool|\WP_Error
    {
        $status = EmailStorefrontSignedRequest::verify($request->get_body(), (string) $request->get_header(EmailStorefrontSignedRequest::HEADER), [self::bridgeSecret()], $maxBytes);
        if ($status === 0) {
            return true;
        }
        $messages = [404 => 'The storefront bridge is not configured.', 413 => 'Request body too large.', 401 => 'Invalid signature.'];
        return new \WP_Error('agency_email_bridge_rejected', $messages[$status] ?? 'Rejected.', ['status' => $status]);
    }

    /** @return array{0:?array,1:?\WP_REST_Response} parsed payload, or the response to answer */
    private function readFreshPayload(\WP_REST_Request $request, string $route): array
    {
        try {
            $payload = json_decode($request->get_body(), true, 32, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            return [null, new \WP_REST_Response(['error' => 'Invalid JSON.'], 400)];
        }
        $host = function_exists('home_url') ? (string) wp_parse_url(home_url(), PHP_URL_HOST) : '';
        if (!is_array($payload) || !EmailStorefrontSignedRequest::isFresh($payload['timestamp'] ?? null, (int) floor(microtime(true) * 1000)) || !EmailStorefrontSignedRequest::shopMatches($payload, $host)) {
            return [null, new \WP_REST_Response(['error' => 'Stale or invalid request.'], 400)];
        }
        $key = EmailStorefrontSignedRequest::replayKey($route, $payload, (string) $request->get_header(EmailStorefrontSignedRequest::HEADER));
        if (get_transient($key) !== false) {
            return [null, new \WP_REST_Response(['duplicate' => true], 200)];
        }
        set_transient($key, 1, EmailStorefrontSignedRequest::REPLAY_TTL);
        return [$payload, null];
    }

    private static function existingCustomer(mixed $value): int
    {
        $userId = EmailStorefrontSignedRequest::positiveId($value);
        return $userId && get_user_by('id', $userId) ? $userId : 0;
    }

    /** {customerId, event, subject, timestamp, values?, id?, shop?} → the tier-neutral verified event. */
    public function receiveEvent(\WP_REST_Request $request): \WP_REST_Response
    {
        [$payload, $response] = $this->readFreshPayload($request, '/events');
        if ($response) {
            return $response;
        }
        $userId = self::existingCustomer($payload['customerId'] ?? null);
        $event = is_string($payload['event'] ?? null) ? $payload['event'] : '';
        $subject = is_string($payload['subject'] ?? null) ? $payload['subject'] : '';
        $values = is_array($payload['values'] ?? null) ? $payload['values'] : [];
        if (!$userId || !EmailVerifiedEvents::isWellFormed($event, $userId, $subject, $values, EmailVerifiedEvents::STOREFRONT_EVENTS)) {
            return new \WP_REST_Response(['error' => 'Invalid event.'], 400);
        }
        return new \WP_REST_Response(['accepted' => EmailVerifiedEvents::dispatch($event, $userId, $subject, $values, 'signed-rest')], 200);
    }

    /** {customerId, productId, variantId?, timestamp} → back-in-stock subscription (variation when given). */
    public function receiveNotifyMe(\WP_REST_Request $request): \WP_REST_Response
    {
        [$payload, $response] = $this->readFreshPayload($request, '/notify-me');
        if ($response) {
            return $response;
        }
        $userId = self::existingCustomer($payload['customerId'] ?? null);
        $productId = EmailStorefrontSignedRequest::positiveId($payload['variantId'] ?? null) ?: EmailStorefrontSignedRequest::positiveId($payload['productId'] ?? null);
        if (!$userId || !$productId) {
            return new \WP_REST_Response(['error' => 'Invalid subscription.'], 400);
        }
        return new \WP_REST_Response(EmailVerifiedEvents::subscribeToBackInStock($userId, $productId), 200);
    }

    /** {customerId, productId | product:{id}, timestamp} → product.viewed (browse abandonment / premium "viewed"). */
    public function receiveProductView(\WP_REST_Request $request): \WP_REST_Response
    {
        [$payload, $response] = $this->readFreshPayload($request, '/product-view');
        if ($response) {
            return $response;
        }
        $userId = self::existingCustomer($payload['customerId'] ?? null);
        $productId = EmailStorefrontSignedRequest::positiveId($payload['productId'] ?? (is_array($payload['product'] ?? null) ? ($payload['product']['id'] ?? null) : null));
        $product = $productId && function_exists('wc_get_product') ? wc_get_product($productId) : null;
        if (!$userId || !$product) {
            return new \WP_REST_Response(['error' => 'Invalid product view.'], 400);
        }
        $values = ['product.id' => (string) $productId, 'product.title' => substr((string) $product->get_name(), 0, 2000), 'product.url' => substr((string) $product->get_permalink(), 0, 2000)];
        $recorded = EmailVerifiedEvents::dispatch('product.viewed', $userId, 'view:' . $productId . '-' . (int) $payload['timestamp'], $values, 'signed-rest');
        return new \WP_REST_Response(['recorded' => $recorded], 200);
    }
}
