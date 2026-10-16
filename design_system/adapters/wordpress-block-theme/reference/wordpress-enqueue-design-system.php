<?php
// Illustrative custom-theme hook, not a standalone plugin or complete theme.
// Copy exported css/system.css to the active theme's assets/ss-system.css first.
add_action('wp_enqueue_scripts', function () {
    $relative = '/assets/ss-system.css';
    $file = get_stylesheet_directory() . $relative;
    if (file_exists($file)) {
        wp_enqueue_style('ss-system', get_stylesheet_directory_uri() . $relative, array(), (string) filemtime($file));
    }
});
// Configure editor styles in the actual block theme and verify front-end parity.
