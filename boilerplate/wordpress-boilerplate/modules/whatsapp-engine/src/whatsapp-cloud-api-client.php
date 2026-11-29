<?php

declare(strict_types=1);

namespace Agency\Modules\WhatsAppEngine;

require_once __DIR__ . '/whatsapp-messaging-primitives.php';

/** Encrypt provider credentials, verify signatures and call the client-owned WhatsApp Cloud API. */
final class WhatsAppCloudApiClient
{

    private static function deriveWhatsAppCredentialEncryptionKey(): string
    {
        if (!defined('AUTH_KEY') || !defined('SECURE_AUTH_KEY') || !AUTH_KEY || !SECURE_AUTH_KEY || !function_exists('openssl_encrypt')) {
            throw new \RuntimeException('Configure unique WordPress auth salts and OpenSSL before saving WhatsApp credentials');
        } return hash('sha256', AUTH_KEY . SECURE_AUTH_KEY . get_current_blog_id(), true);
    }

    /**
     * Agency Agents key ('v2.' prefix) when available, so credentials survive WordPress salt rotation; otherwise the
     * legacy salt-derived AES-GCM format. Decryption accepts both, so existing sites keep working.
     */
    public static function encryptWhatsAppCloudApiCredentials(array $credentials): string
    {
        if (class_exists(\Agency\Agents\AgentSecretBox::class)) {
            return 'v2.' . \Agency\Agents\AgentSecretBox::encrypt((string) json_encode($credentials, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES), 'whatsapp.credentials');
        }
        $iv = random_bytes(12);
        $tag = '';
        $body = openssl_encrypt(wp_json_encode($credentials), 'aes-256-gcm', self::deriveWhatsAppCredentialEncryptionKey(), OPENSSL_RAW_DATA, $iv, $tag, (string) get_current_blog_id());
        if ($body === false) {
            throw new \RuntimeException('Credential encryption failed');
        } return implode('.', array_map('base64_encode', [$iv, $tag, $body]));
    }

    public static function decryptWhatsAppCloudApiCredentials(string $value): array
    {
        if (str_starts_with($value, 'v2.')) {
            if (!class_exists(\Agency\Agents\AgentSecretBox::class)) {
                throw new \RuntimeException('Saved credentials need the Agency Agents encryption key; reinstall Agency Agents');
            }
            try {
                $plain = \Agency\Agents\AgentSecretBox::decrypt(substr($value, 3), 'whatsapp.credentials');
            } catch (\Throwable) {
                throw new \RuntimeException('Saved credentials cannot be decrypted; reconnect WhatsApp');
            }
            return json_decode($plain, true, 512, JSON_THROW_ON_ERROR);
        }
        $parts = array_map(static fn ($s) => base64_decode($s, true), explode('.', $value));
        if (count($parts) !== 3 || in_array(false, $parts, true)) {
            throw new \RuntimeException('Saved credentials cannot be decrypted');
        } [$iv, $tag, $body] = $parts;
        $plain = openssl_decrypt($body, 'aes-256-gcm', self::deriveWhatsAppCredentialEncryptionKey(), OPENSSL_RAW_DATA, $iv, $tag, (string) get_current_blog_id());
        if ($plain === false) {
            throw new \RuntimeException('Saved credentials cannot be decrypted; check WordPress salts');
        } return json_decode($plain, true, 512, JSON_THROW_ON_ERROR);
    }

    public static function parseWhatsAppCloudApiCredentials(array $form, ?array $old = null): array
    {
        $c = [];
        foreach (['appId', 'wabaId', 'phoneId', 'apiVersion', 'token', 'appSecret'] as $key) {
            $c[$key] = trim((string) ($form[$key] ?? '')) ?: ($old[$key] ?? '');
        }
        $c['verifyToken'] = $old['verifyToken'] ?? bin2hex(random_bytes(24));
        foreach (['appId', 'wabaId', 'phoneId'] as $key) {
            if (!preg_match('/^\d{5,30}$/D', $c[$key])) {
                throw new \InvalidArgumentException('Supply valid Meta app, account and phone-number IDs');
            }
        }
        if (!preg_match('/^v\d{2}\.0$/D', $c['apiVersion']) || !preg_match('/^[\x21-\x7E]{20,4096}$/D', $c['token']) || !preg_match('/^[a-fA-F0-9]{32}$/D', $c['appSecret'])) {
            throw new \InvalidArgumentException('Supply a valid API version, system-user token and Meta app secret');
        } return $c;
    }

