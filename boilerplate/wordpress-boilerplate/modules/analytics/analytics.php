<?php
/**
 * Analytics block.
 *
 * Injects one provider at a time. When the consent block is enabled and
 * respect_consent is on, provider scripts are emitted as inert text/plain
 * scripts carrying data-agency-consent="analytics"; the consent block promotes
 * them after an affirmative choice.
 */

declare(strict_types=1);

namespace Agency\Modules\Analytics;

if (!defined('ABSPATH')) {
    exit;
}

require_once __DIR__ . '/src/ecommerce-events.php';
require_once __DIR__ . '/src/ecommerce-tracking.php';

final class Plugin
{
    private static ?self $instance = null;

    private static bool $gtmNoscriptPrinted = false;

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public function boot(): void
    {
        if (!(bool) agency_config('analytics', 'enabled', true)) {
            return;
        }

        $provider = (string) agency_config('analytics', 'provider', 'none');
        if ($provider === 'none') {
            return;
        }

        add_action('wp_head', [$this, 'head'], 5);
        add_action('wp_footer', [$this, 'footer'], 20);
        add_action('wp_body_open', [$this, 'bodyOpen'], 1);
        add_action('init', [$this, 'registerEcommerce'], 20);
    }

    /**
     * GA4 ecommerce events for WooCommerce. Runs on init because
     * shouldTrack() needs the current user.
     */
    public function registerEcommerce(): void
    {
        if (!(bool) agency_config('analytics', 'ecommerce_events', true)
            || !EcommerceTracking::available()
            || !$this->shouldTrack()
        ) {
            return;
        }

        $url = function_exists('plugin_dir_url') ? plugin_dir_url(__FILE__) : '';
        (new EcommerceTracking($url, '1.1.0'))->register();
    }

    public function head(): void
    {
        if (!$this->shouldTrack()) {
            return;
        }

        $provider = (string) agency_config('analytics', 'provider', 'none');
        $gated = $this->isGated();

        switch ($provider) {
            case 'ga4':
                $this->ga4($gated);
                break;
            case 'gtm':
                $this->gtm($gated);
                break;
            case 'plausible':
                $this->plausible($gated);
                break;
            case 'custom':
                $this->custom($gated);
                break;
        }

        $this->helper($provider, $gated);
    }

    public function bodyOpen(): void
    {
        if (self::$gtmNoscriptPrinted || !$this->shouldTrack()) {
            return;
        }

        if ((string) agency_config('analytics', 'provider', 'none') !== 'gtm' || $this->isGated()) {
            return;
        }

        $container = $this->containerId();
        if ($container === '') {
            return;
        }

        printf(
            '<noscript><iframe src="%s" height="0" width="0" style="display:none;visibility:hidden" title="%s"></iframe></noscript>' . "\n",
            esc_url('https://www.googletagmanager.com/ns.html?id=' . rawurlencode($container)),
            esc_attr__('Google Tag Manager', 'agency-analytics')
        );
        self::$gtmNoscriptPrinted = true;
    }

    public function footer(): void
    {
        if (!$this->shouldTrack()) {
            return;
        }

        $provider = (string) agency_config('analytics', 'provider', 'none');

        if ($provider === 'gtm') {
            // Themes without wp_body_open still get the fallback, but never
            // before consent: a no-JS <noscript> cannot ask for consent.
            $this->bodyOpen();
        }

        if ($provider !== 'custom') {
            return;
        }

        $body = (string) agency_config('analytics', 'custom_body', '');
        if (trim($body) !== '') {
            // Trusted operator snippet from agency.config.json. It is not
            // escaped because it is markup; never put secrets in it.
            echo $body . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
        }
    }

    private function ga4(bool $gated): void
    {
        $id = $this->measurementId();
        if ($id === '') {
            agency_log('analytics', 'GA4 provider selected but measurement_id is invalid.');
            return;
        }

        $config = ['send_page_view' => true];
        if ((bool) agency_config('analytics', 'anonymize_ip', true)) {
            $config['anonymize_ip'] = true;
        }
        $configJson = wp_json_encode($config, JSON_UNESCAPED_SLASHES);
        if (!is_string($configJson)) {
            $configJson = '{}';
        }

        echo '<script>' . "\n";
        echo 'window.dataLayer = window.dataLayer || [];' . "\n";
        echo 'window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };' . "\n";
        echo 'window.gtag("js", new Date());' . "\n";
        printf('window.gtag("config", %s, %s);' . "\n", (string) wp_json_encode($id), $configJson);
        echo '</script>' . "\n";

        $this->externalScript(
            'https://www.googletagmanager.com/gtag/js?id=' . rawurlencode($id),
            $gated
        );
    }

    private function gtm(bool $gated): void
    {
        $id = $this->containerId();
        if ($id === '') {
            agency_log('analytics', 'GTM provider selected but container_id is invalid.');
            return;
        }

        echo '<script>' . "\n";
        echo 'window.dataLayer = window.dataLayer || [];' . "\n";
        echo 'window.dataLayer.push({"gtm.start": new Date().getTime(), "event": "gtm.js"});' . "\n";
        echo '</script>' . "\n";

        $this->externalScript(
            'https://www.googletagmanager.com/gtm.js?id=' . rawurlencode($id),
            $gated
        );
    }

