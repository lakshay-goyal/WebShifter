<?php
/**
 * Plugin Name: Agency Forms
 */
add_action('init', static function (): void {
    register_post_type('agency_submission', [
        'labels' => ['name' => __('Form submissions', 'agency-forms')],
        'public' => false,
        'publicly_queryable' => false,
        'show_ui' => true,
        'rewrite' => false,
        'query_var' => false,
    ]);
});
