---
title: "Build a WordPress UI"
type: "playbook"
updated: "2026-11-08"
status: "guidance"
summary: "Generate a theme page/component consistent with tokens, editor behavior, and service ownership."
sources: ["theme-handbook", "block-metadata"]
repo_paths: ["wordpress/themes/agency-block-theme", "modules/blocks", "packages/design-tokens"]
tags: ["wordpress", "09-playbooks"]
api_versions: []
---

# Build a WordPress UI

1. Identify page/query/template and the user's desired behavior. Read [[03-Theme/UI and Design Consistency]], [[03-Theme/Templates Parts and Hierarchy]], and [[03-Theme/Tokens and Theme JSON]].
2. Search existing parts/patterns/blocks. Choose core blocks, a pattern, template part, or an owned custom block. Keep data/permissions/integrations in a service.
3. Define content schema, empty/error/loading states, responsive layout, semantics, focus, media and no-JS requirements. List service dependencies such as forms, consent, or Woo cart refresh.
4. Change canonical tokens when brand values change; generate client outputs and pass the correct `--tokens` path to the theme merger's dry-run. Review rather than hand-edit generated values.
5. Implement the smallest theme/block change. Preserve semantic slugs, enqueue handles, wrapper support, escaped dynamic output, and translatable strings.
6. Inspect editor and frontend at mobile/tablet/desktop, long content, keyboard/zoom/reduced motion. Check browser console/network and selected service behavior.
7. Record screenshots/URLs and checks. Reconcile saved Site Editor overrides deliberately. Update owning notes/consistency findings, append log, and lint.

A mockup alone is not implementation evidence. A beautiful form/cart that cannot submit/checkout is not complete UI.

## Official sources

- [theme-handbook](https://developer.wordpress.org/themes/) · [[90-Sources/theme-handbook]]
- [block-metadata](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/) · [[90-Sources/block-metadata]]

## Repository evidence

- [wordpress/themes/agency-block-theme](<../../wordpress/themes/agency-block-theme>)
- [modules/blocks](<../../modules/blocks>)
- [packages/design-tokens](<../../packages/design-tokens>)