    public static function verifyMetaWhatsAppWebhookSignature(string $raw, string $signature, string $secret): bool
    {
        return (bool) preg_match('/^sha256=[a-f0-9]{64}$/D', $signature) && hash_equals('sha256=' . hash_hmac('sha256', $raw, $secret), $signature);
    }

    public static function requestWhatsAppGraphApi(array $c, string $path, string $method = 'GET', array $params = [], ?array $body = null): array
    {
        if (!preg_match('/^v\d{2}\.0$/D', $c['apiVersion']) || ($path !== 'debug_token' && !preg_match('~^\d{5,30}(/(phone_numbers|messages|subscribed_apps|message_templates))?$~D', $path))) {
            throw new \InvalidArgumentException('Invalid Meta endpoint');
        }
        $params['appsecret_proof'] = hash_hmac('sha256', $c['token'], $c['appSecret']);
        $url = 'https://graph.facebook.com/' . $c['apiVersion'] . '/' . $path . '?' . http_build_query($params);
        $args = ['method' => $method, 'timeout' => 15, 'redirection' => 0, 'headers' => ['Authorization' => 'Bearer ' . $c['token'], 'Content-Type' => 'application/json']];
        if ($body !== null) {
            $args['body'] = wp_json_encode($body);
        }
        $response = wp_remote_request($url, $args);
        if (is_wp_error($response)) {
            throw new \RuntimeException('Meta response was not confirmed. Check provider history before retrying.');
        }
        $status = wp_remote_retrieve_response_code($response);
        $decoded = json_decode(wp_remote_retrieve_body($response), true, 512, JSON_THROW_ON_ERROR);
        if ($status < 200 || $status >= 300 || !empty($decoded['error'])) {
            throw new \RuntimeException('Meta request failed (' . (int) ($decoded['error']['code'] ?? $status) . '). Check permissions and number registration.');
        } return $decoded;
    }

    public static function verifyWhatsAppBusinessAccountCredentials(array $c): string
    {
        $app = $c;
        $app['token'] = $c['appId'] . '|' . $c['appSecret'];
        $debug = self::requestWhatsAppGraphApi($app, 'debug_token', 'GET', ['input_token' => $c['token']]);
        $info = $debug['data'] ?? [];
        if (empty($info['is_valid']) || (string) ($info['app_id'] ?? '') !== $c['appId'] || array_diff(['whatsapp_business_management', 'whatsapp_business_messaging'], $info['scopes'] ?? []) || (!empty($info['expires_at']) && $info['expires_at'] * 1000 < WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds())) {
            throw new \RuntimeException('Token must belong to this app with WhatsApp management and messaging permissions');
        }
        $after = '';
        for ($i = 0; $i < 20; $i++) {
            $params = ['fields' => 'id,display_phone_number,verified_name', 'limit' => '100'];
            if ($after) {
                $params['after'] = $after;
            } $phones = self::requestWhatsAppGraphApi($c, $c['wabaId'] . '/phone_numbers', 'GET', $params);
            foreach ($phones['data'] ?? [] as $phone) {
                if ((string) $phone['id'] === $c['phoneId']) {
                    return (string) ($phone['display_phone_number'] ?? $c['phoneId']);
                }
            } $after = $phones['paging']['cursors']['after'] ?? '';
            if (!$after || empty($phones['paging']['next'])) {
                break;
            }
        }
        throw new \RuntimeException('Phone-number ID does not belong to the configured WhatsApp account');
    }

    public static function sendProviderMessage(array $credentials, array $payload): string
    {
        $result = self::requestWhatsAppGraphApi($credentials, $credentials['phoneId'] . '/messages', 'POST', [], $payload);
        if (empty($result['messages'][0]['id'])) {
            throw new \RuntimeException('Meta did not confirm message acceptance');
        } return (string) $result['messages'][0]['id'];
    }
}
