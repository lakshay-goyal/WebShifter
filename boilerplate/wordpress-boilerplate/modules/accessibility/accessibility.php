<?php
/**
 * Accessibility Baseline block.
 *
 * Adds a skip link, keyboard focus styles, reduced-motion and touch-target CSS,
 * a language attribute fallback and optional external-link markers.
 */

declare(strict_types=1);

namespace Agency\Modules\Accessibility;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    public function boot(): void
    {
        if (!(bool) agency_config('accessibility', 'enabled', true)) {
            return;
        }

        if ((bool) agency_config('accessibility', 'skip_link', true)) {
            add_action('wp_body_open', [$this, 'renderSkipLink'], 1);
        }

        add_action('wp_head', [$this, 'renderStyles'], 99);

        if ((bool) agency_config('accessibility', 'fix_language_attributes', true)) {
            add_filter('language_attributes', [$this, 'filterLanguageAttributes']);
        }

        if ((bool) agency_config('accessibility', 'external_link_indicator', false)) {
            add_action('wp_footer', [$this, 'renderExternalLinkScript'], 99);
        }
    }

    public function renderSkipLink(): void
    {
        if (is_admin()) {
            return;
        }

        $target = (string) apply_filters('agency_accessibility_skip_target', '#content');
        if ($target === '' || $target[0] !== '#') {
            $target = '#content';
        }

        printf(
            '<a class="skip-link screen-reader-text" href="%s">%s</a>',
            esc_attr($target),
            esc_html__('Skip to content', 'agency-accessibility')
        );
    }

    public function renderStyles(): void
    {
        if (is_admin()) {
            return;
        }

        $css = '.screen-reader-text{border:0;clip:rect(1px,1px,1px,1px);clip-path:inset(50%);height:1px;margin:-1px;overflow:hidden;padding:0;position:absolute!important;width:1px;word-wrap:normal!important}.screen-reader-text:focus{background-color:#fff;border-radius:3px;box-shadow:0 0 2px 2px rgba(0,0,0,.6);clip:auto!important;clip-path:none;color:#111;display:block;font-size:.875rem;font-weight:700;height:auto;left:6px;line-height:normal;padding:.75rem 1rem;top:6px;width:auto;z-index:100000}';

        if ((bool) agency_config('accessibility', 'skip_link', true)) {
            $css .= '.skip-link{position:absolute;left:-9999px;top:0;z-index:100000}.skip-link:focus{left:6px;top:6px}';
        }

        if ((bool) agency_config('accessibility', 'focus_styles', true)) {
            $css .= ':where(a,button,input,select,textarea,summary,[tabindex]):focus-visible{outline:2px solid currentColor;outline-offset:3px}';
        }

        if ((bool) agency_config('accessibility', 'reduced_motion', true)) {
            $css .= '@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;scroll-behavior:auto!important;transition-duration:.01ms!important}}';
        }

        if ((bool) agency_config('accessibility', 'min_touch_target', true)) {
            $css .= '@media (pointer:coarse){button,[role="button"],input[type="submit"],input[type="button"],.menu-item>a,.wp-block-button__link{min-height:44px;min-width:44px}}';
        }

        if ((bool) agency_config('accessibility', 'external_link_indicator', false)) {
            $css .= '.agency-external-icon{font-size:.8em;margin-inline-start:.15em;white-space:nowrap}';
        }

        echo '<style id="agency-accessibility">' . $css . '</style>';
    }

    public function filterLanguageAttributes(string $output): string
    {
        if (preg_match('/(?:^|\s)lang\s*=/i', $output) === 1) {
            return $output;
        }

        $language = get_bloginfo('language');
        if (!is_string($language) || $language === '') {
            $language = 'en-US';
        }

        return trim($output . ' lang="' . esc_attr($language) . '"');
    }

    public function renderExternalLinkScript(): void
    {
        if (is_admin()) {
            return;
        }

        $script = <<<'JS'
(function () {
  var host = window.location.hostname;
  var links = document.querySelectorAll('a[href]');
  for (var i = 0; i < links.length; i += 1) {
    var link = links[i];
    if (!(link instanceof HTMLAnchorElement)) {
      continue;
    }
    if (link.classList.contains('agency-external-link')) {
      continue;
    }
    var url;
    try {
      url = new URL(link.href, window.location.href);
    } catch (error) {
      continue;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      continue;
    }
    if (!url.hostname || url.hostname === host) {
      continue;
    }
    link.classList.add('agency-external-link');
    var icon = document.createElement('span');
    icon.className = 'agency-external-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '\u2197';
    link.appendChild(icon);
    var label = document.createElement('span');
    label.className = 'screen-reader-text agency-external-label';
    label.textContent = ' (external link)';
    link.appendChild(label);
  }
}());
JS;

        if (function_exists('wp_print_inline_script_tag')) {
            wp_print_inline_script_tag($script, ['id' => 'agency-external-links']);
            return;
        }

        echo '<script id="agency-external-links">' . $script . '</script>';
    }
}

(new Plugin())->boot();
