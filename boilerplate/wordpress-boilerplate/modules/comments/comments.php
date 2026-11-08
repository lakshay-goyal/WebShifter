<?php
/**
 * Comment Policy block.
 *
 * Owns comment windows, pingback policy, author URL fields, visibility of
 * existing discussion and the wp-admin Comments menu.
 */

declare(strict_types=1);

namespace Agency\Modules\Comments;

if (!defined('ABSPATH')) {
    exit;
}

final class Plugin
{
    public function boot(): void
    {
        if (!(bool) agency_config('comments', 'enabled', true)) {
            return;
        }

        add_filter('comments_open', [$this, 'filterCommentsOpen'], 10, 2);
        add_filter('pings_open', [$this, 'filterPingsOpen'], 10, 2);

        if ((bool) agency_config('comments', 'disable_pings', true)) {
            add_filter('xmlrpc_methods', [$this, 'removePingbackMethods']);
            add_filter('wp_headers', [$this, 'removePingbackHeader']);
        }

        if ((bool) agency_config('comments', 'remove_author_url', true)) {
            add_filter('comment_form_default_fields', [$this, 'removeAuthorUrlField']);
        }

        if ((bool) agency_config('comments', 'hide_existing', false)) {
            add_filter('comments_array', [$this, 'hideComments'], 10, 2);
            add_filter('get_comments_number', [$this, 'hideCommentCount'], 10, 2);
        }

        if ((bool) agency_config('comments', 'disable_comments_admin_menu', false)) {
            add_action('admin_menu', [$this, 'removeCommentsMenu'], 999);
        }
    }

    public function filterCommentsOpen(bool $open, mixed $postId = 0): bool
    {
        if ((bool) agency_config('comments', 'disable_comments', false)) {
            return false;
        }

        if ($this->isExpired((int) $postId)) {
            return false;
        }

        return $open;
    }

    public function filterPingsOpen(bool $open, mixed $postId = 0): bool
    {
        if ((bool) agency_config('comments', 'disable_pings', true)) {
            return false;
        }

        if ($this->isExpired((int) $postId)) {
            return false;
        }

        return $open;
    }

    private function isExpired(int $postId): bool
    {
        $days = max(0, (int) agency_config('comments', 'close_after_days', 30));
        if ($days === 0 || $postId <= 0) {
            return false;
        }

        $published = get_post_time('U', true, $postId);
        if (!is_numeric($published)) {
            return false;
        }

        return (time() - (int) $published) > ($days * DAY_IN_SECONDS);
    }

    /**
     * @param array<string, mixed> $fields
     * @return array<string, mixed>
     */
    public function removeAuthorUrlField(array $fields): array
    {
        unset($fields['url']);

        return $fields;
    }

    /**
     * @param array<int, mixed> $comments
     * @return array<int, mixed>
     */
    public function hideComments(array $comments, mixed $postId = 0): array
    {
        if (is_admin()) {
            return $comments;
        }

        return [];
    }

    public function hideCommentCount(mixed $count, mixed $postId = 0): mixed
    {
        if (is_admin()) {
            return $count;
        }

        return 0;
    }

    /**
     * @param array<string, mixed> $methods
     * @return array<string, mixed>
     */
    public function removePingbackMethods(array $methods): array
    {
        unset($methods['pingback.ping'], $methods['pingback.extensions.getPingbacks']);

        return $methods;
    }

    /**
     * @param array<string, string> $headers
     * @return array<string, string>
     */
    public function removePingbackHeader(array $headers): array
    {
        unset($headers['X-Pingback']);

        return $headers;
    }

    public function removeCommentsMenu(): void
    {
        remove_menu_page('edit-comments.php');
    }
}

(new Plugin())->boot();
