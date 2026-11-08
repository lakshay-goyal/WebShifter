---
title: "Templates, parts, and hierarchy"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Change the template that owns the query while respecting saved Site Editor overrides."
sources: ["template-hierarchy", "templates", "template-parts", "support-site-editor"]
repo_paths: ["wordpress/themes/agency-block-theme/templates", "wordpress/themes/agency-block-theme/parts", "wordpress/themes/agency-block-theme/theme.json"]
tags: ["wordpress", "03-theme"]
api_versions: []
---

# Templates, parts, and hierarchy

A block theme expresses layouts as block markup in HTML templates and shared template parts. WordPress chooses a template using the query's hierarchy; `index.html` is the fallback. The front page and posts index are distinct concepts, so `front-page.html` and `home.html` are not interchangeable.

## Existing theme

The repo has front-page, home, single, page, archive, search, 404, index, full-width page, and landing-page templates, plus header/footer/sidebar parts. Inspect the exact owning file before changing a layout. Keep structural landmarks meaningful, ensure the skip target exists, and preserve a content area for page-specific blocks.

## Site Editor persistence

Editor-saved template/part/global-style customizations are stored in WordPress and can supersede theme files. A Git change does not necessarily replace a saved customization. Compare the rendered template and saved records on staging, then deliberately export/reconcile customizations into source when the team wants them shipped. Do not reset user changes blindly.

## Verification matrix

Open a static front page, posts page, normal page, post, archive, paginated archive, search with/without results, and a genuine 404. Confirm the expected header/footer, heading outline, pagination, and links. Custom page templates need the correct selection on the page, not only a file in the theme.

A shared header alteration can affect every template and Woo mini-cart behavior. Footer consent controls connect to the consent service. Keep those cross-service tests in the UI acceptance criteria.

## Official sources

- [template-hierarchy](https://developer.wordpress.org/themes/templates/template-hierarchy/) · [[90-Sources/template-hierarchy]]
- [templates](https://developer.wordpress.org/themes/templates/templates/) · [[90-Sources/templates]]
- [template-parts](https://developer.wordpress.org/themes/templates/template-parts/) · [[90-Sources/template-parts]]
- [support-site-editor](https://wordpress.org/documentation/article/site-editor/) · [[90-Sources/support-site-editor]]

## Repository evidence

- [wordpress/themes/agency-block-theme/templates](<../../wordpress/themes/agency-block-theme/templates>)
- [wordpress/themes/agency-block-theme/parts](<../../wordpress/themes/agency-block-theme/parts>)
- [wordpress/themes/agency-block-theme/theme.json](<../../wordpress/themes/agency-block-theme/theme.json>)