    private function plausible(bool $gated): void
    {
        $domain = $this->plausibleDomain();
        if ($domain === '') {
            agency_log('analytics', 'Plausible provider selected but domain is invalid.');
            return;
        }

        $configured = trim((string) agency_config('analytics', 'script_url', ''));
        $url = $this->safeUrl($configured !== '' ? $configured : 'https://plausible.io/js/script.js');
        if ($url === '') {
            agency_log('analytics', 'Plausible script_url is not a valid http(s) URL.');
            return;
        }

        $attributes = [
            'src' => $url,
            'defer' => true,
            'data-domain' => $domain,
        ];

        echo '<script>window.plausible = window.plausible || function () { (window.plausible.q = window.plausible.q || []).push(arguments); };</script>' . "\n";
        echo $this->scriptTag($attributes, $gated) . "\n";
    }

    private function custom(bool $gated): void
    {
        $head = (string) agency_config('analytics', 'custom_head', '');
        if (trim($head) !== '') {
            echo $head . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
        }

        $configured = trim((string) agency_config('analytics', 'script_url', ''));
        if ($configured === '') {
            return;
        }

        $url = $this->safeUrl($configured);
        if ($url === '') {
            agency_log('analytics', 'Custom analytics script_url is not a valid http(s) URL.');
            return;
        }

        echo $this->scriptTag(['src' => $url, 'defer' => true], $gated) . "\n";
    }

    private function helper(string $provider, bool $gated): void
    {
        $providerJson = wp_json_encode($provider);
        $gatedJson = $gated ? 'true' : 'false';
        if (!is_string($providerJson)) {
            $providerJson = '"custom"';
        }

        $script = <<<'JS'
(function () {
  var provider = __PROVIDER__;
  var gated = __GATED__;
  function allowed() {
    if (!gated) { return true; }
    return !!(window.agencyConsent && typeof window.agencyConsent.allows === 'function' && window.agencyConsent.allows('analytics'));
  }
  function dispatch(name, params) {
    params = params || {};
    try {
      if (provider === 'ga4') {
        if (typeof window.gtag === 'function') { window.gtag('event', name, params); }
      } else if (provider === 'gtm') {
        window.dataLayer = window.dataLayer || [];
        var payload = { event: name };
        Object.keys(params).forEach(function (key) { payload[key] = params[key]; });
        window.dataLayer.push(payload);
      } else if (provider === 'plausible') {
        if (typeof window.plausible === 'function') { window.plausible(name, { props: params }); }
      } else {
        window.dispatchEvent(new CustomEvent('agency:track', { detail: { event: name, params: params } }));
      }
    } catch (error) {
      /* Analytics must never break the page. */
    }
  }
  window.agencyTrack = function (name, params) {
    name = String(name || '').slice(0, 100);
    if (!name || !allowed()) { return false; }
    dispatch(name, params || {});
    return true;
  };
  window.agencyTrack.provider = provider;
  window.agencyTrack.allowed = allowed;
})();
JS;

        $script = str_replace(
            ['__PROVIDER__', '__GATED__'],
            [$providerJson, $gatedJson],
            $script
        );

        echo '<script>' . "\n" . $script . "\n" . '</script>' . "\n";
    }

    /**
     * @param array<string, string|bool> $attributes
     */
    private function scriptTag(array $attributes, bool $gated): string
    {
        $parts = [];
        if ($gated) {
            $parts[] = 'type="text/plain"';
            $parts[] = 'data-agency-consent="analytics"';
        }

        foreach ($attributes as $name => $value) {
            if ($value === true) {
                $parts[] = esc_attr($name);
                continue;
            }
            $parts[] = sprintf('%s="%s"', esc_attr($name), esc_attr((string) $value));
        }

        return '<script ' . implode(' ', $parts) . '></script>';
    }

    private function shouldTrack(): bool
    {
        if ((bool) agency_config('analytics', 'track_logged_in', false)) {
            return true;
        }

        return !is_user_logged_in();
    }

    private function isGated(): bool
    {
        if (!(bool) agency_config('analytics', 'respect_consent', true)) {
            return false;
        }

        return function_exists('agency_module_enabled')
            && agency_module_enabled('consent')
            && (bool) agency_config('consent', 'enabled', true);
    }

    private function measurementId(): string
    {
        $value = strtoupper(trim((string) agency_config('analytics', 'measurement_id', '')));
        if (!preg_match('/^G-[A-Z0-9]{6,20}$/', $value)) {
            return '';
        }

        return $value;
    }

    private function containerId(): string
    {
        $value = strtoupper(trim((string) agency_config('analytics', 'container_id', '')));
        if (!preg_match('/^GTM-[A-Z0-9]{4,20}$/', $value)) {
            return '';
        }

        return $value;
    }

    private function plausibleDomain(): string
    {
        $value = strtolower(trim((string) agency_config('analytics', 'domain', '')));
        if ($value === '' || !preg_match('/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::\d{1,5})?$/', $value)) {
            return '';
        }

        return $value;
    }

    private function safeUrl(string $url): string
    {
        $url = esc_url_raw(trim($url));
        if ($url === '') {
            return '';
        }

        $scheme = wp_parse_url($url, PHP_URL_SCHEME);
        if (!is_string($scheme) || !in_array(strtolower($scheme), ['http', 'https'], true)) {
            return '';
        }

        return $url;
    }

    private function externalScript(string $url, bool $gated): void
    {
        echo $this->scriptTag(['src' => $url, 'async' => true], $gated) . "\n";
    }
}

Plugin::instance()->boot();
