<?php
add_action('wp_enqueue_scripts', static function (): void {
    if (!is_product()) {
        return;
    }
    wp_enqueue_script('agency-product', get_theme_file_uri('assets/js/product.js'), [], '1.0.0', true);
});
