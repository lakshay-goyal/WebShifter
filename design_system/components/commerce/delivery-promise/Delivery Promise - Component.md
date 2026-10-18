---
id: delivery-promise
type: component
status: reference
version: 0.2.0
---
# Delivery promise

Show fulfilment uncertainty honestly beside a buying decision. A location-free promise must not imply serviceability. The sample is the unknown-destination state; location selection is an application action.

## Anatomy and inputs

Destination/serviceability; estimated window and last update when known; actual fee or pending status; item-specific return policy; link/action supplied by adapter

## States and behavior

The reference shows illustrative, read-only data. Application adapters implement loading, unavailable, stale, failure and retry. Keep essential terms visible. Use native headings, lists and links; announce changed status politely without moving focus. No automatic polling or live order integration is included.

## Responsive and content rules

One column at narrow widths; wrap long labels and localized time/currency. Do not depend on color alone. Maintain reading order, visible focus and readable contrast. Use semantic and component tokens for appearance.

## Dependencies and adoption

. Load the dependency closure and implement data access in the selected platform. Verify keyboard, 320px, zoom and real service failures before production.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2162)
