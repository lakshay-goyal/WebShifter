---
title: "Patterns and editor curation"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Use patterns for reusable layouts and choose locking according to editorial needs."
sources: ["patterns-current", "patterns", "block-locking"]
repo_paths: ["wordpress/themes/agency-block-theme/patterns", "wordpress/themes/agency-block-theme/functions.php"]
tags: ["wordpress", "03-theme"]
api_versions: []
---

# Patterns and editor curation

Patterns are reusable block arrangements. An inserted ordinary pattern becomes content; changing its source does not retroactively update every previously inserted instance. Shared/synced patterns and template parts have different update semantics, so choose intentionally and document what editors can change.

## This theme

Six PHP patterns provide hero statement, feature grid, CTA band, contact split, testimonial, and stats layouts. Pattern files contain metadata headers plus block markup and can use PHP for translated text/URLs. They are theme presentation, distinct from the dynamic `agency/hero`, `agency/feature-grid`, and `agency/cta` block types supplied by `modules/blocks`.

## Curating the editor

Prefer predictable starter layouts with semantic tokens and appropriate child blocks. Use allowed blocks, templates, locking, or content-only editing where the client needs safe content updates without layout breakage. Editor locking is an editing affordance, not a security permission boundary or a guarantee against code/API changes.

Before making a reusable section, decide whether updates should affect all uses, whether content differs per page, which child blocks are permitted, and how the design survives translations and long text. Keep meaningful content editable; avoid embedding durable integration logic in a pattern.

Test inserting a new pattern and editing an existing instance. Verify the actual frontend, editor controls, heading levels, image alternatives, mobile layout, and any form shortcodes. The older patterns guide is explicitly archived; use the current patterns chapter for new work.

## Official sources

- [patterns-current](https://developer.wordpress.org/themes/patterns/) · [[90-Sources/patterns-current]]
- [patterns](https://developer.wordpress.org/themes/features/block-patterns/) · [[90-Sources/patterns]]
- [block-locking](https://developer.wordpress.org/block-editor/how-to-guides/curating-the-editor-experience/block-locking/) · [[90-Sources/block-locking]]

## Repository evidence

- [wordpress/themes/agency-block-theme/patterns](<../../wordpress/themes/agency-block-theme/patterns>)
- [wordpress/themes/agency-block-theme/functions.php](<../../wordpress/themes/agency-block-theme/functions.php>)
