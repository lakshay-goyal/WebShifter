<?php
/**
 * SEO Essentials block.
 *
 * Owns lightweight search metadata, social cards, JSON-LD and robots output.
 * It steps aside entirely when a major SEO plugin is active so there is one
 * source of truth for tags.
 */

declare(strict_types=1);

namespace Agency\Modules\Seo;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    private static ?self $instance = null;

    private static ?bool $seoPluginActive = null;

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public function boot(): void
    {
        if (!(bool) agency_config('seo', 'enabled', true)) {
            return;
        }

        add_action('wp', [$this, 'configureCoreOutput']);

        add_filter('document_title_separator', [$this, 'titleSeparator']);
        add_action('wp_head', [$this, 'head'], 2);
        add_filter('wp_robots', [$this, 'robots']);
        add_action('wp_head', [$this, 'jsonLd'], 20);
        add_filter('robots_txt', [$this, 'robotsTxt'], 20, 2);
        add_filter('wp_sitemaps_enabled', [$this, 'sitemapEnabled']);
    }

    /**
     * Remove core's canonical tag so the block can emit a single, controlled one.
     */
    public function configureCoreOutput(): void
    {
        if ($this->shouldDefer()) {
            return;
        }

        remove_action('wp_head', 'rel_canonical');
    }

    public function titleSeparator(string $separator): string
    {
        if ($this->shouldDefer()) {
            return $separator;
        }

        $configured = (string) agency_config('seo', 'title_separator', '—');
        if (trim($configured) === '') {
            return $separator;
        }

        return $configured;
    }

    public function head(): void
    {
        if ($this->shouldDefer() || is_admin() || is_feed() || is_404()) {
            return;
        }

        $description = $this->description();
        if ($description !== '') {
            printf('<meta name="description" content="%s" />' . "\n", esc_attr($description));
        }

        if ((bool) agency_config('seo', 'canonical', true)) {
            $canonical = $this->canonicalUrl();
            if ($canonical !== '') {
                printf('<link rel="canonical" href="%s" />' . "\n", esc_url($canonical));
            }
        }

        $this->socialTags($description);
    }

    /**
     * @param array<string, bool|string> $robots
     * @return array<string, bool|string>
     */
    public function robots(array $robots): array
    {
        if ($this->shouldDefer()) {
            return $robots;
        }

        if (is_404()) {
            $robots['noindex'] = true;
            $robots['follow'] = true;
        }

        if (is_search() && (bool) agency_config('seo', 'noindex_search', true)) {
            $robots['noindex'] = true;
            $robots['follow'] = true;
        }

        if (is_author() && (bool) agency_config('seo', 'noindex_author', true)) {
            $robots['noindex'] = true;
            $robots['follow'] = true;
        }

        return $robots;
    }

    public function jsonLd(): void
    {
        if (
            $this->shouldDefer()
            || is_admin()
            || is_feed()
            || is_404()
            || !(bool) agency_config('seo', 'enable_jsonld', true)
        ) {
            return;
        }

        $graph = [];
        $home = home_url('/');
        $siteName = (string) get_bloginfo('name', 'display');
        $organizationName = trim((string) agency_config('seo', 'organization_name', ''));
        if ($organizationName === '') {
            $organizationName = $siteName;
        }

        $organizationId = $home . '#organization';
        $websiteId = $home . '#website';

        $organization = [
            '@type' => 'Organization',
            '@id' => $organizationId,
            'name' => $organizationName,
            'url' => $home,
        ];

        $logo = trim((string) agency_config('seo', 'organization_logo', ''));
        if ($logo !== '') {
            $logoUrl = esc_url_raw($logo);
            if ($logoUrl !== '') {
                $organization['logo'] = [
                    '@type' => 'ImageObject',
                    'url' => $logoUrl,
                ];
            }
        }

        $graph[] = $organization;
        $graph[] = [
            '@type' => 'WebSite',
            '@id' => $websiteId,
            'url' => $home,
            'name' => $siteName,
            'publisher' => ['@id' => $organizationId],
            'potentialAction' => [
                '@type' => 'SearchAction',
                'target' => [
                    '@type' => 'EntryPoint',
                    'urlTemplate' => $home . '?s={search_term_string}',
                ],
                'query-input' => 'required name=search_term_string',
            ],
        ];

        if (is_singular() && !is_front_page()) {
            $post = get_queried_object();
            if ($post instanceof \WP_Post) {
                $graph[] = [
                    '@type' => 'BreadcrumbList',
                    'itemListElement' => $this->breadcrumbs($post),
                ];

                if ($post->post_type === 'post') {
                    $article = [
                        '@type' => 'Article',
                        'mainEntityOfPage' => [
                            '@type' => 'WebPage',
                            '@id' => (string) get_permalink($post),
                        ],
                        'headline' => wp_strip_all_tags(get_the_title($post)),
                        'datePublished' => (string) get_post_time(DATE_W3C, true, $post, false),
                        'dateModified' => (string) get_post_modified_time(DATE_W3C, true, $post, false),
                        'author' => [
                            '@type' => 'Person',
                            'name' => (string) get_the_author_meta('display_name', (int) $post->post_author),
                        ],
                        'publisher' => ['@id' => $organizationId],
                    ];

                    $image = $this->socialImage();
                    if ($image !== '') {
                        $imageUrl = esc_url_raw($image);
                        if ($imageUrl !== '') {
                            $article['image'] = $imageUrl;
                        }
                    }

                    $description = $this->description();
                    if ($description !== '') {
                        $article['description'] = $description;
                    }

                    $graph[] = $article;
                }
            }
        }

        if ($graph === []) {
            return;
        }

        $payload = [
            '@context' => 'https://schema.org',
            '@graph' => $graph,
        ];

        $json = wp_json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        if (!is_string($json) || $json === '') {
            return;
        }

        // Prevent a literal closing script tag inside JSON from breaking out.
        $json = str_replace('</', '<\/', $json);

        echo '<script type="application/ld+json">' . $json . '</script>' . "\n";
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function breadcrumbs(\WP_Post $post): array
    {
        $items = [
            [
                '@type' => 'ListItem',
                'position' => 1,
                'name' => __('Home', 'agency-seo'),
                'item' => home_url('/'),
            ],
        ];

        if ($post->post_type === 'post') {
            $categories = get_the_category($post->ID);
            if (is_array($categories) && $categories !== []) {
                $category = $categories[0];
                if ($category instanceof \WP_Term) {
                    $categoryLink = get_category_link($category);
                    if (is_string($categoryLink) && $categoryLink !== '') {
                        $items[] = [
                            '@type' => 'ListItem',
                            'position' => count($items) + 1,
                            'name' => wp_strip_all_tags($category->name),
                            'item' => $categoryLink,
                        ];
                    }
                }
            }
        }

        $items[] = [
            '@type' => 'ListItem',
            'position' => count($items) + 1,
            'name' => wp_strip_all_tags(get_the_title($post)),
            'item' => (string) get_permalink($post),
        ];

        return $items;
    }

    public function robotsTxt(string $output, bool $public = true): string
    {
        if ($this->shouldDefer()) {
            return $output;
        }

        $extra = trim((string) agency_config('seo', 'robots_txt_extra', ''));
        if ($extra === '') {
            return $output;
        }

        $lines = preg_split('/\r\n|\r|\n/', $extra);
        if (!is_array($lines)) {
            return $output;
        }

        $clean = [];
        foreach ($lines as $line) {
            $line = trim(wp_strip_all_tags($line));
            if ($line !== '') {
                $clean[] = $line;
            }
        }

        if ($clean === []) {
            return $output;
        }

        return rtrim($output, "\n") . "\n\n" . implode("\n", $clean) . "\n";
    }

    public function sitemapEnabled(bool $enabled): bool
    {
        if ($this->shouldDefer()) {
            return $enabled;
        }

        return (bool) agency_config('seo', 'enable_sitemap', true);
    }

    private function socialTags(string $description): void
    {
        $title = wp_get_document_title();
        $url = $this->canonicalUrl();
        if ($url === '') {
            $url = home_url('/');
        }

        $image = $this->socialImage();
        $type = is_singular('post') ? 'article' : 'website';
        $siteName = (string) get_bloginfo('name', 'display');
        $locale = str_replace('-', '_', (string) get_locale());

        echo "\n";
        printf('<meta property="og:locale" content="%s" />' . "\n", esc_attr($locale));
        printf('<meta property="og:type" content="%s" />' . "\n", esc_attr($type));
        printf('<meta property="og:site_name" content="%s" />' . "\n", esc_attr($siteName));
        printf('<meta property="og:title" content="%s" />' . "\n", esc_attr($title));
        if ($description !== '') {
            printf('<meta property="og:description" content="%s" />' . "\n", esc_attr($description));
        }
        printf('<meta property="og:url" content="%s" />' . "\n", esc_url($url));
        if ($image !== '') {
            printf('<meta property="og:image" content="%s" />' . "\n", esc_url($image));
        }

        if (is_singular('post')) {
            $post = get_queried_object();
            if ($post instanceof \WP_Post) {
                printf(
                    '<meta property="article:published_time" content="%s" />' . "\n",
                    esc_attr((string) get_post_time(DATE_W3C, true, $post, false))
                );
                printf(
                    '<meta property="article:modified_time" content="%s" />' . "\n",
                    esc_attr((string) get_post_modified_time(DATE_W3C, true, $post, false))
                );
            }
        }

        printf(
            '<meta name="twitter:card" content="%s" />' . "\n",
            esc_attr($image !== '' ? 'summary_large_image' : 'summary')
        );
        printf('<meta name="twitter:title" content="%s" />' . "\n", esc_attr($title));
        if ($description !== '') {
            printf('<meta name="twitter:description" content="%s" />' . "\n", esc_attr($description));
        }
        if ($image !== '') {
            printf('<meta name="twitter:image" content="%s" />' . "\n", esc_url($image));
        }

        $handle = $this->twitterHandle();
        if ($handle !== '') {
            printf('<meta name="twitter:site" content="%s" />' . "\n", esc_attr($handle));
        }
    }

    private function twitterHandle(): string
    {
        $handle = trim((string) agency_config('seo', 'twitter_handle', ''));
        if ($handle === '') {
            return '';
        }

        $handle = ltrim($handle, '@');
        $handle = preg_replace('/[^A-Za-z0-9_]/', '', $handle) ?? '';

        return $handle === '' ? '' : '@' . $handle;
    }

    private function socialImage(): string
    {
        if (is_singular()) {
            $image = get_the_post_thumbnail_url(get_queried_object_id(), 'large');
            if (is_string($image) && $image !== '') {
                return (string) apply_filters('agency_seo_og_image', $image);
            }
        }

        return (string) apply_filters(
            'agency_seo_og_image',
            (string) agency_config('seo', 'default_og_image', '')
        );
    }

    private function description(): string
    {
        $description = '';

        if (is_singular()) {
            $post = get_queried_object();
            if ($post instanceof \WP_Post) {
                $description = has_excerpt($post)
                    ? (string) get_the_excerpt($post)
                    : (string) $post->post_content;
            }
        } elseif (is_category() || is_tag() || is_tax()) {
            $term = get_queried_object();
            if ($term instanceof \WP_Term) {
                $description = (string) $term->description;
            }
        } elseif (is_author()) {
            $description = (string) get_the_author_meta('description', (int) get_query_var('author'));
        }

        if (trim($description) === '') {
            $description = (string) agency_config('seo', 'default_description', '');
        }

        $description = wp_strip_all_tags(strip_shortcodes($description));
        $collapsed = preg_replace('/\s+/u', ' ', $description);
        if (is_string($collapsed)) {
            $description = $collapsed;
        }
        $description = trim($description);

        if ($description !== '') {
            $description = function_exists('mb_substr')
                ? mb_substr($description, 0, 160)
                : substr($description, 0, 160);
        }

        return (string) apply_filters('agency_seo_description', $description);
    }

    private function canonicalUrl(): string
    {
        if (is_404() || is_search()) {
            return '';
        }

        $paged = max((int) get_query_var('paged'), (int) get_query_var('page'));
        if ($paged > 1) {
            $url = get_pagenum_link($paged, false);
            return is_string($url) ? $url : '';
        }

        if (is_singular()) {
            $url = wp_get_canonical_url();
            if (!is_string($url) || $url === '') {
                $url = get_permalink();
            }

            return is_string($url) ? $url : '';
        }

        if (is_front_page()) {
            return home_url('/');
        }

        if (is_home()) {
            $pageForPosts = (int) get_option('page_for_posts');
            $url = $pageForPosts > 0 ? get_permalink($pageForPosts) : home_url('/');

            return is_string($url) ? $url : '';
        }

        if (is_category() || is_tag() || is_tax()) {
            $term = get_queried_object();
            if ($term instanceof \WP_Term) {
                $url = get_term_link($term);

                return is_string($url) ? $url : '';
            }
        }

        if (is_post_type_archive()) {
            $postType = get_query_var('post_type');
            if (is_array($postType)) {
                $postType = reset($postType);
            }
            $url = get_post_type_archive_link((string) $postType);

            return is_string($url) ? $url : '';
        }

        if (is_author()) {
            return get_author_posts_url((int) get_query_var('author'));
        }

        return '';
    }

    private function shouldDefer(): bool
    {
        if (!(bool) agency_config('seo', 'defer_to_plugin', true)) {
            return false;
        }

        /**
         * Filter whether the block should step aside. Return false to force
         * this block to own SEO output even when a plugin is present.
         */
        return (bool) apply_filters('agency_seo_defer_to_plugin', self::detectSeoPlugin());
    }

    private static function detectSeoPlugin(): bool
    {
        if (self::$seoPluginActive !== null) {
            return self::$seoPluginActive;
        }

        if (
            defined('WPSEO_VERSION')
            || defined('RANK_MATH_VERSION')
            || defined('AIOSEO_VERSION')
            || defined('SEOPRESS_VERSION')
            || class_exists('WPSEO_Frontend')
            || class_exists('RankMath')
            || function_exists('aioseo')
        ) {
            self::$seoPluginActive = true;

            return true;
        }

        $needles = [
            'wordpress-seo/',
            'seo-by-rank-math/',
            'all-in-one-seo-pack/',
            'wp-seopress/',
            'autodescription/',
        ];

        $plugins = (array) get_option('active_plugins', []);
        if (is_multisite()) {
            $networkPlugins = (array) get_site_option('active_sitewide_plugins', []);
            $plugins = array_merge($plugins, array_keys($networkPlugins));
        }

        foreach ($plugins as $plugin) {
            $plugin = strtolower((string) $plugin);
            foreach ($needles as $needle) {
                if (str_contains($plugin, $needle)) {
                    self::$seoPluginActive = true;

                    return true;
                }
            }
        }

        self::$seoPluginActive = false;

        return false;
    }
}

Plugin::instance()->boot();
