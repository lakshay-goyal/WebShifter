# Accessibility baseline

[Foundations](Foundations%20-%20Overview.md) · [Verification](../guides/Component%20and%20Platform%20Verification%20-%20Guide.md)

The agency target is WCAG 2.2 AA for the assembled application, with component-specific keyboard guidance from WAI-ARIA APG. Normal text should reach 4.5:1 contrast, large text 3:1, and required non-text UI boundaries/states 3:1 against adjacent colors. Target-size requirements have exceptions; the agency’s default control height is a practical 44px at the default root size. These are design targets, not a certification. [WCAG quick reference](https://www.w3.org/WAI/WCAG22/quickref/)

Prefer native semantics before adding ARIA. Every interactive element needs an understandable name, keyboard operation and visible focus. Keep labels persistent, errors linked to fields and dynamic announcements concise. Use the relevant [APG interaction pattern](https://www.w3.org/WAI/ARIA/apg/patterns/) when implementing a custom widget, then verify the actual implementation.

## Agency acceptance decisions

- A native link navigates; a button performs an action. Preserve browser behavior.
- Focus should remain visible on all selected brands and surfaces. The default ring uses shared width and offset tokens.
- A loading state preserves context and prevents duplicate mutations. A disabled state includes an explanation when the reason is not clear.
- Content remains useful at narrow widths, enlarged text and reduced motion. Avoid clipping translated labels and essential product information.
- Color and position are supplemented by text. Images and icons have contextual alternatives when meaningful.
- Component references require assistive-technology and platform testing before production adoption.

Automated checks can catch missing names, malformed relationships and some contrast failures. They cannot confirm that a cart announcement is helpful, that a reading order makes sense, or that a real workflow succeeds. Keep those acceptance checks in the client project.
