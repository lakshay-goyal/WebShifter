# Style families: what kind of UI fits this industry

`ecom-research` reads this file first and records the chosen family at the top of
`context/research/category-conventions.md` (a `Style family:` line plus the reason).
`ecom-concept` and `ecom-design` then work inside that family using
[ART-DIRECTION.md](ART-DIRECTION.md).

A family sets **positioning, layout and feel** (how much space, how loud, how the
product is staged). It does not set fonts or colours: those still come from the
client's business, products and references (QUALITY.md), and two clients in the
same family must still look different (THREE-INPUTS.md: no rotating presets).

## Choose the family

Before you pick an exemplar, decide the **style family** for this client, in this
order:

1. `context/intake/style.json` → `style` (set by the agency in the client config).
   Any value other than `auto` wins.
2. What the brief says about positioning: price point, audience, words the client
   uses ("luxury", "fun", "for Gen Z", "handmade").
3. The default for the industry in the table below
   (`context/intake/style.json` → `industry`).

Then research the **top 5 brands in that industry and style family** (not only
the competitors in the brief) and use them in `ecom-research`. All three concept
directions in `ecom-concept` stay inside the chosen family; they differ in
exemplar, palette and layout, not in family. Record the family and why in
`brief.md`.

| Industry | Default family | Layout and feel that sells in this category |
| --- | --- | --- |
| Furniture, home decor, lighting | **Premium / luxe** | Room-scale scenes, generous whitespace, large editorial serif or refined grotesk, slow reveals, material and finish swatches, "shop the room" hotspots, dimensions drawn against a person |
| Office seating, ergonomic | **Premium technical** | Product as engineered object: cut-outs on floor planes, mechanism callouts, mono spec tables (see the furniture section below) |
| Jewelry, watches, luxury fashion | **Luxe** | Dark or ivory canvas, high-contrast serif, macro detail shots, very few products per row, slow cross-fades, no loud badges |
| Print-on-demand, custom gifts, stickers | **Playful** | Saturated colour blocks, chunky rounded display face, sticker and doodle motifs, wobbly or wavy section edges, marquee of designs, a big "make it yours" customizer entry, mock-ups on real objects, UGC grid |
| T-shirts, streetwear, merch | **Bold streetwear** | Giant condensed type, black/white plus one loud accent, drop-style collection headers, lookbook grids, model shots crossing the type, size guide as a graphic |
| Apparel, fashion (general) | **Editorial fashion** | See the apparel section below |
| Kids, toys, pet | **Playful** | Rounded shapes, primary palettes, the child or animal as hero, bouncy hover motion |
| Beauty, skincare, wellness | **Clean sensorial** | See the beauty section below |
| Food, beverage, bakery | **Appetite / fun** | See the beverage section below |
| Electronics, gadgets, tools | **Technical** | Dark or graphite canvas, product renders, exploded views, spec comparison tables, mono numerals |
| Handmade, crafts, organic | **Warm craft** | Paper and texture surfaces, hand-drawn marks, maker photography, earthy palette |
| Sports, fitness, outdoor | **Energetic** | Diagonal cuts, motion blur, athlete photography, high-contrast accent, performance numbers |

Mixed signals (a "luxury" print-on-demand brand, a "fun" furniture brand): the
brief wins over the table, and you note the conflict in `brief.md`. The table
picks the family; the rest of this document still sets the quality bar inside it.

## Page moves: Print-on-demand / custom products

Feel: playful, personal, made-for-you. The designs and the "make it yours"
moment carry it. Candidate exemplars: Bored Cow, Milky Mix and the Sound/BTR
Nation set.

| Page | Concrete moves |
| --- | --- |
| Home | A colour-blocked hero with the best-selling designs as stickers scattered around a mock-up on a real object, a design-name marquee, a "pick a product, pick a design" two-step band, and a UGC grid only from real customer photos. |
| Collection | Each theme or niche gets its own colour band and doodle motif. Cards show the design on the product with a colour-swatch row. |
| PDP | Live mock-up preview, colour and size chips in the shape language, a print-area callout and a "how it's made" strip from the real POD provider's facts. |
| Cart | Sticker-style thumbnails. The empty state is a blank T-shirt or mug waiting for a design. |
| About | The creators behind the designs, with their real work. |
| 404 | A misprinted giant numeral with the motif. |

## Page moves: Furniture / home decor (premium)

Feel: calm, expensive, considered. Space and material carry it. Candidate
exemplars: Mamonde's giant word (in a refined face), HUSH's editorial collage.

| Page | Concrete moves |
| --- | --- |
| Home | A full-bleed room scene with "shop the room" hotspots on real products, an oversized collection word, a materials band (wood, fabric, stone swatches from real products), and a slow horizontal room-by-room rail. |
| Collection | Room or range header scenes. Two-up large cards with a hover swap to the in-room shot. |
| PDP | Gallery that opens in the room, then detail and scale (real dimensions drawn against a person or a sofa), finish swatches and delivery/assembly facts only when supplied. |
| Cart | Quiet, wide, with finish chips and a real delivery-lead-time note when supplied. |
