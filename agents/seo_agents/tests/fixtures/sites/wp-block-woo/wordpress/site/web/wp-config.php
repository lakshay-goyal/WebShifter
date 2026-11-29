<?php
define('WP_HOME', getenv('WP_HOME') ?: 'http://localhost:8080');
define('WP_CONTENT_DIR', __DIR__ . '/app');
require_once ABSPATH . 'wp-settings.php';
