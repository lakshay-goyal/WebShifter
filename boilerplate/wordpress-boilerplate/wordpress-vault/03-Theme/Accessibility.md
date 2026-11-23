---
title: "Accessibility across theme and services"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Make keyboard, semantics, feedback, and motion behavior part of every UI acceptance criterion."
sources: ["theme-accessibility", "coding-standards"]
repo_paths: ["modules/accessibility/README.md", "wordpress/themes/agency-block-theme/parts", "modules/forms/forms.php", "modules/consent/consent.php"]
tags: ["wordpress", "03-theme"]
api_versions: []
---

# Accessibility across theme and services

The accessibility service provides a baseline skip link, focus styling, reduced-motion CSS, language fallback, and coarse-pointer targets. It cannot certify an accessible component or compensate for incorrect markup. The theme and each interactive service still own semantic structure and behavior.

## Component review

Use real buttons for actions and links for navigation. Give controls accessible names and visible labels, preserve logical heading levels, keep a meaningful main landmark, and ensure the skip-link target matches. Keep focus visible and unobscured. Test keyboard order, menus, dialogs, close/reopen behavior, Escape where appropriate, zoom, long labels, and reduced motion.

Forms need field-specific error association and a comprehensible overall result. Consent preferences need understandable categories and usable reject/save/reopen actions. Visual status changes should have appropriate accessible feedback without repeatedly announcing every update. Decorative images need empty alternatives; meaningful images need useful alternatives in context.

## Local checks

The skip target defaults to `#content`; compare the actual template landmarks before claiming it works. Coarse-pointer minimum targets are a local baseline, not evidence that every WCAG criterion has been tested. Token changes can reduce contrast even if the token names stay stable.

Test anonymous and signed-in views at mobile and desktop widths, keyboard-only navigation, 200% zoom, reduced motion, error states, and no-JS paths. Browser automation can catch missing elements and console errors, but human interaction checks remain useful. Record URLs and screenshots for UI work.

## Official sources

- [theme-accessibility](https://developer.wordpress.org/themes/functionality/accessibility/) · [[90-Sources/theme-accessibility]]
- [coding-standards](https://developer.wordpress.org/coding-standards/wordpress-coding-standards/) · [[90-Sources/coding-standards]]

## Repository evidence

- [modules/accessibility/README.md](<../../modules/accessibility/README.md>)
- [wordpress/themes/agency-block-theme/parts](<../../wordpress/themes/agency-block-theme/parts>)
- [modules/forms/forms.php](<../../modules/forms/forms.php>)
- [modules/consent/consent.php](<../../modules/consent/consent.php>)
