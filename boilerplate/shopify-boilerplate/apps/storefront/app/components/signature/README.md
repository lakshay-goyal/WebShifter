# Signature sections

Signature sections are the bespoke, art-directed compositions that make one
client's storefront unlike any other: a can bursting out of a fruit splash, a
hand-drawn landscape hero, a sticker-covered flavour line-up. The boilerplate
cannot predict them, so it ships an empty registry and an empty renderer map.

## Add one for a client

1. Declare it in `packages/commerce-core/src/theme/signature-sections.json`:

   ```json
   {
     "version": 1,
     "sections": [
       {
         "id": "splash-hero",
         "title": "Splash hero",
         "description": "Product cutout bursting from a colour splash",
         "fields": {
           "headline": { "type": "text", "label": "Headline", "required": true, "max": 60 },
           "product": { "type": "media", "label": "Product cutout (transparent PNG/WebP)", "required": true },
           "productAlt": { "type": "text", "label": "Product description for screen readers", "required": true },
           "link": { "type": "link", "label": "Button link" },
           "field": { "type": "color", "label": "Colour field" }
         }
       }
     ]
   }
   ```

   Field types: `text`, `richtext`, `media` (HTTPS), `link` (local path),
   `color` (`#rrggbb`). Unknown keys, missing required fields and unsafe URLs
   are rejected by the admin and the storefront alike.

2. Add a renderer here and register it in `SIGNATURE_RENDERERS` under the same
   ID. Build it from the art primitives in `@agency/components`
   (`LayeredMedia`, `DisplayHeading`, `ShapeDivider`, `Sticker`, `Motif`,
   `Marquee`) and the client's own SVG/illustration assets. Every visible
   string must come from `fields`; never hard-code client copy, prices,
   ratings or urgency.

3. The merchant then places it in the home layout:

   ```json
   { "id": "hero", "type": "signature", "signature": "splash-hero",
     "fields": { "headline": "…", "product": "https://cdn.shopify.com/…", "productAlt": "…" },
     "divider": { "bottom": "drip" } }
   ```

   Background, divider and decorations still apply around the renderer.

The storefront test `signature-sections.test.tsx` fails when a registry entry
has no renderer, so the two cannot drift.

## Rules

- Accessibility: decorative layers `aria-hidden`, real alt text for products,
  one `h1` per page (use `priority` to tell whether you are the first section),
  any motion behind `motion-safe:` or the `ui-*` animation classes (which stop
  under `prefers-reduced-motion`).
- Performance: when `priority` is true load the key image eagerly with
  `fetchPriority="high"`; otherwise lazy-load. Use `responsiveSrcSet` for
  Shopify CDN media.
