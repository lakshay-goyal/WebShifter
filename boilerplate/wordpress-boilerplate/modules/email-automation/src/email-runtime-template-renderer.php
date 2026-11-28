<?php

declare(strict_types=1);

namespace Agency\Modules\EmailAutomation;

/** A render failure whose message starts with a runtime profile error code. */
final class EmailRuntimeRenderException extends \RuntimeException
{
    public function __construct(public readonly string $errorCode, string $detail)
    {
        parent::__construct($errorCode . ': ' . $detail);
    }
}

/**
 * Render the email/2 runtime template language. Line-by-line port of
 * agents/email_agent/kit/lib/runtime-render.mjs; both must pass contracts/agency/email/render-vectors.json.
 */
final class EmailRuntimeTemplateRenderer
{
    public const OUTPUT_RE = '/\{\{\s*([a-zA-Z_][a-zA-Z0-9_.]*)\s*(?:\|\s*(url|money|date\s*:\s*"(short|long)"))?\s*(?:\|\s*default\s*:\s*"([^"]*)")?\s*\}\}/';
    private const TAG_RE = '/\{%[\s\S]*?%\}/';
    private const FOR_RE = '/^\{%\s*for\s+item\s+in\s+(cart|checkout|order)\.line_items\s+limit:\s*(\d{1,3})\s*%\}$/D';
    private const ENDFOR_RE = '/^\{%\s*endfor\s*%\}$/D';
    public const LOOP_ITEM_FIELDS = ['title', 'variant_title', 'quantity', 'price', 'image_url', 'url'];
    public const LOOP_ITEM_GUARANTEED = ['title', 'quantity', 'price', 'url'];
    public const LOOP_SOURCES = ['cart.line_items', 'checkout.line_items', 'order.line_items'];
    public const LOOP_LIMIT_MAX = 12;
    public const MONEY_SYMBOLS = ['USD' => '$', 'EUR' => '€', 'GBP' => '£', 'INR' => '₹', 'JPY' => '¥', 'AUD' => 'A$', 'CAD' => 'CA$', 'NZD' => 'NZ$'];
    public const ZERO_DECIMAL = ['JPY', 'KRW', 'VND', 'CLP', 'ISK'];
    public const HTML_ESCAPE = ['&' => '&amp;', '<' => '&lt;', '>' => '&gt;', '"' => '&quot;', "'" => '&#39;'];
    private const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    private const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    private const TAG_PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'amid'];

    private static function fail(string $code, string $detail): never
    {
        throw new EmailRuntimeRenderException($code, $detail);
    }

    public static function escapeHtml(string $value): string
    {
        return strtr($value, self::HTML_ESCAPE);
    }

    public static function formatMoney(mixed $value, mixed $currency): string
    {
        if (!is_scalar($value) || !preg_match('/^(-?)(\d{1,15})(?:\.(\d+))?$/D', trim((string) $value), $m)) {
            self::fail('invalid_money', 'not a decimal amount');
        }
        $code = strtoupper(trim(is_scalar($currency) ? (string) $currency : ''));
        if (!preg_match('/^[A-Z]{3}$/D', $code)) {
            self::fail('invalid_money', 'missing or invalid currency');
        }
        $decimals = in_array($code, self::ZERO_DECIMAL, true) ? 0 : 2;
        $frac = $m[3] ?? '';
        $units = (int) ($m[2] . str_pad(substr($frac, 0, $decimals), $decimals, '0'));
        if (($frac[$decimals] ?? '0') >= '5') {
            $units++;
        }
        $digits = str_pad((string) $units, $decimals + 1, '0', STR_PAD_LEFT);
        $intPart = $decimals ? substr($digits, 0, -$decimals) : $digits;
        $grouped = (string) preg_replace('/\B(?=(\d{3})+(?!\d))/', ',', $intPart);
        $amount = $decimals ? $grouped . '.' . substr($digits, -$decimals) : $grouped;
        $sign = $m[1] === '-' && $units !== 0 ? '-' : '';
        $symbol = self::MONEY_SYMBOLS[$code] ?? null;
        return $symbol !== null ? $sign . $symbol . $amount : $sign . $amount . ' ' . $code;
    }

    /** @return array{0:int,1:int,2:int} year, month, day in the timezone (date-only values are not converted). */
    public static function dateParts(mixed $value, string $timeZone = 'UTC'): array
    {
        $s = trim(is_scalar($value) ? (string) $value : '');
        $isDate = preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $s, $dm);
        $isTime = preg_match('/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,6})?)?(Z|([+-])(\d{2}):(\d{2}))$/D', $s, $tm);
        if (!$isDate && !$isTime) {
            self::fail('invalid_date', 'not an ISO 8601 date');
        }
        $m = $isDate ? $dm : $tm;
        [$y, $mo, $d] = [(int) $m[1], (int) $m[2], (int) $m[3]];
        if ($mo < 1 || $mo > 12 || $d < 1 || !checkdate($mo, $d, $y)) {
            self::fail('invalid_date', 'not a calendar date');
        }
        if ($isDate) {
            return [$y, $mo, $d];
        }
        [$h, $mi, $sec] = [(int) $tm[4], (int) $tm[5], (int) (($tm[6] ?? '') === '' ? 0 : $tm[6])];
        if ($h > 23 || $mi > 59 || $sec > 59) {
            self::fail('invalid_date', 'not a time of day');
        }
        $offset = $tm[7] === 'Z' ? 0 : ($tm[8] === '-' ? -1 : 1) * ((int) $tm[9] * 60 + (int) $tm[10]);
        $epoch = gmmktime($h, $mi, $sec, $mo, $d, $y) - $offset * 60;
        try {
            $local = (new \DateTimeImmutable('@' . $epoch))->setTimezone(new \DateTimeZone($timeZone));
        } catch (\Throwable) {
            self::fail('invalid_date', 'unknown timezone');
        }
        return [(int) $local->format('Y'), (int) $local->format('n'), (int) $local->format('j')];
    }

    public static function formatDate(mixed $value, string $kind, string $timeZone = 'UTC'): string
    {
        [$y, $mo, $d] = self::dateParts($value, $timeZone !== '' ? $timeZone : 'UTC');
        if ($kind === 'short') {
            return substr(self::MONTHS[$mo - 1], 0, 3) . " $d, $y";
        }
        if ($kind === 'long') {
            return self::WEEKDAYS[(int) gmdate('w', gmmktime(0, 0, 0, $mo, $d, $y))] . ', ' . self::MONTHS[$mo - 1] . " $d, $y";
        }
        self::fail('syntax', 'unknown date format');
    }

    private static function present(mixed $v): bool
    {
        return $v !== null && $v !== '' && is_scalar($v);
    }

    private static function scalarString(mixed $v): string
    {
        return is_bool($v) ? ($v ? 'true' : 'false') : (string) $v;
    }

    private static function checkNoStrayTokens(string $text): void
    {
        $rest = (string) preg_replace(self::OUTPUT_RE, '', $text);
        if (str_contains($rest, '{{') || str_contains($rest, '}}') || str_contains($rest, '{%') || str_contains($rest, '%}')) {
            self::fail('syntax', 'unsupported or unbalanced template token');
        }
    }

    /** Split into plain and loop segments and check the whole syntax before any value is substituted. */
    private static function segments(string $src): array
    {
        preg_match_all(self::TAG_RE, $src, $tags, PREG_OFFSET_CAPTURE);
        $segments = [];
        $cursor = 0;
        $open = null;
        foreach ($tags[0] as [$tag, $index]) {
            if (preg_match(self::FOR_RE, $tag, $fm)) {
                if ($open) {
                    self::fail('syntax', 'nested loops are not supported');
                }
                $limit = (int) $fm[2];
                if ($limit < 1 || $limit > self::LOOP_LIMIT_MAX) {
                    self::fail('syntax', 'loop limit must be 1 to ' . self::LOOP_LIMIT_MAX);
                }
                $segments[] = ['text' => substr($src, $cursor, $index - $cursor), 'loop' => null];
                $open = ['scope' => $fm[1], 'limit' => $limit, 'start' => $index + strlen($tag)];
            } elseif (preg_match(self::ENDFOR_RE, $tag)) {
                if (!$open) {
                    self::fail('syntax', 'endfor without for');
                }
                $segments[] = ['text' => substr($src, $open['start'], $index - $open['start']), 'loop' => $open];
                $open = null;
            } else {
                self::fail('syntax', 'unsupported tag');
            }
            $cursor = $index + strlen($tag);
        }
        if ($open) {
            self::fail('syntax', 'unclosed loop');
        }
        $segments[] = ['text' => substr($src, $cursor), 'loop' => null];
        foreach ($segments as $segment) {
            self::checkNoStrayTokens($segment['text']);
            preg_match_all(self::OUTPUT_RE, $segment['text'], $outputs);
            foreach ($outputs[1] as $path) {
                if (str_starts_with($path, 'item.') && (!$segment['loop'] || !in_array(substr($path, 5), self::LOOP_ITEM_FIELDS, true))) {
                    self::fail('syntax', "{{ $path }} outside a loop or not an item field");
                }
            }
        }
        return $segments;
    }

    /**
     * Syntax-check a template without values.
     * @return array{paths: list<string>, loops: list<string>, outputs: list<array{path:string,format:?string,default:?string,inLoop:bool}>}
     */
    public static function analyzeTemplate(string $template): array
    {
        $paths = [];
        $loops = [];
        $outputs = [];
        foreach (self::segments($template) as $segment) {
            if ($segment['loop']) {
                $loops[] = $segment['loop']['scope'] . '.line_items';
            }
            preg_match_all(self::OUTPUT_RE, $segment['text'], $all, PREG_SET_ORDER | PREG_UNMATCHED_AS_NULL);
            foreach ($all as $m) {
                $outputs[] = ['path' => $m[1], 'format' => $m[2] === null ? null : (str_starts_with($m[2], 'date') ? 'date' : $m[2]), 'default' => $m[4] ?? null, 'inLoop' => (bool) $segment['loop']];
                if (!str_starts_with($m[1], 'item.')) {
                    $paths[] = $m[1];
                }
            }
        }
        return ['paths' => array_values(array_unique($paths)), 'loops' => array_values(array_unique($loops)), 'outputs' => $outputs];
    }

    private static function renderOutputs(string $text, callable $lookup, array $values, bool $html, ?string $loopScope): string
    {
        return (string) preg_replace_callback(self::OUTPUT_RE, static function (array $m) use ($lookup, $values, $html, $loopScope): string {
            [$path, $fmt, $dateKind, $fallback] = [$m[1], $m[2], $m[3], $m[4] ?? null];
            $isItem = str_starts_with($path, 'item.');
            $raw = $lookup($path);
            $fromDefault = false;
            if (self::present($raw)) {
                $value = self::scalarString($raw);
            } elseif ($fallback !== null) {
                $value = $fallback;
                $fromDefault = true;
            } else {
                self::fail('missing_variable', $path);
            }
            if ($fmt === 'url') {
                if ($value !== '' && !preg_match('~^https://~i', $value)) {
                    self::fail('unsafe_url', $path);
                }
            } elseif ($fmt === 'money' && !$fromDefault) {
                $scope = $isItem ? (string) $loopScope : explode('.', $path)[0];
                $currency = self::present($values["$scope.currency"] ?? null) ? $values["$scope.currency"] : ($values['store.currency'] ?? null);
                $value = self::formatMoney($value, $currency);
            } elseif ($fmt !== null && str_starts_with($fmt, 'date') && !$fromDefault) {
                $value = self::formatDate($value, (string) $dateKind, self::present($values['store.timezone'] ?? null) ? (string) $values['store.timezone'] : 'UTC');
            }
            return $html ? self::escapeHtml($value) : $value;
        }, $text, -1, $count, PREG_UNMATCHED_AS_NULL);
    }

    /** @param array<string, mixed> $values flat dotted keys; <scope>.line_items is a list of item arrays */
    public static function render(string $template, array $values, bool $html): string
    {
        $own = static fn (string $k) => array_key_exists($k, $values) ? $values[$k] : null;
        $out = '';
        foreach (self::segments($template) as $segment) {
            if (!$segment['loop']) {
                $out .= self::renderOutputs($segment['text'], $own, $values, $html, null);
                continue;
            }
            $scope = $segment['loop']['scope'];
            $list = $own("$scope.line_items");
            if (!is_array($list) || !array_is_list($list)) {
                self::fail('missing_variable', "$scope.line_items");
            }
            foreach (array_slice($list, 0, $segment['loop']['limit']) as $item) {
                $lookup = static function (string $p) use ($item, $own) {
                    if (!str_starts_with($p, 'item.')) {
                        return $own($p);
                    }
                    return is_array($item) && array_key_exists(substr($p, 5), $item) ? $item[substr($p, 5)] : null;
                };
                $out .= self::renderOutputs($segment['text'], $lookup, $values, $html, $scope);
            }
        }
        return $out;
    }

    private static function hostOf(string $url): ?string
    {
        return preg_match('~^https?://([^/?#:]+)~i', $url, $m) ? (string) preg_replace('/^www\./', '', strtolower($m[1])) : null;
    }

    /** encodeURIComponent-compatible encoding. */
    private static function encodeComponent(string $v): string
    {
        return strtr(rawurlencode($v), ['%21' => '!', '%2A' => '*', '%27' => "'", '%28' => '(', '%29' => ')']);
    }

    private static function tagUrl(string $url, array $params, bool $html): string
    {
        $hash = strpos($url, '#');
        $base = $hash !== false ? substr($url, 0, $hash) : $url;
        $fragment = $hash !== false ? substr($url, $hash) : '';
        $q = strpos($base, '?');
        $query = $q !== false ? substr($base, $q + 1) : '';
        $existing = [];
        foreach (preg_split('/&amp;|&/', $query) ?: [] as $part) {
            if ($part !== '') {
                $existing[explode('=', $part)[0]] = true;
            }
        }
        $add = [];
        foreach (self::TAG_PARAMS as $key) {
            if (!isset($existing[$key])) {
                $add[] = $key . '=' . self::encodeComponent((string) $params[$key]);
            }
        }
        if (!$add) {
            return $url;
        }
        $sep = $html ? '&amp;' : '&';
        $joiner = $q === false ? '?' : (str_ends_with($base, '?') || str_ends_with($base, '&') || str_ends_with($base, '&amp;') ? '' : $sep);
        return $base . $joiner . implode($sep, $add) . $fragment;
    }

    /** Append UTM and amid parameters to links on the store's own domain (runtime profile `links`). */
    public static function tagStoreLinks(string $body, string $storeUrl, string $workflowId, string $stepId, string $messageId, bool $html): string
    {
        $store = self::hostOf($storeUrl);
        if (!$store) {
            return $body;
        }
        $params = ['utm_source' => 'agency', 'utm_medium' => 'email', 'utm_campaign' => $workflowId, 'utm_content' => $stepId, 'amid' => $messageId];
        if ($html) {
            return (string) preg_replace_callback('/(href\s*=\s*)(["\'])(.*?)\2/i', static fn (array $m) => self::hostOf($m[3]) === $store ? $m[1] . $m[2] . self::tagUrl($m[3], $params, true) . $m[2] : $m[0], $body);
        }
        return (string) preg_replace_callback('/https?:\/\/[^\s<>"\'()\[\]]+/i', static function (array $m) use ($store, $params): string {
            $trail = preg_match('/[.,;:!?]+$/D', $m[0], $t) ? $t[0] : '';
            $url = $trail !== '' ? substr($m[0], 0, -strlen($trail)) : $m[0];
            return self::hostOf($url) === $store ? self::tagUrl($url, $params, false) . $trail : $m[0];
        }, $body);
    }
}
