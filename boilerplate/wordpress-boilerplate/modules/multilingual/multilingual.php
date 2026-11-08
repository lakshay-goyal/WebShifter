<?php
/**
 * Multilingual Helpers block.
 *
 * Provides lightweight locale routing, hreflang tags and a switcher. It does
 * not translate content or duplicate posts. When Polylang, WPML or qTranslate is
 * active the block defers to that plugin and only shows an admin notice.
 */

declare(strict_types=1);

namespace Agency\Modules\Multilingual;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private const COOKIE_LIFETIME = 2592000; // 30 days in seconds.

    private static ?self $instance = null;

    private ?string $requestedLocale = null;

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public function boot(): void
    {
        if (!(bool) agency_config('multilingual', 'enabled', false)) {
            return;
        }

        if ($this->hasMultilingualPlugin()) {
            add_action('admin_notices', [$this, 'renderDeferredNotice']);
            return;
        }

        add_action('init', [$this, 'captureRequestedLocale'], 5);
        add_action('init', [$this, 'registerShortcode']);
        add_action('wp_head', [$this, 'renderHreflang'], 5);
        add_action('template_redirect', [$this, 'maybeRedirect'], 5);
    }

    private function hasMultilingualPlugin(): bool
    {
        return function_exists('pll_current_language')
            || defined('ICL_SITEPRESS_VERSION')
            || class_exists('\SitePress')
            || defined('QTRANS_VERSION')
            || function_exists('qtranxf_getLanguage');
    }

    public function renderDeferredNotice(): void
    {
        if (!current_user_can('manage_options')) {
            return;
        }

        echo '<div class="notice notice-info"><p>';
        echo esc_html__('A multilingual plugin (Polylang, WPML or qTranslate) is active. The Agency Multilingual Helpers block is deferring to it: hreflang, locale routing and the switcher shortcode are disabled to avoid duplicate output.', 'agency-multilingual');
        echo '</p></div>';
    }

    public function registerShortcode(): void
    {
        add_shortcode('agency_language_switcher', [$this, 'renderSwitcher']);
    }

    public function captureRequestedLocale(): void
    {
        $raw = $_GET['agency_lang'] ?? null;
        if (!is_string($raw)) {
            return;
        }

        $entry = $this->matchLocale(sanitize_text_field(wp_unslash($raw)));
        if ($entry === null) {
            return;
        }

        $this->requestedLocale = $entry['locale'];
        $this->setLocaleCookie($entry['locale']);
    }

    public function maybeRedirect(): void
    {
        if ($this->requestedLocale !== null) {
            $entry = $this->findLocale($this->requestedLocale);
            if ($entry !== null) {
                $target = $entry['url'] !== '' ? $entry['url'] : $this->currentUrl();
                $target = remove_query_arg('agency_lang', $target);
                if ($target !== '') {
                    wp_redirect(esc_url_raw($target), 302);
                    exit;
                }
            }
            return;
        }

        if (!(bool) agency_config('multilingual', 'browser_redirect', false)) {
            return;
        }

        if (is_admin() || wp_doing_ajax() || (defined('REST_REQUEST') && REST_REQUEST)) {
            return;
        }

        if (is_feed() || is_robots() || is_404() || (!is_front_page() && !is_home())) {
            return;
        }

        $cookieName = $this->cookieName();
        if (isset($_COOKIE[$cookieName]) && is_string($_COOKIE[$cookieName]) && $_COOKIE[$cookieName] !== '') {
            return;
        }

        $header = $_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? '';
        if (!is_string($header) || $header === '') {
            return;
        }

        $entry = $this->matchAcceptLanguage(sanitize_text_field(wp_unslash(substr($header, 0, 500))));
        if ($entry === null || $entry['url'] === '') {
            return;
        }

        if ($this->normalizeCode($entry['locale']) === $this->normalizeCode($this->defaultLocale())) {
            return;
        }

        $this->setLocaleCookie($entry['locale']);
        wp_redirect(esc_url_raw($entry['url']), 302);
        exit;
    }

    public function renderHreflang(): void
    {
        if (!(bool) agency_config('multilingual', 'hreflang', true)) {
            return;
        }

        $locales = $this->locales();
        if ($locales === []) {
            return;
        }

        $defaultKey = $this->normalizeCode($this->defaultLocale());
        $defaultUrl = '';
        $printed = 0;

        foreach ($locales as $entry) {
            /**
             * Lets themes compute a per-page alternate URL instead of using the
             * static locale URL from configuration.
             *
             * @param string               $url
             * @param array<string, mixed> $entry
             * @param string               $currentUrl
             */
            $url = (string) apply_filters('agency_multilingual_locale_url', $entry['url'], $entry, $this->currentUrl());
            $url = esc_url_raw($url);
            if ($url === '') {
                continue;
            }

            $hreflang = str_replace('_', '-', $entry['locale']);
            printf(
                '<link rel="alternate" hreflang="%s" href="%s" />' . "\n",
                esc_attr($hreflang),
                esc_url($url)
            );
            $printed++;

            if ($this->normalizeCode($entry['locale']) === $defaultKey) {
                $defaultUrl = $url;
            }
        }

        if ($printed === 0) {
            return;
        }

        if ($defaultUrl === '') {
            $defaultEntry = $this->findLocale($this->defaultLocale());
            $defaultUrl = $defaultEntry !== null && $defaultEntry['url'] !== ''
                ? (string) apply_filters('agency_multilingual_locale_url', $defaultEntry['url'], $defaultEntry, $this->currentUrl())
                : home_url('/');
        }

        $defaultUrl = esc_url_raw($defaultUrl);
        if ($defaultUrl === '') {
            $defaultUrl = (string) home_url('/');
        }

        printf(
            '<link rel="alternate" hreflang="x-default" href="%s" />' . "\n",
            esc_url($defaultUrl)
        );
    }

    /**
     * @param array<string, mixed>|string $atts
     */
    public function renderSwitcher($atts = []): string
    {
        $atts = shortcode_atts([
            'style' => '',
            'class' => '',
        ], (array) $atts, 'agency_language_switcher');

        $style = sanitize_key((string) $atts['style']);
        if ($style === '') {
            $style = (string) agency_config('multilingual', 'switcher_style', 'list');
        }
        if (!in_array($style, ['list', 'dropdown'], true)) {
            $style = 'list';
        }

        $locales = $this->locales();
        if ($locales === []) {
            return '';
        }

        $current = $this->normalizeCode($this->currentLocale());
        $classes = ['agency-language-switcher', 'agency-language-switcher--' . $style];

        $extraClasses = preg_split('/\s+/', trim((string) $atts['class'])) ?: [];
        foreach ($extraClasses as $extra) {
            if ($extra !== '') {
                $classes[] = sanitize_html_class($extra);
            }
        }

        $class = implode(' ', array_filter($classes));
        $label = __('Language', 'agency-multilingual');

        if ($style === 'dropdown') {
            return $this->renderDropdown($locales, $current, $class, $label);
        }

        $html = '<ul class="' . esc_attr($class) . '" aria-label="' . esc_attr($label) . '">';
        foreach ($locales as $entry) {
            $key = $this->normalizeCode($entry['locale']);
            $html .= '<li class="agency-language-switcher__item' . ($key === $current ? ' is-current' : '') . '">';

            if ($key === $current) {
                $html .= '<span aria-current="true" lang="' . esc_attr(str_replace('_', '-', $entry['locale'])) . '">'
                    . esc_html($entry['label']) . '</span>';
            } else {
                $html .= '<a href="' . esc_url($this->switcherUrl($entry)) . '" hreflang="'
                    . esc_attr(str_replace('_', '-', $entry['locale'])) . '" lang="'
                    . esc_attr(str_replace('_', '-', $entry['locale'])) . '">'
                    . esc_html($entry['label']) . '</a>';
            }

            $html .= '</li>';
        }
        $html .= '</ul>';

        return $html;
    }

    /**
     * @param array<int, array<string, string>> $locales
     */
    private function renderDropdown(array $locales, string $current, string $class, string $label): string
    {
        static $counter = 0;
        $counter++;
        $id = 'agency-language-switcher-' . $counter;

        $html = '<form class="' . esc_attr($class) . ' agency-language-switcher__form" method="get" action="'
            . esc_url($this->currentUrl()) . '">';
        $html .= '<label class="screen-reader-text" for="' . esc_attr($id) . '">' . esc_html($label) . '</label>';
        $html .= '<select name="agency_lang" id="' . esc_attr($id) . '">';

        foreach ($locales as $entry) {
            $key = $this->normalizeCode($entry['locale']);
            $html .= '<option value="' . esc_attr($entry['locale']) . '"'
                . selected($current, $key, false) . '>'
                . esc_html($entry['label']) . '</option>';
        }

        $html .= '</select>';
        $html .= '<button type="submit">' . esc_html__('Go', 'agency-multilingual') . '</button>';
        $html .= '</form>';

        return $html;
    }

    /**
     * @param array<string, string> $entry
     */
    private function switcherUrl(array $entry): string
    {
        $base = $entry['url'] !== '' ? $entry['url'] : $this->currentUrl();

        return (string) add_query_arg('agency_lang', $entry['locale'], $base);
    }

    /**
     * @return array<int, array{locale:string, label:string, url:string}>
     */
    private function locales(): array
    {
        $raw = agency_config('multilingual', 'locales', []);
        if (!is_array($raw)) {
            return [];
        }

        $locales = [];
        $seen = [];

        foreach ($raw as $entry) {
            if (!is_array($entry) || !isset($entry['locale'])) {
                continue;
            }

            $locale = trim(sanitize_text_field((string) $entry['locale']));
            if (!preg_match('/^[A-Za-z]{2,3}([_-][A-Za-z0-9]{2,8})*$/', $locale)) {
                continue;
            }

            $key = $this->normalizeCode($locale);
            if (isset($seen[$key])) {
                continue;
            }

            $label = isset($entry['label']) ? trim(sanitize_text_field((string) $entry['label'])) : '';
            if ($label === '') {
                $label = $locale;
            }

            $url = isset($entry['url']) ? esc_url_raw((string) $entry['url']) : '';
            if ($url !== '') {
                $scheme = strtolower((string) wp_parse_url($url, PHP_URL_SCHEME));
                if (!in_array($scheme, ['http', 'https'], true)) {
                    $url = '';
                }
            }

            $seen[$key] = true;
            $locales[] = [
                'locale' => $locale,
                'label' => $label,
                'url' => $url,
            ];
        }

        /**
         * @param array<int, array{locale:string, label:string, url:string}> $locales
         */
        $locales = apply_filters('agency_multilingual_locales', $locales);

        return is_array($locales) ? array_values($locales) : [];
    }

    /**
     * @return array{locale:string, label:string, url:string}|null
     */
    private function findLocale(string $locale): ?array
    {
        return $this->matchLocale($locale);
    }

    /**
     * Exact locale match first, then a primary-language match when the requested
     * tag has no region. This avoids sending en-GB to an en_US-only site.
     *
     * @return array{locale:string, label:string, url:string}|null
     */
    private function matchLocale(string $value): ?array
    {
        $needle = $this->normalizeCode($value);
        if ($needle === '') {
            return null;
        }

        $locales = $this->locales();

        foreach ($locales as $entry) {
            if ($this->normalizeCode($entry['locale']) === $needle) {
                return $entry;
            }
        }

        if (str_contains($needle, '-')) {
            return null;
        }

        foreach ($locales as $entry) {
            $code = $this->normalizeCode($entry['locale']);
            if (explode('-', $code)[0] === $needle) {
                return $entry;
            }
        }

        return null;
    }

    /**
     * @return array{locale:string, label:string, url:string}|null
     */
    private function matchAcceptLanguage(string $header): ?array
    {
        $candidates = [];

        foreach (explode(',', $header) as $part) {
            $segments = explode(';', $part);
            $tag = trim($segments[0]);
            if ($tag === '' || $tag === '*') {
                continue;
            }

            $quality = 1.0;
            foreach (array_slice($segments, 1) as $segment) {
                if (preg_match('/^\s*q\s*=\s*(0(?:\.\d+)?|1(?:\.0+)?)\s*$/i', $segment, $matches)) {
                    $quality = (float) $matches[1];
                }
            }

            if ($quality <= 0) {
                continue;
            }

            $candidates[] = ['tag' => $tag, 'q' => $quality];
        }

        usort($candidates, static fn (array $a, array $b): int => $b['q'] <=> $a['q']);

        foreach ($candidates as $candidate) {
            $entry = $this->matchLocale($candidate['tag']);
            if ($entry !== null) {
                return $entry;
            }
        }

        return null;
    }

    private function defaultLocale(): string
    {
        $configured = trim((string) agency_config('multilingual', 'default_locale', ''));
        if (preg_match('/^[A-Za-z]{2,3}([_-][A-Za-z0-9]{2,8})*$/', $configured)) {
            return $configured;
        }

        return function_exists('get_locale') ? (string) get_locale() : 'en_US';
    }

    private function currentLocale(): string
    {
        if ($this->requestedLocale !== null) {
            return $this->requestedLocale;
        }

        $cookieName = $this->cookieName();
        $cookie = $_COOKIE[$cookieName] ?? '';
        if (is_string($cookie) && $cookie !== '') {
            $entry = $this->matchLocale($cookie);
            if ($entry !== null) {
                return $entry['locale'];
            }
        }

        return $this->defaultLocale();
    }

    private function cookieName(): string
    {
        $name = sanitize_key((string) agency_config('multilingual', 'cookie_name', 'agency_lang'));

        return $name !== '' ? $name : 'agency_lang';
    }

    private function setLocaleCookie(string $locale): void
    {
        $name = $this->cookieName();
        $_COOKIE[$name] = $locale;

        if (headers_sent()) {
            return;
        }

        $path = defined('COOKIEPATH') && COOKIEPATH !== '' ? COOKIEPATH : '/';
        $domain = defined('COOKIE_DOMAIN') && COOKIE_DOMAIN ? (string) COOKIE_DOMAIN : '';

        setcookie($name, $locale, [
            'expires' => time() + self::COOKIE_LIFETIME,
            'path' => $path,
            'domain' => $domain,
            'secure' => is_ssl(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    }

    private function currentUrl(): string
    {
        $uri = isset($_SERVER['REQUEST_URI']) ? wp_unslash((string) $_SERVER['REQUEST_URI']) : '/';
        $uri = str_replace(["\r", "\n"], '', $uri);

        return (string) esc_url_raw(home_url($uri !== '' ? $uri : '/'));
    }

    private function normalizeCode(string $code): string
    {
        return strtolower(str_replace('_', '-', trim($code)));
    }
}

Plugin::instance()->boot();
