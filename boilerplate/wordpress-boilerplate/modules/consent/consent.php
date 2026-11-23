<?php
/**
 * Consent block.
 *
 * Renders an accessible cookie dialog, stores category choices in a first-party
 * cookie mirrored to localStorage, exposes window.agencyConsent and activates
 * inert scripts that carry data-agency-consent="<category>".
 */

declare(strict_types=1);

namespace Agency\Modules\Consent;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private const VERSION = 1;

    private static ?self $instance = null;

    private static bool $assetsPrinted = false;

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public function boot(): void
    {
        if (!(bool) agency_config('consent', 'enabled', true)) {
            return;
        }

        add_action('init', [$this, 'registerShortcodes']);
        add_action('wp_footer', [$this, 'render'], 5);
    }

    public function registerShortcodes(): void
    {
        add_shortcode('agency_consent_settings', [$this, 'settingsShortcode']);
        add_shortcode('agency_consent_status', [$this, 'statusShortcode']);
    }

    public function settingsShortcode(): string
    {
        return sprintf(
            '<button type="button" class="agency-consent-settings" data-agency-consent-open aria-haspopup="dialog">%s</button>',
            esc_html((string) agency_config('consent', 'preferences_label', 'Preferences'))
        );
    }

    public function statusShortcode(): string
    {
        $consent = $this->readConsent();
        if ($consent === null) {
            $text = __('No cookie preference recorded.', 'agency-consent');
        } else {
            $labels = [];
            foreach ($this->categories() as $category) {
                if (!empty($consent['categories'][$category])) {
                    $labels[] = $this->categoryLabel($category);
                }
            }
            $text = sprintf(
                /* translators: %s: comma-separated consent categories. */
                __('Consent recorded: %s', 'agency-consent'),
                implode(', ', $labels)
            );
        }

        return sprintf(
            '<span class="agency-consent-status" data-agency-consent-status>%s</span>',
            esc_html($text)
        );
    }

    public function render(): void
    {
        if (is_admin() || is_feed()) {
            return;
        }

        $consent = $this->readConsent();
        $hasConsent = $consent !== null;
        $categories = $this->categories();
        $position = $this->position();
        $theme = $this->theme();
        $cookieName = $this->cookieName();
        $expiryDays = $this->expiryDays();
        $requireExplicit = (bool) agency_config('consent', 'require_explicit', false);

        $banner = $this->bannerMarkup($categories, $position, $theme, $requireExplicit, $hasConsent);

        echo "\n";
        echo '<style id="agency-consent-css">' . $this->css() . '</style>' . "\n";

        if ($hasConsent) {
            echo '<template id="agency-consent-template">' . $banner . '</template>' . "\n";
        } else {
            echo $banner . "\n";
        }

        $config = [
            'cookieName' => $cookieName,
            'expiryDays' => $expiryDays,
            'categories' => $categories,
            'requireExplicit' => $requireExplicit,
            'labels' => [
                'necessary' => $this->categoryLabel('necessary'),
                'analytics' => $this->categoryLabel('analytics'),
                'marketing' => $this->categoryLabel('marketing'),
            ],
            'strings' => [
                'noChoice' => __('No cookie preference recorded.', 'agency-consent'),
                'recorded' => __('Consent recorded: %s', 'agency-consent'),
            ],
        ];

        $json = wp_json_encode($config, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        if (!is_string($json) || $json === '') {
            $json = '{}';
        }
        $json = str_replace('</', '<\/', $json);

        $script = str_replace('__CONFIG__', $json, $this->script());

        echo '<script>' . "\n" . $script . "\n" . '</script>' . "\n";
    }

    /**
     * @param array<int, string> $categories
     */
    private function bannerMarkup(array $categories, string $position, string $theme, bool $requireExplicit, bool $hidden = false): string
    {
        $title = (string) agency_config('consent', 'title', 'Cookies');
        $message = (string) agency_config('consent', 'message', '');
        $accept = (string) agency_config('consent', 'accept_label', 'Accept all');
        $reject = (string) agency_config('consent', 'reject_label', 'Reject optional');
        $preferences = (string) agency_config('consent', 'preferences_label', 'Preferences');
        $policyUrl = trim((string) agency_config('consent', 'policy_url', '/privacy-policy/'));

        $optional = array_values(array_filter(
            $categories,
            static fn (string $category): bool => $category !== 'necessary'
        ));

        $html = sprintf(
            '<div class="agency-consent agency-consent--%s agency-consent--%s" id="agency-consent-banner" role="dialog" aria-labelledby="agency-consent-title" aria-describedby="agency-consent-message" data-position="%s" data-theme="%s"%s>',
            esc_attr($position),
            esc_attr($theme),
            esc_attr($position),
            esc_attr($theme),
            $hidden ? ' hidden' : ''
        );
        $html .= '<div class="agency-consent__panel">';
        $html .= sprintf('<h2 class="agency-consent__title" id="agency-consent-title">%s</h2>', esc_html($title));
        $html .= sprintf('<p class="agency-consent__message" id="agency-consent-message">%s</p>', nl2br(esc_html($message)));

        $html .= sprintf(
            '<div class="agency-consent__preferences" id="agency-consent-preferences"%s>',
            $requireExplicit ? '' : ' hidden'
        );
        $html .= sprintf(
            '<label class="agency-consent__category"><input type="checkbox" checked disabled /> <span>%s</span> <small>%s</small></label>',
            esc_html($this->categoryLabel('necessary')),
            esc_html__('Always on', 'agency-consent')
        );
        foreach ($optional as $category) {
            $html .= sprintf(
                '<label class="agency-consent__category"><input type="checkbox" value="1" data-agency-consent-category="%s" /> <span>%s</span></label>',
                esc_attr($category),
                esc_html($this->categoryLabel($category))
            );
        }
        $html .= '</div>';

        $html .= '<div class="agency-consent__actions">';
        $html .= sprintf(
            '<button type="button" class="agency-consent__button agency-consent__button--accept" data-agency-consent-action="accept">%s</button>',
            esc_html($accept)
        );
        $html .= sprintf(
            '<button type="button" class="agency-consent__button" data-agency-consent-action="reject">%s</button>',
            esc_html($reject)
        );
        $html .= sprintf(
            '<button type="button" class="agency-consent__button agency-consent__button--link" data-agency-consent-action="preferences" aria-expanded="%s" aria-controls="agency-consent-preferences">%s</button>',
            $requireExplicit ? 'true' : 'false',
            esc_html($preferences)
        );
        $html .= sprintf(
            '<button type="button" class="agency-consent__button agency-consent__button--save" data-agency-consent-action="save"%s>%s</button>',
            $requireExplicit ? '' : ' hidden',
            esc_html__('Save preferences', 'agency-consent')
        );
        $html .= '</div>';

        if ($policyUrl !== '') {
            $html .= sprintf(
                '<a class="agency-consent__link" href="%s">%s</a>',
                esc_url($policyUrl),
                esc_html__('Privacy policy', 'agency-consent')
            );
        }

        $html .= '<p class="agency-consent__status" role="status" aria-live="polite" data-agency-consent-status></p>';
        $html .= '</div></div>';

        return $html;
    }

    /**
     * @return array<int, string>
     */
    private function categories(): array
    {
        $allowed = ['necessary', 'analytics', 'marketing'];
        $configured = (array) agency_config('consent', 'categories', $allowed);
        $categories = [];

        foreach ($configured as $category) {
            if (!is_scalar($category)) {
                continue;
            }
            $category = sanitize_key((string) $category);
            if (in_array($category, $allowed, true) && !in_array($category, $categories, true)) {
                $categories[] = $category;
            }
        }

        if (!in_array('necessary', $categories, true)) {
            array_unshift($categories, 'necessary');
        }

        return $categories;
    }

    private function position(): string
    {
        $position = (string) agency_config('consent', 'position', 'bottom');
        if (!in_array($position, ['bottom', 'bottom-left', 'bottom-right', 'center'], true)) {
            return 'bottom';
        }

        return $position;
    }

    private function theme(): string
    {
        $theme = (string) agency_config('consent', 'theme', 'light');
        if (!in_array($theme, ['light', 'dark', 'auto'], true)) {
            return 'light';
        }

        return $theme;
    }

    private function cookieName(): string
    {
        $name = sanitize_key((string) agency_config('consent', 'cookie_name', 'agency_consent'));

        return $name === '' ? 'agency_consent' : $name;
    }

    private function expiryDays(): int
    {
        $days = (int) agency_config('consent', 'expiry_days', 180);

        return max(1, min(730, $days));
    }

    private function categoryLabel(string $category): string
    {
        return match ($category) {
            'necessary' => __('Necessary', 'agency-consent'),
            'analytics' => __('Analytics', 'agency-consent'),
            'marketing' => __('Marketing', 'agency-consent'),
            default => ucfirst($category),
        };
    }

    /**
     * @return array{version:int, categories:array<string, bool>, ts:string}|null
     */
    private function readConsent(): ?array
    {
        $name = $this->cookieName();
        if (!isset($_COOKIE[$name]) || !is_string($_COOKIE[$name])) {
            return null;
        }

        $raw = rawurldecode(wp_unslash($_COOKIE[$name]));
        $data = json_decode($raw, true);
        if (!is_array($data) || !isset($data['categories']) || !is_array($data['categories'])) {
            return null;
        }

        $categories = [];
        foreach ($this->categories() as $category) {
            $categories[$category] = $category === 'necessary'
                ? true
                : !empty($data['categories'][$category]);
        }

        return [
            'version' => self::VERSION,
            'categories' => $categories,
            'ts' => isset($data['ts']) && is_string($data['ts']) ? sanitize_text_field($data['ts']) : '',
        ];
    }

    private function css(): string
    {
        return <<<'CSS'
.agency-consent{position:fixed;z-index:99999;left:0;right:0;bottom:0;box-sizing:border-box;padding:18px;background:var(--agency-ui-color-surface,#ffffff);color:var(--agency-ui-color-text,#17231d);border-top:1px solid var(--agency-ui-color-border,#e2dfd8);box-shadow:0 -8px 30px rgba(23,35,29,.14);font:15px/1.5 var(--agency-ui-font-body,Inter,"SF Pro Text",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif)}
.agency-consent[hidden]{display:none!important}
.agency-consent *{box-sizing:border-box}
.agency-consent--bottom-left,.agency-consent--bottom-right{bottom:18px;right:auto;left:18px;max-width:420px;border:1px solid var(--agency-ui-color-border,#e2dfd8);border-radius:var(--agency-ui-radius-card,12px);box-shadow:0 12px 32px rgba(23,35,29,.14)}
.agency-consent--bottom-right{left:auto;right:18px}
.agency-consent--center{top:50%;left:50%;right:auto;bottom:auto;width:calc(100% - 36px);max-width:560px;transform:translate(-50%,-50%);border:1px solid var(--agency-ui-color-border,#e2dfd8);border-radius:var(--agency-ui-radius-card,12px);box-shadow:0 18px 40px -12px rgba(23,35,29,.18)}
.agency-consent__panel{max-width:960px;margin:0 auto}
.agency-consent--bottom-left .agency-consent__panel,.agency-consent--bottom-right .agency-consent__panel,.agency-consent--center .agency-consent__panel{max-width:none}
.agency-consent__title{margin:0 0 6px;font-size:1.125rem;line-height:1.3}
.agency-consent__message{margin:0;max-width:70ch}
.agency-consent__preferences{margin-top:14px;display:grid;gap:8px}
.agency-consent__preferences[hidden]{display:none!important}
.agency-consent__category{display:flex;align-items:center;gap:8px;cursor:pointer}
.agency-consent__category small{opacity:.72}
.agency-consent__actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.agency-consent__button{appearance:none;border:1px solid var(--agency-ui-color-border-strong,#8a928c);border-radius:var(--agency-ui-radius-control,8px);background:transparent;color:inherit;padding:9px 14px;font:inherit;font-weight:600;cursor:pointer;transition:background-color 120ms ease,border-color 120ms ease}
.agency-consent__button:hover{background:var(--agency-ui-color-surface-subtle,#f2f0eb)}
.agency-consent__button:focus-visible{outline:3px solid var(--agency-ui-color-action,#126747);outline-offset:2px}
.agency-consent__button--accept{background:var(--agency-ui-color-action,#126747);border-color:var(--agency-ui-color-action,#126747);color:var(--agency-ui-color-on-action,#ffffff)}
.agency-consent__button--accept:hover{background:var(--agency-ui-color-action-hover,#0b5239);border-color:var(--agency-ui-color-action-hover,#0b5239)}
.agency-consent__button--link{border-color:transparent;text-decoration:underline;padding-left:4px;padding-right:4px}
.agency-consent__button[hidden]{display:none!important}
.agency-consent__link{display:inline-block;margin-top:10px;color:inherit}
.agency-consent__status{margin:8px 0 0;min-height:1.2em;font-size:13px;opacity:.8}
.agency-consent--dark{background:#09090b;color:#fafafa;border-color:#27272a}
.agency-consent--dark .agency-consent__button{border-color:#3f3f46}
.agency-consent--dark .agency-consent__button:hover{background:#18181b}
.agency-consent--dark .agency-consent__button--accept{background:#126747;border-color:#126747;color:#ffffff}
.agency-consent--dark .agency-consent__button--accept:hover{background:#0b5239;border-color:#0b5239}
@media (prefers-color-scheme:dark){.agency-consent--auto{background:#09090b;color:#fafafa;border-color:#27272a}.agency-consent--auto .agency-consent__button{border-color:#3f3f46}.agency-consent--auto .agency-consent__button--accept{background:#126747;border-color:#126747;color:#ffffff}}
@media (prefers-color-scheme:light){.agency-consent--auto{background:#ffffff;color:#17231d}}
@media (max-width:480px){.agency-consent{padding:14px}.agency-consent--bottom-left,.agency-consent--bottom-right{left:10px;right:10px;max-width:none;bottom:10px}.agency-consent--center{width:calc(100% - 20px)}}
CSS;
    }

    private function script(): string
    {
        return <<<'JS'
(function () {
  var config = __CONFIG__;
  var state = null;
  var lastFocus = null;

  function readCookie() {
    var prefix = config.cookieName + '=';
    var parts = document.cookie ? document.cookie.split(';') : [];
    for (var i = 0; i < parts.length; i += 1) {
      var part = parts[i].replace(/^\s+/, '');
      if (part.indexOf(prefix) === 0) { return part.slice(prefix.length); }
    }
    return '';
  }

  function parse(raw) {
    if (!raw) { return null; }
    try {
      var data = JSON.parse(decodeURIComponent(raw));
      if (!data || typeof data !== 'object' || !data.categories || typeof data.categories !== 'object') { return null; }
      return data;
    } catch (error) {
      return null;
    }
  }

  function normalize(data) {
    var categories = {};
    config.categories.forEach(function (category) {
      categories[category] = category === 'necessary' ? true : !!(data && data.categories && data.categories[category]);
    });
    return {
      version: 1,
      categories: categories,
      ts: (data && typeof data.ts === 'string' && data.ts) ? data.ts : new Date().toISOString()
    };
  }

  function read() {
    var fromCookie = parse(readCookie());
    if (fromCookie) { return normalize(fromCookie); }
    try {
      var stored = window.localStorage.getItem(config.cookieName);
      var fromStorage = parse(stored);
      if (fromStorage) { return normalize(fromStorage); }
    } catch (error) {
      /* localStorage can be blocked; the cookie remains authoritative. */
    }
    return null;
  }

  function write(consent) {
    var raw = JSON.stringify(consent);
    var maxAge = Math.max(1, config.expiryDays) * 86400;
    var cookie = config.cookieName + '=' + encodeURIComponent(raw) + ';path=/;max-age=' + maxAge + ';SameSite=Lax';
    if (window.location.protocol === 'https:') { cookie += ';Secure'; }
    document.cookie = cookie;
    try { window.localStorage.setItem(config.cookieName, raw); } catch (error) { /* ignore quota/blocked storage */ }
  }

  function emit(consent) {
    var detail = { consent: consent, categories: consent.categories };
    try {
      document.dispatchEvent(new CustomEvent('agency:consent', { detail: detail }));
      window.dispatchEvent(new CustomEvent('agency:consent', { detail: detail }));
    } catch (error) {
      /* Older browsers without CustomEvent still get the cookie and API. */
    }
  }

  function banner() {
    var existing = document.getElementById('agency-consent-banner');
    if (existing) { return existing; }
    var template = document.getElementById('agency-consent-template');
    if (template && template.content) {
      document.body.appendChild(template.content.cloneNode(true));
      return document.getElementById('agency-consent-banner');
    }
    return null;
  }

  function boxes() {
    var el = banner();
    return el ? el.querySelectorAll('[data-agency-consent-category]') : [];
  }

  function paint(consent) {
    Array.prototype.forEach.call(boxes(), function (box) {
      var category = box.getAttribute('data-agency-consent-category');
      box.checked = !!(consent && consent.categories && consent.categories[category]);
    });
  }

  function updateStatus() {
    var nodes = document.querySelectorAll('[data-agency-consent-status]');
    Array.prototype.forEach.call(nodes, function (node) {
      if (!state) {
        node.textContent = config.strings.noChoice;
        return;
      }
      var names = [];
      config.categories.forEach(function (category) {
        if (state.categories[category]) {
          names.push(config.labels[category] || category);
        }
      });
      node.textContent = config.strings.recorded.replace('%s', names.join(', '));
    });
  }

  function activateScripts() {
    var scripts = document.querySelectorAll('script[type="text/plain"][data-agency-consent]');
    Array.prototype.forEach.call(scripts, function (source) {
      if (source.getAttribute('data-agency-consent-activated') === '1') { return; }
      var category = source.getAttribute('data-agency-consent');
      if (!category || !api.allows(category)) { return; }
      var replacement = document.createElement('script');
      Array.prototype.forEach.call(source.attributes, function (attribute) {
        if (attribute.name === 'type' || attribute.name === 'data-agency-consent' || attribute.name === 'data-agency-consent-activated') { return; }
        try { replacement.setAttribute(attribute.name, attribute.value); } catch (error) { /* ignore invalid attribute */ }
      });
      replacement.setAttribute('data-agency-consent-activated', '1');
      if (!source.getAttribute('src') && source.textContent) {
        replacement.textContent = source.textContent;
      }
      source.setAttribute('data-agency-consent-activated', '1');
      if (source.parentNode) {
        source.parentNode.insertBefore(replacement, source.nextSibling);
      }
    });
  }

  function setPreferencesOpen(open) {
    var el = banner();
    if (!el) { return; }
    var panel = el.querySelector('#agency-consent-preferences');
    var button = el.querySelector('[data-agency-consent-action="preferences"]');
    var save = el.querySelector('[data-agency-consent-action="save"]');
    if (panel) { panel.hidden = !open; }
    if (button) { button.setAttribute('aria-expanded', open ? 'true' : 'false'); }
    if (save) { save.hidden = !open; }
  }

  function show(preferences) {
    var el = banner();
    if (!el) { return; }
    lastFocus = document.activeElement;
    paint(state);
    el.hidden = false;
    setPreferencesOpen(!!preferences);
    updateStatus();
    var focusTarget = el.querySelector('[data-agency-consent-action="accept"]') || el;
    if (focusTarget && typeof focusTarget.focus === 'function') {
      window.setTimeout(function () { focusTarget.focus(); }, 0);
    }
  }

  function hide() {
    var el = banner();
    if (!el) { return; }
    el.hidden = true;
    if (lastFocus && typeof lastFocus.focus === 'function') {
      lastFocus.focus();
    }
  }

  function choose(all) {
    var categories = {};
    config.categories.forEach(function (category) {
      categories[category] = category === 'necessary' ? true : all;
    });
    return normalize({ categories: categories });
  }

  function set(value, close) {
    var incoming = value && value.categories ? value.categories : (value || {});
    var categories = {};
    config.categories.forEach(function (category) {
      categories[category] = category === 'necessary' ? true : !!incoming[category];
    });
    state = normalize({ categories: categories });
    write(state);
    paint(state);
    updateStatus();
    emit(state);
    activateScripts();
    if (close) { hide(); }
    return state;
  }

  var api = {
    get: function () {
      if (!state) { return null; }
      return { version: state.version, categories: Object.assign({}, state.categories), ts: state.ts };
    },
    allows: function (category) {
      if (category === 'necessary') { return true; }
      return !!(state && state.categories && state.categories[category] === true);
    },
    set: function (value) {
      return set(value, true);
    },
    open: function () {
      show(true);
    }
  };

  window.agencyConsent = api;

  document.addEventListener('click', function (event) {
    var opener = event.target && event.target.closest ? event.target.closest('[data-agency-consent-open]') : null;
    if (opener) {
      event.preventDefault();
      show(true);
      return;
    }

    var button = event.target && event.target.closest ? event.target.closest('[data-agency-consent-action]') : null;
    if (!button) { return; }
    var action = button.getAttribute('data-agency-consent-action');
    if (action === 'accept') {
      set(choose(true), true);
    } else if (action === 'reject') {
      set(choose(false), true);
    } else if (action === 'preferences') {
      var panel = document.getElementById('agency-consent-preferences');
      setPreferencesOpen(panel ? panel.hidden : false);
    } else if (action === 'save') {
      var values = {};
      Array.prototype.forEach.call(boxes(), function (box) {
        values[box.getAttribute('data-agency-consent-category')] = box.checked;
      });
      set(values, true);
    }
  });

  document.addEventListener('keydown', function (event) {
    var el = banner();
    if (!el || el.hidden) { return; }
    if (event.key === 'Escape' && state) {
      event.preventDefault();
      hide();
      return;
    }
    if (event.key !== 'Tab') { return; }
    var nodes = el.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])');
    var focusable = Array.prototype.filter.call(nodes, function (node) {
      return node.offsetWidth > 0 || node.offsetHeight > 0;
    });
    if (!focusable.length) { return; }
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  var stored = read();
  if (stored) {
    state = stored;
    write(state);
    makeReady();
  } else {
    makeReady();
    show(config.requireExplicit);
  }

  function makeReady() {
    updateStatus();
    activateScripts();
    if (state) { emit(state); }
  }
})();
JS;
    }
}

Plugin::instance()->boot();
