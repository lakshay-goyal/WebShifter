<?php

declare(strict_types=1);

namespace Agency\Agents;

/**
 * SPF, DKIM and DMARC check for the sending domain with dns_get_record(). Resend publishes SPF on the
 * send.<domain> bounce subdomain and DKIM at resend._domainkey.<domain>; a root SPF record is accepted too.
 */
final class EmailDomainAuthenticationCheck
{
    /** @var null|callable(string $host): list<string> test seam returning TXT strings */
    public static $resolver = null;

    /** @return list<string> */
    private static function txt(string $host): array
    {
        if (self::$resolver !== null) {
            return (array) (self::$resolver)($host);
        }
        if (!function_exists('dns_get_record')) {
            return [];
        }
        $records = @dns_get_record($host, DNS_TXT);
        $out = [];
        foreach (is_array($records) ? $records : [] as $record) {
            $out[] = isset($record['entries']) && is_array($record['entries']) ? implode('', $record['entries']) : (string) ($record['txt'] ?? '');
        }
        return $out;
    }

    public static function domainOf(string $address): string
    {
        $domain = strtolower(trim((string) substr(strrchr($address, '@') ?: '', 1)));
        return preg_match('/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/D', $domain) ? $domain : '';
    }

    /** @return array{domain:string, checks:array<string,array{pass:bool,host:string,record:string,help:string}>} */
    public static function check(string $fromAddress): array
    {
        $domain = self::domainOf($fromAddress);
        if ($domain === '') {
            return ['domain' => '', 'checks' => []];
        }
        $find = static function (array $hosts, string $prefix): array {
            foreach ($hosts as $host) {
                foreach (self::txt($host) as $txt) {
                    if (stripos(ltrim($txt), $prefix) === 0) {
                        return [$host, $txt];
                    }
                }
            }
            return [$hosts[0], ''];
        };
        [$spfHost, $spf] = $find(['send.' . $domain, $domain], 'v=spf1');
        [$dkimHost, $dkim] = $find(['resend._domainkey.' . $domain], 'p=');
        if ($dkim === '') {
            [$dkimHost, $dkim] = $find(['resend._domainkey.' . $domain], 'v=dkim1');
        }
        [$dmarcHost, $dmarc] = $find(['_dmarc.' . $domain], 'v=dmarc1');
        return ['domain' => $domain, 'checks' => [
            'spf' => ['pass' => $spf !== '' && !preg_match('/\s\+all\b/i', $spf), 'host' => $spfHost, 'record' => $spf, 'help' => 'Add the SPF (TXT v=spf1 …) record Resend shows for send.' . $domain . '.'],
            'dkim' => ['pass' => $dkim !== '', 'host' => $dkimHost, 'record' => $dkim !== '' ? substr($dkim, 0, 60) . (strlen($dkim) > 60 ? '…' : '') : '', 'help' => 'Add the DKIM TXT record Resend shows for resend._domainkey.' . $domain . '.'],
            'dmarc' => ['pass' => $dmarc !== '', 'host' => $dmarcHost, 'record' => $dmarc, 'help' => 'Add a TXT record at _dmarc.' . $domain . ', for example "v=DMARC1; p=none; rua=mailto:dmarc@' . $domain . '", then tighten the policy once reports look clean.'],
        ]];
    }
}
