<?php

declare(strict_types=1);

namespace Agency\Agents;

/**
 * Authenticated encryption for client-entered secrets (API keys, webhook secrets, service tokens).
 *
 * The key never derives from WordPress salts, so rotating AUTH_KEY/SECURE_AUTH_KEY does not lock the client out:
 *  1. AGENCY_AGENTS_ENCRYPTION_KEY (wp-config constant or environment variable, base64 of 32 bytes) wins when set.
 *     Keeping the key outside the database means a database dump alone does not reveal secrets.
 *  2. Otherwise a random 32-byte key is generated once and stored in the non-autoloaded option
 *     agency_agents_encryption_key. It survives salt rotation and site moves; it protects against secrets showing up
 *     in options exports and screenshots, not against an attacker with full database access.
 * Each ciphertext carries the key id, so a value written under the stored key still decrypts after a constant is
 * introduced; it is re-encrypted with the primary key on the next save.
 *
 * Format: v1s.<kid>.<nonce>.<ciphertext> (libsodium XChaCha20-Poly1305) or v1o.<kid>.<iv>.<tag>.<ciphertext>
 * (OpenSSL AES-256-GCM). The context (module.key) is bound as associated data.
 */
final class AgentSecretBox
{
    public const OPTION = 'agency_agents_encryption_key';
    public const CONSTANT = 'AGENCY_AGENTS_ENCRYPTION_KEY';

    /** @var null|array<string,string> kid => raw key; test seam */
    public static ?array $keysOverride = null;

    /** @return array<string,string> kid => raw 32-byte key, primary first */
    public static function keys(bool $create = true): array
    {
        if (self::$keysOverride !== null) {
            return self::$keysOverride;
        }
        $keys = [];
        $configured = defined(self::CONSTANT) ? (string) constant(self::CONSTANT) : (string) getenv(self::CONSTANT);
        if ($configured !== '') {
            $raw = base64_decode($configured, true);
            $raw = $raw !== false && strlen($raw) === 32 ? $raw : hash('sha256', $configured, true);
            $keys[self::kid($raw)] = $raw;
        }
        $stored = function_exists('get_option') ? get_option(self::OPTION, '') : '';
        $raw = is_string($stored) && $stored !== '' ? base64_decode($stored, true) : false;
        if (($raw === false || strlen($raw) !== 32) && $create && !$keys && function_exists('add_option')) {
            $candidate = random_bytes(32);
            add_option(self::OPTION, base64_encode($candidate), '', false);
            $again = base64_decode((string) get_option(self::OPTION, ''), true);
            $raw = $again !== false && strlen($again) === 32 ? $again : $candidate;
        }
        if ($raw !== false && strlen((string) $raw) === 32) {
            $keys += [self::kid((string) $raw) => (string) $raw];
        }
        if (!$keys) {
            throw new \RuntimeException('No encryption key is available for agent secrets.');
        }
        return $keys;
    }

    public static function kid(string $raw): string
    {
        return substr(hash('sha256', 'agency-agents-kid:' . $raw), 0, 8);
    }

    public static function source(): string
    {
        $configured = defined(self::CONSTANT) ? (string) constant(self::CONSTANT) : (string) getenv(self::CONSTANT);
        return $configured !== '' ? 'constant' : 'stored-option';
    }

    public static function encrypt(string $plain, string $context): string
    {
        $keys = self::keys();
        $kid = array_key_first($keys);
        $key = $keys[$kid];
        $ad = 'agency-agents:' . $context;
        if (function_exists('sodium_crypto_aead_xchacha20poly1305_ietf_encrypt')) {
            $nonce = random_bytes(SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES);
            $cipher = sodium_crypto_aead_xchacha20poly1305_ietf_encrypt($plain, $ad, $nonce, $key);
            return 'v1s.' . $kid . '.' . self::b64($nonce) . '.' . self::b64($cipher);
        }
        if (!function_exists('openssl_encrypt')) {
            throw new \RuntimeException('Install the sodium or OpenSSL PHP extension to store agent secrets.');
        }
        $iv = random_bytes(12);
        $tag = '';
        $cipher = openssl_encrypt($plain, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag, $ad);
        if ($cipher === false) {
            throw new \RuntimeException('Secret encryption failed.');
        }
        return 'v1o.' . $kid . '.' . self::b64($iv) . '.' . self::b64($tag) . '.' . self::b64($cipher);
    }

    /** @throws AgentSecretUnavailable when the key that wrote the value is gone or the value was tampered with */
    public static function decrypt(string $value, string $context): string
    {
        $parts = explode('.', $value);
        $keys = self::keys(false);
        $kid = $parts[1] ?? '';
        if (!isset($keys[$kid])) {
            throw new AgentSecretUnavailable('The encryption key that saved this secret is no longer available. Enter the secret again.');
        }
        $ad = 'agency-agents:' . $context;
        if ($parts[0] === 'v1s' && count($parts) === 4 && function_exists('sodium_crypto_aead_xchacha20poly1305_ietf_decrypt')) {
            $plain = sodium_crypto_aead_xchacha20poly1305_ietf_decrypt(self::unb64($parts[3]), $ad, self::unb64($parts[2]), $keys[$kid]);
        } elseif ($parts[0] === 'v1o' && count($parts) === 5 && function_exists('openssl_decrypt')) {
            $plain = openssl_decrypt(self::unb64($parts[4]), 'aes-256-gcm', $keys[$kid], OPENSSL_RAW_DATA, self::unb64($parts[2]), self::unb64($parts[3]), $ad);
        } else {
            throw new AgentSecretUnavailable('Unsupported secret format. Enter the secret again.');
        }
        if (!is_string($plain)) {
            throw new AgentSecretUnavailable('A saved secret could not be decrypted. Enter it again.');
        }
        return $plain;
    }

    /** True when the value was written with a key that is not the current primary key. */
    public static function needsReencryption(string $value): bool
    {
        $keys = self::keys(false);
        return (explode('.', $value)[1] ?? '') !== array_key_first($keys);
    }

    private static function b64(string $raw): string
    {
        return rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
    }

    private static function unb64(string $text): string
    {
        $raw = base64_decode(strtr($text, '-_', '+/'), true);
        if ($raw === false) {
            throw new AgentSecretUnavailable('A saved secret is corrupted. Enter it again.');
        }
        return $raw;
    }
}

final class AgentSecretUnavailable extends \RuntimeException
{
}
