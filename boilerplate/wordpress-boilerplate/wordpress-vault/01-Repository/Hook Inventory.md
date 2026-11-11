---
title: "Runtime hook inventory"
type: "reference"
updated: "2026-11-11"
status: "guidance"
summary: "Literal action/filter registrations across all module entry files, with source locations."
sources: ["hooks"]
repo_paths: ["modules"]
tags: ["wordpress", "01-repository"]
api_versions: []
---

# Runtime hook inventory

This is a static inventory of **literal** `add_action`/`add_filter` calls in module entry files. It does not enumerate every dynamic hook, emitted action/filter, third-party callback, theme callback, or hook inside nested files. Inspect the source for callback/priority/accepted args and runtime setting guards. Refresh this note after source changes; `repo-audit` detects stale baseline files.

| Service | Kind | Hook | File:line |
|---|---|---|---|
| [[05-Services/accessibility]] | `add_action` | `wp_body_open` | `modules/accessibility/accessibility.php:26` |
| [[05-Services/accessibility]] | `add_action` | `wp_head` | `modules/accessibility/accessibility.php:29` |
| [[05-Services/accessibility]] | `add_filter` | `language_attributes` | `modules/accessibility/accessibility.php:32` |
| [[05-Services/accessibility]] | `add_action` | `wp_footer` | `modules/accessibility/accessibility.php:36` |
| [[05-Services/admin-ux]] | `add_filter` | `show_admin_bar` | `modules/admin-ux/admin-ux.php:45` |
| [[05-Services/admin-ux]] | `add_action` | `wp_dashboard_setup` | `modules/admin-ux/admin-ux.php:46` |
| [[05-Services/admin-ux]] | `add_action` | `login_enqueue_scripts` | `modules/admin-ux/admin-ux.php:47` |
| [[05-Services/admin-ux]] | `add_filter` | `login_message` | `modules/admin-ux/admin-ux.php:48` |
| [[05-Services/admin-ux]] | `add_filter` | `admin_footer_text` | `modules/admin-ux/admin-ux.php:49` |
| [[05-Services/admin-ux]] | `add_filter` | `custom_menu_order` | `modules/admin-ux/admin-ux.php:50` |
| [[05-Services/admin-ux]] | `add_filter` | `menu_order` | `modules/admin-ux/admin-ux.php:51` |
| [[05-Services/admin-ux]] | `add_action` | `admin_head` | `modules/admin-ux/admin-ux.php:52` |
| [[05-Services/admin-ux]] | `add_action` | `admin_bar_menu` | `modules/admin-ux/admin-ux.php:53` |
| [[05-Services/admin-ux]] | `add_filter` | `get_user_option_admin_color` | `modules/admin-ux/admin-ux.php:54` |
| [[05-Services/ai-abilities]] | `add_action` | `wp_abilities_api_categories_init` | `modules/ai-abilities/ai-abilities.php:34` |
| [[05-Services/ai-abilities]] | `add_action` | `wp_abilities_api_init` | `modules/ai-abilities/ai-abilities.php:35` |
| [[05-Services/ai-abilities]] | `add_action` | `init` | `modules/ai-abilities/ai-abilities.php:36` |
| [[05-Services/ai-abilities]] | `add_action` | `rest_api_init` | `modules/ai-abilities/ai-abilities.php:41` |
| [[05-Services/ai-abilities]] | `add_action` | `admin_notices` | `modules/ai-abilities/ai-abilities.php:42` |
| [[05-Services/analytics]] | `add_action` | `wp_head` | `modules/analytics/analytics.php:41` |
| [[05-Services/analytics]] | `add_action` | `wp_footer` | `modules/analytics/analytics.php:42` |
| [[05-Services/analytics]] | `add_action` | `wp_body_open` | `modules/analytics/analytics.php:43` |
| [[05-Services/blocks]] | `add_action` | `init` | `modules/blocks/blocks.php:34` |
| [[05-Services/blocks]] | `add_action` | `init` | `modules/blocks/blocks.php:35` |
| [[05-Services/blocks]] | `add_filter` | `block_categories_all` | `modules/blocks/blocks.php:36` |
| [[05-Services/cdn]] | `add_action` | `save_post` | `modules/cdn/cdn.php:34` |
| [[05-Services/cdn]] | `add_action` | `transition_comment_status` | `modules/cdn/cdn.php:35` |
| [[05-Services/cdn]] | `add_action` | `upgrader_process_complete` | `modules/cdn/cdn.php:36` |
| [[05-Services/cdn]] | `add_filter` | `wp_headers` | `modules/cdn/cdn.php:39` |
| [[05-Services/cdn]] | `add_action` | `send_headers` | `modules/cdn/cdn.php:40` |
| [[05-Services/cdn]] | `add_action` | `admin_notices` | `modules/cdn/cdn.php:41` |
| [[05-Services/comments]] | `add_filter` | `comments_open` | `modules/comments/comments.php:25` |
| [[05-Services/comments]] | `add_filter` | `pings_open` | `modules/comments/comments.php:26` |
| [[05-Services/comments]] | `add_filter` | `xmlrpc_methods` | `modules/comments/comments.php:29` |
| [[05-Services/comments]] | `add_filter` | `wp_headers` | `modules/comments/comments.php:30` |
| [[05-Services/comments]] | `add_filter` | `comment_form_default_fields` | `modules/comments/comments.php:34` |
| [[05-Services/comments]] | `add_filter` | `comments_array` | `modules/comments/comments.php:38` |
| [[05-Services/comments]] | `add_filter` | `get_comments_number` | `modules/comments/comments.php:39` |
| [[05-Services/comments]] | `add_action` | `admin_menu` | `modules/comments/comments.php:43` |
| [[05-Services/commerce]] | `add_action` | `init` | `modules/commerce/commerce.php:69` |
| [[05-Services/commerce]] | `add_action` | `woocommerce_init` | `modules/commerce/commerce.php:70` |
| [[05-Services/commerce]] | `add_filter` | `pre_option_woocommerce_enable_guest_checkout` | `modules/commerce/commerce.php:71` |
| [[05-Services/commerce]] | `add_filter` | `pre_option_` | `modules/commerce/commerce.php:73` |
| [[05-Services/commerce]] | `add_action` | `template_redirect` | `modules/commerce/commerce.php:75` |
| [[05-Services/commerce]] | `add_action` | `wp_enqueue_scripts` | `modules/commerce/commerce.php:76` |
| [[05-Services/commerce]] | `add_action` | `admin_notices` | `modules/commerce/commerce.php:77` |
| [[05-Services/commerce]] | `add_action` | `rest_api_init` | `modules/commerce/commerce.php:83` |
| [[05-Services/consent]] | `add_action` | `init` | `modules/consent/consent.php:37` |
| [[05-Services/consent]] | `add_action` | `wp_footer` | `modules/consent/consent.php:38` |
| [[05-Services/core]] | `add_action` | `rest_api_init` | `modules/core/core.php:28` |
| [[05-Services/core]] | `add_action` | `admin_menu` | `modules/core/core.php:29` |
| [[05-Services/core]] | `add_action` | `init` | `modules/core/core.php:30` |
| [[05-Services/core]] | `add_action` | `agency_blocks_loaded` | `modules/core/core.php:31` |
| [[05-Services/crm-webhooks]] | `add_action` | `init` | `modules/crm-webhooks/crm-webhooks.php:45` |
| [[05-Services/crm-webhooks]] | `add_action` | `init` | `modules/crm-webhooks/crm-webhooks.php:46` |
| [[05-Services/crm-webhooks]] | `add_action` | `rest_api_init` | `modules/crm-webhooks/crm-webhooks.php:47` |
| [[05-Services/crm-webhooks]] | `add_action` | `woocommerce_new_order` | `modules/crm-webhooks/crm-webhooks.php:51` |
| [[05-Services/crm-webhooks]] | `add_action` | `woocommerce_order_status_changed` | `modules/crm-webhooks/crm-webhooks.php:52` |
| [[05-Services/crm-webhooks]] | `add_action` | `user_register` | `modules/crm-webhooks/crm-webhooks.php:53` |
| [[05-Services/crm-webhooks]] | `add_action` | `agency_form_submitted` | `modules/crm-webhooks/crm-webhooks.php:54` |
| [[05-Services/crm-webhooks]] | `add_action` | `transition_post_status` | `modules/crm-webhooks/crm-webhooks.php:55` |
| [[05-Services/diagnostics]] | `add_action` | `admin_menu` | `modules/diagnostics/diagnostics.php:37` |
| [[05-Services/diagnostics]] | `add_action` | `rest_api_init` | `modules/diagnostics/diagnostics.php:40` |
| [[05-Services/diagnostics]] | `add_filter` | `site_status_tests` | `modules/diagnostics/diagnostics.php:43` |
| [[05-Services/diagnostics]] | `add_action` | `all` | `modules/diagnostics/diagnostics.php:51` |
| [[05-Services/email]] | `add_action` | `phpmailer_init` | `modules/email/email.php:40` |
| [[05-Services/email]] | `add_filter` | `wp_mail_from` | `modules/email/email.php:41` |
| [[05-Services/email]] | `add_filter` | `wp_mail_from_name` | `modules/email/email.php:42` |
| [[05-Services/email]] | `add_action` | `admin_notices` | `modules/email/email.php:43` |
| [[05-Services/email]] | `add_filter` | `pre_wp_mail` | `modules/email/email.php:46` |
| [[05-Services/email]] | `add_filter` | `wp_mail` | `modules/email/email.php:50` |
| [[05-Services/email]] | `add_action` | `wp_mail_succeeded` | `modules/email/email.php:51` |
| [[05-Services/email]] | `add_action` | `wp_mail_failed` | `modules/email/email.php:52` |
| [[05-Services/forms]] | `add_action` | `init` | `modules/forms/forms.php:48` |
| [[05-Services/forms]] | `add_action` | `rest_api_init` | `modules/forms/forms.php:49` |
| [[05-Services/forms]] | `add_action` | `admin_post_nopriv_agency_form_submit` | `modules/forms/forms.php:50` |
| [[05-Services/forms]] | `add_action` | `admin_post_agency_form_submit` | `modules/forms/forms.php:51` |
| [[05-Services/forms]] | `add_action` | `agency_forms_cleanup` | `modules/forms/forms.php:52` |
| [[05-Services/forms]] | `add_filter` | `manage_agency_submission_posts_columns` | `modules/forms/forms.php:53` |
| [[05-Services/forms]] | `add_action` | `manage_agency_submission_posts_custom_column` | `modules/forms/forms.php:54` |
| [[05-Services/forms]] | `add_action` | `wp_footer` | `modules/forms/forms.php:472` |
| [[05-Services/headless]] | `add_action` | `init` | `modules/headless/headless.php:39` |
| [[05-Services/headless]] | `add_filter` | `rest_pre_serve_request` | `modules/headless/headless.php:44` |
| [[05-Services/headless]] | `add_action` | `rest_api_init` | `modules/headless/headless.php:45` |
| [[05-Services/headless]] | `add_action` | `send_headers` | `modules/headless/headless.php:46` |
| [[05-Services/headless]] | `add_filter` | `preview_post_link` | `modules/headless/headless.php:47` |
| [[05-Services/headless]] | `add_action` | `save_post` | `modules/headless/headless.php:50` |
| [[05-Services/headless]] | `add_action` | `transition_post_status` | `modules/headless/headless.php:51` |
| [[05-Services/headless]] | `add_action` | `template_redirect` | `modules/headless/headless.php:55` |
| [[05-Services/maintenance]] | `add_action` | `template_redirect` | `modules/maintenance/maintenance.php:27` |
| [[05-Services/mcp]] | `add_action` | `plugins_loaded` | `modules/mcp/mcp.php:35` |
| [[05-Services/mcp]] | `add_action` | `init` | `modules/mcp/mcp.php:36` |
| [[05-Services/mcp]] | `add_action` | `rest_api_init` | `modules/mcp/mcp.php:48` |
| [[05-Services/mcp]] | `add_filter` | `rest_pre_dispatch` | `modules/mcp/mcp.php:49` |
| [[05-Services/mcp]] | `add_action` | `admin_menu` | `modules/mcp/mcp.php:50` |
| [[05-Services/mcp]] | `add_action` | `admin_notices` | `modules/mcp/mcp.php:51` |
| [[05-Services/media]] | `add_filter` | `jpeg_quality` | `modules/media/media.php:25` |
| [[05-Services/media]] | `add_filter` | `wp_editor_set_quality` | `modules/media/media.php:26` |
| [[05-Services/media]] | `add_filter` | `big_image_size_threshold` | `modules/media/media.php:30` |
| [[05-Services/media]] | `add_filter` | `big_image_size_threshold` | `modules/media/media.php:32` |
| [[05-Services/media]] | `add_action` | `after_setup_theme` | `modules/media/media.php:35` |
| [[05-Services/media]] | `add_filter` | `intermediate_image_sizes_advanced` | `modules/media/media.php:38` |
| [[05-Services/media]] | `add_action` | `admin_notices` | `modules/media/media.php:42` |
| [[05-Services/media]] | `add_filter` | `image_editor_output_format` | `modules/media/media.php:46` |
| [[05-Services/multilingual]] | `add_action` | `admin_notices` | `modules/multilingual/multilingual.php:38` |
| [[05-Services/multilingual]] | `add_action` | `init` | `modules/multilingual/multilingual.php:42` |
| [[05-Services/multilingual]] | `add_action` | `init` | `modules/multilingual/multilingual.php:43` |
| [[05-Services/multilingual]] | `add_action` | `wp_head` | `modules/multilingual/multilingual.php:44` |
| [[05-Services/multilingual]] | `add_action` | `template_redirect` | `modules/multilingual/multilingual.php:45` |
| [[05-Services/performance]] | `add_filter` | `script_loader_src` | `modules/performance/performance.php:34` |
| [[05-Services/performance]] | `add_filter` | `style_loader_src` | `modules/performance/performance.php:35` |
| [[05-Services/performance]] | `add_action` | `wp_enqueue_scripts` | `modules/performance/performance.php:39` |
| [[05-Services/performance]] | `add_action` | `wp_default_scripts` | `modules/performance/performance.php:43` |
| [[05-Services/performance]] | `add_action` | `wp_enqueue_scripts` | `modules/performance/performance.php:47` |
| [[05-Services/performance]] | `add_filter` | `heartbeat_settings` | `modules/performance/performance.php:50` |
| [[05-Services/performance]] | `add_filter` | `wp_resource_hints` | `modules/performance/performance.php:51` |
| [[05-Services/performance]] | `add_action` | `send_headers` | `modules/performance/performance.php:54` |
| [[05-Services/performance]] | `add_action` | `wp_enqueue_scripts` | `modules/performance/performance.php:58` |
| [[05-Services/performance]] | `add_filter` | `wp_resource_hints` | `modules/performance/performance.php:71` |
| [[05-Services/performance]] | `add_filter` | `embed_oembed_discover` | `modules/performance/performance.php:79` |
| [[05-Services/performance]] | `add_filter` | `rest_endpoints` | `modules/performance/performance.php:80` |
| [[05-Services/privacy]] | `add_filter` | `get_avatar` | `modules/privacy/privacy.php:39` |
| [[05-Services/privacy]] | `add_filter` | `get_avatar_url` | `modules/privacy/privacy.php:40` |
| [[05-Services/privacy]] | `add_filter` | `get_avatar_data` | `modules/privacy/privacy.php:41` |
| [[05-Services/privacy]] | `add_action` | `init` | `modules/privacy/privacy.php:44` |
| [[05-Services/privacy]] | `add_filter` | `privacy_policy_url` | `modules/privacy/privacy.php:49` |
| [[05-Services/privacy]] | `add_filter` | `wp_privacy_personal_data_exporters` | `modules/privacy/privacy.php:52` |
| [[05-Services/privacy]] | `add_filter` | `wp_privacy_personal_data_erasers` | `modules/privacy/privacy.php:53` |
| [[05-Services/privacy]] | `add_filter` | `pre_comment_user_ip` | `modules/privacy/privacy.php:57` |
| [[05-Services/privacy]] | `add_filter` | `pre_comment_user_agent` | `modules/privacy/privacy.php:58` |
| [[05-Services/redirects]] | `add_action` | `template_redirect` | `modules/redirects/redirects.php:41` |
| [[05-Services/redirects]] | `add_action` | `admin_menu` | `modules/redirects/redirects.php:42` |
| [[05-Services/redirects]] | `add_action` | `admin_post_agency_redirects_promote` | `modules/redirects/redirects.php:43` |
| [[05-Services/search]] | `add_action` | `pre_get_posts` | `modules/search/search.php:33` |
| [[05-Services/search]] | `add_filter` | `posts_search` | `modules/search/search.php:34` |
| [[05-Services/search]] | `add_filter` | `posts_orderby` | `modules/search/search.php:35` |
| [[05-Services/security]] | `add_filter` | `xmlrpc_enabled` | `modules/security/security.php:32` |
| [[05-Services/security]] | `add_filter` | `xmlrpc_methods` | `modules/security/security.php:33` |
| [[05-Services/security]] | `add_filter` | `wp_headers` | `modules/security/security.php:34` |
| [[05-Services/security]] | `add_filter` | `the_generator` | `modules/security/security.php:39` |
| [[05-Services/security]] | `add_filter` | `script_loader_src` | `modules/security/security.php:40` |
| [[05-Services/security]] | `add_filter` | `style_loader_src` | `modules/security/security.php:41` |
| [[05-Services/security]] | `add_filter` | `pings_open` | `modules/security/security.php:45` |
| [[05-Services/security]] | `add_filter` | `xmlrpc_methods` | `modules/security/security.php:46` |
| [[05-Services/security]] | `add_filter` | `wp_headers` | `modules/security/security.php:47` |
| [[05-Services/security]] | `add_action` | `send_headers` | `modules/security/security.php:50` |
| [[05-Services/security]] | `add_action` | `template_redirect` | `modules/security/security.php:53` |
| [[05-Services/security]] | `add_action` | `admin_init` | `modules/security/security.php:54` |
| [[05-Services/security]] | `add_action` | `login_init` | `modules/security/security.php:55` |
| [[05-Services/security]] | `add_filter` | `authenticate` | `modules/security/security.php:59` |
| [[05-Services/security]] | `add_action` | `wp_login_failed` | `modules/security/security.php:60` |
| [[05-Services/security]] | `add_action` | `wp_login` | `modules/security/security.php:61` |
| [[05-Services/security]] | `add_action` | `template_redirect` | `modules/security/security.php:64` |
| [[05-Services/security]] | `add_filter` | `rest_endpoints` | `modules/security/security.php:65` |
| [[05-Services/security]] | `add_filter` | `wp_sitemaps_add_provider` | `modules/security/security.php:66` |
| [[05-Services/seo]] | `add_action` | `wp` | `modules/seo/seo.php:35` |
| [[05-Services/seo]] | `add_filter` | `document_title_separator` | `modules/seo/seo.php:37` |
| [[05-Services/seo]] | `add_action` | `wp_head` | `modules/seo/seo.php:38` |
| [[05-Services/seo]] | `add_filter` | `wp_robots` | `modules/seo/seo.php:39` |
| [[05-Services/seo]] | `add_action` | `wp_head` | `modules/seo/seo.php:40` |
| [[05-Services/seo]] | `add_filter` | `robots_txt` | `modules/seo/seo.php:41` |
| [[05-Services/seo]] | `add_filter` | `wp_sitemaps_enabled` | `modules/seo/seo.php:42` |
| [[05-Services/woocommerce]] | `add_action` | `before_woocommerce_init` | `modules/woocommerce/woocommerce.php:33` |
| [[05-Services/woocommerce]] | `add_action` | `wp_enqueue_scripts` | `modules/woocommerce/woocommerce.php:34` |
| [[05-Services/woocommerce]] | `add_action` | `admin_notices` | `modules/woocommerce/woocommerce.php:35` |
| [[05-Services/woocommerce]] | `add_action` | `admin_menu` | `modules/woocommerce/woocommerce.php:36` |
| [[05-Services/woocommerce]] | `add_filter` | `woocommerce_checkout_fields` | `modules/woocommerce/woocommerce.php:38` |
| [[05-Services/woocommerce]] | `add_filter` | `pre_option_woocommerce_checkout_company_field` | `modules/woocommerce/woocommerce.php:40` |
| [[05-Services/woocommerce]] | `add_filter` | `pre_option_woocommerce_checkout_phone_field` | `modules/woocommerce/woocommerce.php:41` |
| [[05-Services/woocommerce]] | `add_filter` | `woocommerce_currency` | `modules/woocommerce/woocommerce.php:42` |
| [[05-Services/woocommerce]] | `add_filter` | `woocommerce_package_rates` | `modules/woocommerce/woocommerce.php:43` |
| [[05-Services/woocommerce]] | `add_filter` | `option_woocommerce_cod_settings` | `modules/woocommerce/woocommerce.php:44` |
| [[05-Services/woocommerce]] | `add_filter` | `woocommerce_admin_features` | `modules/woocommerce/woocommerce.php:45` |
| [[05-Services/woocommerce]] | `add_filter` | `default_checkout_billing_country` | `modules/woocommerce/woocommerce.php:47` |
| [[05-Services/woocommerce]] | `add_filter` | `default_checkout_shipping_country` | `modules/woocommerce/woocommerce.php:48` |
| [[05-Services/woocommerce]] | `add_filter` | `default_checkout_billing_state` | `modules/woocommerce/woocommerce.php:49` |
| [[05-Services/woocommerce]] | `add_filter` | `default_checkout_shipping_state` | `modules/woocommerce/woocommerce.php:50` |

Dynamic native registration option filters in commerce are generated from a fixed option list; inspect the entry file. Theme/section hooks live outside this entry-file inventory.
