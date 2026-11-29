<?php
namespace Agency\Media;

final class Plugin
{
    public function boot(): void
    {
        add_filter('image_editor_output_format', [$this, 'webpOutputFormat'], 10, 3);
    }

    public function webpOutputFormat(array $formats, $filename, $mime): array
    {
        if (!agency_setting('media', 'convert_webp')) {
            return $formats;
        }
        $formats['image/jpeg'] = 'image/webp';
        $formats['image/png'] = 'image/webp';
        return $formats;
    }
}

(new Plugin())->boot();
