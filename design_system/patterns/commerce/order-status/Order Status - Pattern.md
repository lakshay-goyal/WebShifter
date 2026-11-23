---
id: order-status
type: pattern
status: reference
version: 0.5.0
---
# Order status

Help customers understand a confirmed fulfilment state and the next useful step. Do not infer a delivery guarantee from a progress indicator. Cancellation, partial fulfilment, failed delivery and refunds require platform-specific state mapping.

## Anatomy and inputs

Order identity; authoritative events and state; estimated window or explicit unknown; last-updated timestamp and timezone; support and cancellation eligibility

## States and behavior

The reference shows illustrative, read-only data. Application adapters implement loading, unavailable, stale, failure and retry. Keep essential terms visible. Use native headings, lists and links; announce changed status politely without moving focus. No automatic polling or live order integration is included.

## Responsive and content rules

One column at narrow widths; wrap long labels and localized time/currency. Do not depend on color alone. Maintain reading order, visible focus and readable contrast. Use semantic and component tokens for appearance.

## Dependencies and adoption

`badge`, `cart-item`, `delivery-promise`, `price` and `stepper`. Load the dependency closure and implement data access in the selected platform. Verify keyboard, 320px, zoom and real service failures before production.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-3012)
