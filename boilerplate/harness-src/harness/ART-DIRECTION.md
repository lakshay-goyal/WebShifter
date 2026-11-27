# Art direction: the positive quality bar

Read this first, before reference research, DESIGN.md, THREE-INPUTS.md or
QUALITY.md. Those documents say what must be true, safe and editable. This one
says what the store must look like: a bold, art-directed storefront for one
brand in one industry. A tuned starter does not meet this bar.

The boilerplate's components, tokens and recipes are the starting material.
Their default look (warm paper canvas, quiet serif, hairline dividers, white
product boxes) is a neutral fixture so that the starter renders. It is not a
direction. Every client store replaces it with a committed **signature system**
(section 4). The store should be hard to mistake for the starter, for another
client or for a different industry.

## 1. How to use this document

1. Open the twelve exemplar images in section 2 with your image-viewing tool
   and read each annotation beside its image. Each shows a set of *moves*:
   techniques you can reuse without copying the artwork.
2. Read the definition of bold and the generic anti-pattern list (section 3).
3. Pick **one primary exemplar** from section 2 or from the client's own URL
   research that fits the audience and catalog. Borrow at most two compatible
   moves from one supporting exemplar. Name them in `brief.md`. This follows
   the one-primary-direction rule in DESIGN.md and still lets you mix moves.
4. Commit a signature system of at least five concrete choices. Record it in
   the `design` section of `context/design/design-record.json`, under
   `signature_system` (section 4).
   `validate-design` / `bun run harness:design` rejects a missing system,
   fewer than five choices, or values that are adjectives or placeholders.
5. Apply the system to every page type using the industry feel spec
   (section 5). Then run the bold checklist in section 3 against your desktop
   and mobile previews before you ask for approval.

A move is a structural or visual technique, such as "the product cutout
crosses the display headline" or "wave-edged bands between sections". Carry the
move over. Never copy the reference's logo, illustrations, characters,
photographs, copy, packaging or trade dress. Build the move from the client's
own licensed assets or from original, authorized decoration.

## 2. The twelve reference exemplars

Each image is at `.agents/harness/exemplars/<filename>` in a client repository
(copied by create-client.sh) and at `boilerplate/<filename>` in the agency
monorepo; `python3 .agents/harness/exemplars.py` resolves either. Look at each one: the annotation names the moves,
the image shows their scale, density and colour. They are private study material
with third-party brand imagery: never publish them or copy them into the
storefront, theme assets, signature layer, `context/media/` or the moodboard.
The ID is the filename stem; the brand identifies the study, not a style to imitate.

### 175096ad5abae6faff09ad713beae894: Aura Bora (sparkling water)

Image: `.agents/harness/exemplars/175096ad5abae6faff09ad713beae894.jpg`

- **Motif:** an original illustrated world. The hero is a flat-colour desert
  with pink mesas, green cacti in flower, a lavender sky and a yellow sun disc,
  and small eye shapes hidden in the rocks. Small cactus and fruit spot
  illustrations come back inside testimonial cards.
- **Display type:** a condensed vintage serif wordmark. Section titles ("Shop",
  "Happy thoughts") are set in a chunky rounded sans with a black outline and a
  hard 3D offset shadow, sitting on a lavender paint-blob. Product names, prices
  and options are set in a typewriter monospace.
- **Palette roles:** cream canvas. Each flavour gets its own pastel (butter
  yellow, sage, peach, lavender, mint) used as a full tile fill. Black is used
  only for ink, outlines and shadows. A blush-pink band holds the testimonials.
- **Product in scene:** cans stand on a tile in their own flavour colour. The
  variety pack is a double-width feature card at the top of the grid.
- **Cards:** a flavour-colour image tile over a white info panel. Pill buttons
  have a 2–3px black outline and a hard offset black shadow. The CTA uses a
  brand verb ("Add to bouquet").
- **Dividers/shapes:** a green marquee strip right under the hero lists product
  attributes, separated by smiley icons. Blobs sit behind the headings.
- **Stickers/marquee:** an orange scalloped starburst badge on one card
  ("Limited edition!"), plus the attribute marquee.
- **Carry over:** (1) colour-code every product tile by its variant or flavour;
  (2) hard-offset-shadow buttons and cards as the shape language; (3) an
  attribute marquee band directly under the hero.

### 1a333639f3cf1025a5e6232813be748d: Krem (cake bakery; Cyrillic Tilda concept)

Image: `.agents/harness/exemplars/1a333639f3cf1025a5e6232813be748d.jpg`

- **Motif:** frosting. Section edges drip and wave like icing. Four-point
  sparkle stars and a hand-drawn squiggle ribbon sit under the header. A small
  cupcake doodle accents the hero.
- **Display type:** a heavy rounded extended sans in hot pink. Headlines are
  two-tone, with a darker pink first line and a lighter pink second line.
- **Palette roles:** a near-monochrome pink world: hot-pink action, blush
  surfaces, white cards and a cream band. It reads as committed, not as a
  neutral page with one accent.
- **Product in scene:** a macro photo of frosting with a glossy cherry fills the
  hero's right panel. The flavour grid shows cake cross-sections as squircle
  cut-outs, so the layers are the product story.
- **Cards:** rounded photo cards with a heart button. The occasion cards
  ("Bento", "Kids", "Birthday", "Wedding") are *rotated* a few degrees, each
  with a coloured label tab, overlapping like a hand of cards.
- **Dividers/shapes:** drip and wave SVG edges between bands. A tilted
  full-width band repeats the Cyrillic wordmark with plus signs between.
- **Stickers/marquee:** round "Top" badges on flavours. The tilted wordmark
  band acts as a static marquee. The mobile layout is a separate composition
  with a floating bottom icon bar, not a shrunken desktop.
- **Carry over:** (1) icing-drip or wave dividers derived from the product's
  material; (2) rotated, overlapping category cards; (3) macro cross-section
  cut-outs that show what is inside the product.

### 31dd303f593b9ff31a42cf3ef983932e: RoyalPet (pet supplies; Cyrillic)

Image: `.agents/harness/exemplars/31dd303f593b9ff31a42cf3ef983932e.jpg`

- **Motif:** the animal is the hero. Cut-out dogs and cats break the edges of
  rounded panels.
- **Display type:** a classic high-contrast serif for headlines over a clean
  sans. Giant outlined "ghost" type ("SPRING COLLECTION") sits behind a dog
  in a jacket.
- **Palette roles:** one saturated royal blue used as *whole surfaces*
  (campaign band, newsletter band, page backdrop), with white and pale-grey
  tiles. A restrained palette can still be committed.
- **Product in scene:** a large golden-retriever cut-out against a soft grey
  gradient in the hero. Products elsewhere are studio cut-outs on pale-grey
  tiles.
- **Cards:** pale-grey rounded tiles with no border, a cut-out product, and a
  name with a short use line.
- **Dividers/shapes:** 16–20px rounded panels stacked with consistent gutters.
  A values row uses circled line icons.
- **Stickers/marquee:** none. The ghost type does that job.
- **Carry over:** (1) one brand colour owning full-bleed bands, not only
  buttons; (2) oversized outlined ghost type behind a cut-out product in use;
  (3) the product's *user* (animal, person) as the hero subject.
  Caution: its trust/values rows are the generic part. Do not copy those.

### 35da72ac807d04d47c2b35719823d1f1: Milky Mix (milkshake bar)

Image: `.agents/harness/exemplars/35da72ac807d04d47c2b35719823d1f1.jpg`

- **Motif:** milk splash and drip. White droplets fly around the hero product,
  and a milk-drip edge pours the deep-indigo hero into the white page below.
  Small sparkle and burst doodles appear throughout.
- **Display type:** a very heavy rounded sans, two-tone ("Milky" in white,
  "Mix" in bubblegum pink), at roughly 10× body size. A yellow subhead sits
  under it.
- **Palette roles:** deep indigo hero surface, bubblegum-pink action and
  campaign band, butter-yellow and lavender organic blobs behind the product,
  and one flavour colour per product.
- **Product in scene:** a giant milkshake cut-out (whipped cream, strawberry,
  straw) breaks out of the blobs. White floating info chips name real
  attributes ("100% real ingredients", "Made fresh daily").
- **Cards:** rounded tiles filled with the flavour's colour (pink, chocolate,
  mango, cookies-and-cream blue), with the product cut-out and the name set in
  the matching dark tone.
- **Dividers/shapes:** drip edges, organic blobs and pill buttons with
  circular arrow end-caps.
- **Stickers/marquee:** a scalloped "20% OFF" sticker on a combo band. A rating
  chip sits in the hero. Both are claims and need real offers and real reviews.
- **Carry over:** (1) floating fact chips orbiting the hero product; (2)
  flavour-coded card fills; (3) a drip transition from a dark hero surface.

### 403debe2006672d6f71a4b275a9c394d: Seed (probiotics; marketplace brand store)

Image: `.agents/harness/exemplars/403debe2006672d6f71a4b275a9c394d.jpg`

- **Motif:** product codes as a typographic system. "DS-01" and "DM-02" sit in
  outlined pills before each product name. Hands and nature appear in the
  photography.
- **Display type:** a precise geometric grotesk, medium weight, large in the
  hero over a photo. It is restrained but exact.
- **Palette roles:** one family of forest greens (deep forest surface, moss
  product glass, pale sage cards) plus a cream canvas. It is monochrome-green,
  not neutral.
- **Product in scene:** a hand holding the jar in the hero (shallow depth of
  field), a family group shot of jars and boxes on cream, and an open palm with
  capsules on grass beside the product tile.
- **Cards:** a bento grid of 16px rounded tiles. A dark-green product tile is
  paired with a lifestyle photo tile of equal size. A small "Bestseller"/"New"
  chip appears where it is true.
- **Dividers/shapes:** gutters, no rules. Rounded tiles carry the whole
  rhythm.
- **Stickers/marquee:** none.
- **Carry over:** (1) a product-code pill system; (2) bento pairs of product
  and real use; (3) one hue family committed across every surface.

### 6227e400953ae2a81c259163869547d0: GULP (fresh juice)

Image: `.agents/harness/exemplars/6227e400953ae2a81c259163869547d0.jpg`

- **Motif:** the brand mark as a pattern. The page backdrop is orange, tiled
  with rotated "G" monograms. Wavy, scalloped edges top and bottom a black
  band.
- **Display type:** a 1970s psychedelic flared display face, white over the
  sky in the hero and orange on the black band and white page. Small caps sans
  is used for body.
- **Palette roles:** juice orange (brand and backdrop), black (a full-width
  "Why" band), white page, and the real fruit colours in photography.
- **Product in scene:** a low-angle photo of three hands raising bottles against
  a blue sky with clouds. In the flavour cards, each bottle sits on a bed of
  its own ingredient (oranges, tomatoes, strawberries).
- **Cards:** full-bleed ingredient-bed photos with square-ish corners. The
  name and price sit on one line under the photo in display caps, with a one-line
  description.
- **Dividers/shapes:** scalloped/wavy band edges.
- **Stickers/marquee:** none. The monogram pattern carries the identity.
- **Carry over:** (1) product photographed on its own ingredient or material;
  (2) a wavy-edged contrast band; (3) a monogram repeat pattern as a backdrop.

### 74489bb41d6a31e45a7afaa0398b3f06: NovaTrend (general fashion/electronics marketplace)

Image: `.agents/harness/exemplars/74489bb41d6a31e45a7afaa0398b3f06.jpg`

- **Motif:** a giant red-orange organic shape (like a lounge chair) behind a
  model cut-out. Floating white product chips with thumbnail, name and price
  surround the model like hotspots.
- **Display type:** a bold geometric sans headline at a large size over plain
  body sans.
- **Palette roles:** white and light-grey surfaces, red-orange action and
  shapes, a black campaign panel.
- **Product in scene:** the model wears and carries the catalog. Chips link to
  the actual items.
- **Cards:** light-grey rounded product tiles with "New"/percentage badges,
  heart buttons and rating rows.
- **Dividers/shapes:** pill CTAs and one big organic blob.
- **Stickers/marquee:** an announcement bar, discount badges, a flash-sale
  countdown and a "Loved by 50,000+" avatar stack.
- **Carry over:** (1) floating product hotspot chips around the hero subject,
  using real names and prices; (2) one oversized colour shape behind a cut-out.
  **Cautionary:** everything below the hero is the generic marketplace
  template (trust-icon row, uniform grey boxes). The countdown, ratings and
  customer counts are claims and need real backing. Use this exemplar only for
  its hero moves.

### 7ea431a6a1e927ffd84964d3830370fb: Bored Cow (animal-free milk)

Image: `.agents/harness/exemplars/7ea431a6a1e927ffd84964d3830370fb.jpg`

- **Motif:** a kinetic text ribbon. A pale-blue ribbon of outlined condensed
  caps ("THE FIRST MILK ALTERNATIVE TO DO IT ALL") snakes across the hero
  photo like a banner in the wind. The illustrated cow characters live on the
  packaging.
- **Display type:** a heavy condensed grotesque in all caps for the manifesto
  headline and for the "SHOP VANILLA" labels.
- **Palette roles:** a violet tactile hero surface, yellow pill CTAs with black
  outlines, a cream page, and pack colours (blue, red, pink) for the products.
- **Product in scene:** hands pour the carton into a glass over a fuzzy violet
  shag surface, shot from above. Texture is the scene.
- **Cards:** no card at all. Carton cut-outs stand on the cream page with large
  condensed labels under them.
- **Dividers/shapes:** a rounded hero frame and a retailer-logo strip in a
  lavender outlined capsule.
- **Stickers/marquee:** the logo marquee *has a visible pause button*. The
  hero motion also has a pause control. This is the accessible version of
  motion.
- **Carry over:** (1) a text ribbon crossing the hero photo (static by default,
  pausable if animated); (2) a tactile, coloured surface as the scene;
  (3) cardless cut-outs with oversized condensed labels.

### 801b436f6240869fb6c804178fb7bfb4: Sound, BTR Nation and RUVI (welcome-email set on magenta)

Image: `.agents/harness/exemplars/801b436f6240869fb6c804178fb7bfb4.jpg`

- **Motif:** real nutrition callouts. Circular bubbles ("8G plant protein",
  "0G added sugar") connect to the pack with hand-drawn leader lines. Real
  ingredients (chocolate, cinnamon, peanut butter, fruit) are cut out and bleed
  off the edges.
- **Display type:** a heavy condensed sans in caps ("CHOOSE YOURS", "WHAT
  OTHERS SAY"), a slanted heavy italic for the offer, and widely tracked
  eyebrows ("H E R E ' S  Y O U R").
- **Palette roles:** each brand owns one: olive green with citrus orange
  (Sound), coral red with yellow (BTR), hot pink with fruit colours (RUVI).
- **Product in scene:** a hand holding the can next to a hand holding an
  orange over a macro citrus photo, and packs exploding with fruit.
- **Cards:** half-circle colour stages behind product shots. Rounded,
  organically shaped testimonial panels in olive.
- **Dividers/shapes:** organic blobs, a dashed coupon chip ("HELLO-15") and
  big rounded panel ends.
- **Stickers/marquee:** a thin top strip of real product claims ("No added
  sugar. No sugar alcohols.").
- **Carry over:** (1) leader-line callouts pointing to *real* product facts;
  (2) ingredient cut-outs bleeding off section edges; (3) widely tracked
  eyebrows over heavy condensed headings. Offers, codes and reviews are content
  and must be real.

### a37f48869d72926aec60a4316bdd998d: Eco Fruits (juice cans; Cyrillic)

Image: `.agents/harness/exemplars/a37f48869d72926aec60a4316bdd998d.jpg`

- **Motif:** floating ingredients and pill tags. Fruit slices, berries and
  kiwis float around the products. Rotated outlined pill stickers ("B2, B6",
  "Vitamin C", "Mg") are scattered over a bento of colour tiles.
- **Display type:** a huge rounded geometric sans. The flavour name ("Zest
  Citrus") spans the hero, and the tilted can *splits the word*. A slide
  counter "05 ——→" is set in small type.
- **Palette roles:** a lime-green hero panel, orange action, and one colour per
  flavour (green, berry pink, citrus orange) used for halos and pill buttons.
- **Product in scene:** the can bursts from a juice splash with fruit. A row of
  mini cans along the hero's bottom edge acts as a flavour selector. The contact
  form sits over a macro photo of raspberries swirling in juice.
- **Cards:** no box. Each can floats in a soft radial glow of its flavour
  colour, with a pill button in the same colour.
- **Dividers/shapes:** 32px rounded panels, pills and soft glows.
- **Stickers/marquee:** rotated ingredient pill stickers.
- **Carry over:** (1) the product splitting an oversized headline word;
  (2) a flavour-colour glow halo instead of a card; (3) scattered rotated pill
  tags naming real ingredients.

### daade9ae4d8d43900601969e49356704: Mamonde (skincare)

Image: `.agents/harness/exemplars/daade9ae4d8d43900601969e49356704.jpg`

- **Motif:** weightless products and 3D jelly flowers. Bottles tumble through
  a blue sky with clouds, next to glossy, translucent 3D flower shapes taken
  from the brand's own floral mark. The backdrop is a macro of skin with a
  swatch of the cream.
- **Display type:** a wide extended geometric sans in white over the sky. Late
  in the page, a giant black "FLORA" runs the full width, and an open jar
  cut-out overlaps and cuts through the letters.
- **Palette roles:** sky blue, packaging pink, a lavender-to-rose gradient
  band, and a deep navy action pill.
- **Product in scene:** floating in the sky in the hero, a family arrangement
  of boxes, jars and bottles on soft grey, and the jar breaking the giant word.
- **Cards:** white cards with gradient-washed (pink/lilac/aqua) product
  stages, set in a rail.
- **Dividers/shapes:** 24px rounded panels and a soft gradient band.
- **Stickers/marquee:** none.
- **Carry over:** (1) the product line's name as a giant word with the product
  breaking through it; (2) weightless floating product scenes; (3) a 3D motif
  derived from the brand's own mark.

### videoframe_7767: HUSH (bags/fashion; video frame)

Image: `.agents/harness/exemplars/videoframe_7767.png`

- **Motif:** liquid chrome. Chrome blobs, ribbons and mirror-finish mannequin
  heads appear as sculptural props.
- **Display type:** an enormous black grotesk ("DESIGN / your choice") that
  fills the hero width. A pink bag cut-out with a chrome handle sits *over* the
  letters. A giant dusty-rose "HUSH" wordmark appears lower, partly covered by
  a photo. Navigation is a tiny vertical text list in the corner.
- **Palette roles:** a white canvas, one committed dusty rose (a full band,
  buttons and the wordmark), chrome greys and black ink.
- **Product in scene:** bag cut-outs floating over type, and products presented
  on tall arched (rounded-pill) frames.
- **Cards:** an arch-shaped frame on the rose band, with a small "Iterate" tag
  chip, the name and year, and a white pill "Learn more".
- **Dividers/shapes:** arches, pills, and collage-overlapping photos.
- **Stickers/marquee:** tab-style labels ("Bloggers' choice / NEW ARRIVALS /
  Bestsellers") as section navigation.
- **Carry over:** (1) the product overlapping oversized display type; (2) arched
  product frames; (3) one committed signature colour plus a sculptural prop
  motif.

### Patterns across the twelve

Each exemplar commits to at least five of these: a characterful display face
used very large; a palette whose colours fill whole surfaces; a non-rectangular
shape language (wave, drip, scallop, arch, blob, tilt, hard shadow); a
recurring motif derived from the product or the brand; a product-in-scene hero
where the product breaks a frame or crosses type; and a card treatment that is
not a white box. None of them is a paper background with one accent button.

## 3. What "bold" means (checkable)

A storefront is bold when an independent reviewer can tick **at least six** of
these traits on the home page, and at least three on each other page type:

| # | Trait | Check |
| --- | --- | --- |
| B1 | Display scale | Hero display type is at least 5× the body size on desktop (for example 80px over 16px) and at least 2.75× on mobile, set in the committed display face. |
| B2 | Characterful face | The display face differs from body text in family or in a distinct cut (condensed, extended, rounded, outlined, flared, high-contrast), chosen for the industry. "Bold weight of the body font" does not count. |
| B3 | Colour on surfaces | At least one non-neutral brand colour fills a full-bleed band or panel at least 40% of the viewport high, and at least three palette roles go beyond canvas, ink and action. |
| B4 | Shape language | One non-rectangular shape vocabulary (wave/drip/scallop edge, arch, blob, tilt, clipped corner, hard offset shadow, signature radius) appears in at least three places on the page. |
| B5 | Recurring motif | One brand- or product-derived motif appears on at least three page types, not only on the home hero. |
| B6 | Product in scene | The hero shows the product (or its user) staged: a cut-out crossing type or a frame edge, a layered scene, an ingredient or material bed, or a photo of real use. A product photo in a rectangle beside text does not count. |
| B7 | Card treatment | Product cards use a committed treatment (colour-coded stage, cardless cut-out, arch frame, hard shadow, glow halo, material plinth). White box + grey image + text does not count. |
| B8 | Pace changes | The home page has at least two changes of pace (a full-bleed colour band, a marquee/ribbon, an oversized-type moment, a scene section). No three consecutive sections share the same background and layout. |
| B9 | Industry legibility | With the logo covered, a reviewer names the industry within five seconds. Swapped onto another client's catalog, the page would look wrong. |
| B10 | Mobile art direction | Mobile has its own composition (crop, stacking order, scale of type and scene), not a proportional shrink. |

### Generic anti-patterns (each one is a red flag)

- G1 Off-white or paper canvas everywhere, with colour only on buttons and links.
- G2 A quiet serif display over a sans body at modest sizes (under 4× body).
- G3 A 50/50 hero: text block on one side, one photo in a rectangle on the
  other, with no layering.
- G4 A four-up grid of identical white product boxes with a grey image stage.
- G5 Hairline dividers and one uniform 8–12px radius as the only shape language.
- G6 A centred "Shop by category" heading over equal boxes, repeated per section.
- G7 A filler trust-icon row (free shipping / secure payment / support) used as
  decoration.
- G8 Every section on the same background, with the same left-aligned
  heading-plus-grid layout.
- G9 Generic stock lifestyle photography unrelated to the client's products.
- G10 The result would pass for the boilerplate starter after a colour and
  font swap.

**Fail rule.** The combination *paper background + one accent button +
serif-over-sans + 50/50 hero + four-up white product boxes* (G1–G4) is an
automatic fail, however polished the spacing. Three or more anti-patterns on the
home page, or fewer than six bold traits, also fails the art-direction bar.
Record the trait and anti-pattern tally in `brief.md` with the preview that it
judges. Human review makes the final call. The validator only checks that the
signature system exists and is concrete.

## 4. The required signature system

Commit **at least five** of the eight elements below. Each value must be a
concrete, buildable specification: a named face with weight and size, colour
values with their roles, a shape with dimensions, a motif with its source and
placements. An adjective such as "clean", "modern", "minimal", "neutral",
"premium" or "warm" is not a value. Neither is "TBD".

| Element | A concrete value names… | Example value |
| --- | --- | --- |
| `display_face` | Family (licensed or OFL), weight, cut, size clamp, case/tracking, where it is used | "Bowlby One SC 400, uppercase, -0.02em, clamp(4.5rem, 12vw, 11rem) for hero and heat-level titles; Space Mono 700 for Scoville numbers" |
| `palette_roles` | At least three colour values with roles, including which ones fill surfaces | "canvas #FFF4E0 masa cream; ink #1B0F0A; habanero #FF5A1F full-bleed hero and heat band; chile verde #2F6B3A recipe band surface; label yellow #FFD23F heat badges" |
| `shape_language` | The shape, its dimensions and where it repeats | "Flame-tooth edge (14px zigzag, 28px period) on the bottom of every full-bleed band; 999px pill buttons with 3px ink outline and 4px 4px 0 hard shadow; bottle-shoulder arch on card stages" |
| `recurring_motif` | What it is, what it is derived from, and the page types where it recurs (at least three) | "Five-pepper heat meter filled from each sauce's real Scoville rating, on hero, collection cards, PDP buy box and empty cart" |
| `card_treatment` | Stage, crop, frame, badge and hover for the product card | "Bottle cut-out on an arch-top tile in its own heat colour, Space Mono Scoville chip, heat meter, hover tilts the bottle 6°" |
| `hero_scene` | Subject, layering, crop and type relationship | "The flagship bottle at 140% scale crossing the stacked sauce name, standing on a bed of the brand's own dried chiles, a sauce drip running into the flame-tooth edge" |
| `imagery_treatment` | Photo style, backgrounds, crops and ratios | "Catalog: bottle cut-outs on heat-colour tiles at 4:5; ingredient macros at 1:1 of the real chiles; food scenes: one overhead plate per sauce at 16:9 / 4:5 mobile" |
| `motion_personality` | Easing, duration, what moves, and the reduced-motion equivalent | "Snappy: 180ms cubic-bezier(.3,1.4,.5,1) overshoot on button press; heat meter fills once on first view; reduced motion shows the final state" |

The examples describe a fictional hot-sauce brand: copy their concreteness,
never their values.

Record it in the `design` section of `context/design/design-record.json` (a
deprecated `client-design.json` is only read, for one version, until
`cli.py stamp-design --migrate` merges it):

```json
"signature_system": {
  "primary_exemplar": "reference ID, URL or 'original' plus the moves borrowed",
  "choices": [
    {
      "element": "recurring_motif",
      "value": "Five-pepper heat meter filled from each sauce's real Scoville rating",
      "surfaces": ["home", "collection", "pdp", "cart"],
      "rationale": "Buyers choose by heat; the motif makes the heat level visible everywhere"
    }
  ]
}
```

The validator enforces these rules:

- `signature_system` is present and has at least five choices, each with a
  distinct `element`.
- No value is a placeholder. It fails if it contains TBD, TODO, TBC, REPLACE,
  `?`, "lorem" or "placeholder", or if it consists only of vague words
  (neutral, clean, modern, minimal, simple, elegant, premium, bold, playful,
  warm, fresh, classic, subtle, refined, editorial and similar) plus generic
  nouns such as "palette", "type" or "cards". It needs at least two concrete
  words: a name, number, colour, dimension or object.
- `palette_roles` holds at least three colour values (hex, `rgb()`,
  `hsl()`, `oklch()`, `oklab()`, `lab()`, `lch()` or `var(--token)`).
- `recurring_motif` lists at least three page types in `surfaces`.
- Every choice lists at least one surface and has a non-empty rationale.

Tokens, component parameters and the custom composed regions in
`component-map.json` must implement these values. A signature system that never
reaches the rendered store fails the `client-design-match` review.

## 5. Industry feel, page by page

Every page type carries the signature system. Quieter operational pages (cart,
search) keep the palette, shape language and motif. They reduce scale, not
identity.

| Page | Must carry | Signature moment |
| --- | --- | --- |
| Home | Hero scene, display face at full scale, at least two pace changes, motif at least twice, card treatment on the product rail | The hero scene plus one mid-page band (scene, ribbon, oversized word) |
| Collection | A header band in a palette surface colour with the display face at range scale, card treatment, filters and chips in the shape language | Per-range scene or motif in the header; a feature card that breaks the grid rhythm |
| PDP | Staged gallery (scene, detail, scale), buy box in the shape language, real facts made visual | A below-the-fold story section (material/ingredient callouts, use scene) built from real data |
| Cart | Palette, shape language, card stage thumbnails, branded empty state | Empty cart: motif illustration plus routes back into ranges |
| About | Full-bleed scenes, oversized type, motif, the client's real people/process/place where supplied | A chapter-style story with at least one full-bleed colour band |
| Search | Field and suggestion chips in the shape language, card treatment for results | No-results state: motif plus category shortcuts |
| 404 | Display face at hero scale, motif, helpful links | A small art-directed scene (with client-approved copy) instead of a plain error line |

### Furniture / office seating

Feel: engineered, tactile, confident. The chair is an object of mechanism and
material, not a lifestyle prop on paper. Candidate moves (pick one primary
exemplar and one supporting exemplar): Mamonde's giant word with the product
breaking it, Seed's code-pill system, RoyalPet's single committed surface colour
and ghost type. The first office-seating build fell
into the anti-patterns: paper canvas, olive accent, quiet serif, 46/54 text and
image hero, studio cards in white. That is G1–G4, a fail.

There is deliberately no ready-made furniture signature system: derive it from
this client's own mechanisms, materials, ranges and exemplar moves, so two
seating clients never share one look.

| Page | Concrete moves |
| --- | --- |
| Home | The range name runs the full width in the committed display face. The product cut-out crosses it on a floor plane in a surface colour, with leader-line callouts to real mechanisms. Below come a full-bleed band in a second surface colour with ghost model codes, a mosaic of the client's real ranges, each on its own surface colour, and a model-code marquee. |
| Collection | A range header band in the range colour with a giant range word and a range scene. Plinth cards carry model-code chips. A real compare toggle and filter chips use the committed shape language. |
| PDP | The gallery opens on a cut-out with the motif drawn from real adjustment ranges. A scale view sets real dimensions against a human silhouette. Mesh and fabric macro swatches follow. The spec table is set in mono. Delivery and assembly appear only when supplied. |
| Cart | Plinth thumbnails and code chips. The empty cart shows the motif around an empty seat outline. |
| About | A workshop or factory chapter using real photos. Oversized numerals only for verified facts (year founded, models). The committed surface colours alternate as full-bleed bands. |
| Search | Model-code-aware suggestions shown as mono chips. No results shows a product silhouette with the motif and links to the real ranges. |
| 404 | A giant numeral in the display face with a tilted product cut-out leaning on it, and range links. |

### Beverage / food

Feel: appetite, fun, flavour. Colour and liquid shapes carry it. Candidate
exemplars: Aura Bora, GULP, Milky Mix, Eco Fruits and Krem.

Example signature system:
- `display_face`: "Fredoka 700 at clamp(3.5rem, 10vw, 9rem), two-tone lines; Space Mono 400 for names and prices".
- `palette_roles`: "canvas #FFF6E8; ink #1E1A3A; one fill per flavour #F9D65C / #BFE3B4 / #F6B3A0 / #C8C2EE; band #1E1A3A indigo hero surface".
- `shape_language`: "24px-amplitude drip SVG edges between bands; pill buttons with 3px ink outline and 4px 4px 0 ink offset shadow".
- `recurring_motif`: "Original SVG cut-outs of the real ingredients scattered at section edges, on home, collection, PDP, cart empty state and 404".
- `card_treatment`: "Pack cut-out on its flavour fill, name in the flavour's dark tone, ingredient bed photo when supplied".
- `hero_scene`: "Hands raising the pack against sky, with the display headline behind and a static text ribbon crossing the photo".

| Page | Concrete moves |
| --- | --- |
| Home | Hero scene with ingredient scatter, then an attribute marquee (real attributes only), a flavour-coded grid with a double-width bundle card, a contrast band with drip edges, and an ingredient-bed flavour rail. |
| Collection | The header fills with the collection's flavour colour. Flavour chips are filters. Cards carry their flavour colour. |
| PDP | The pack sits on its ingredient bed. Leader-line callouts show the real nutrition facts. The flavour colour takes over the buy box surface. |
| Cart | Line items get flavour-colour stages. The empty state is a tipped-over can with the ingredient scatter. |
| About | The farm, kitchen or founders in real photos, with drip-edge chapter bands. |
| Search | Flavour chips as suggestions. No results shows an empty glass illustration. |
| 404 | "Spilled" scene with the drip edge, the display face and flavour links. |

### Beauty / skincare

Feel: sensorial, luminous, precise. The texture of the formula and of skin
carries it. Candidate exemplars: Mamonde and Seed.

Example signature system:
- `display_face`: "Syne 700 extended at clamp(3rem, 9vw, 8rem); Inter 400 body".
- `palette_roles`: "sky #8FB8F0 hero; packaging rose #F4A8C4; gradient band #CFCBF4 to #F6B8CF; action navy #12157A; canvas #FAF8FB".
- `shape_language`: "32px rounded panels, full pill buttons, translucent 3D blooms derived from the brand mark".
- `recurring_motif`: "Formula smear: a macro texture swatch of the actual product, used behind headings on home, PDP, About and the cart empty state".
- `card_treatment`: "Product on a gradient stage of its product line, with a 1:1 texture-swatch inset on hover".
- `hero_scene`: "Products floating weightless in sky at three depths with the blooms, and the headline in white extended type".

| Page | Concrete moves |
| --- | --- |
| Home | Floating hero, a product-line name as a giant word with the jar breaking through it, a gradient-band ritual chapter and a texture-swatch rail. |
| Collection | Routine or skin-concern header bands in gradient pairs. Concern chips use the pill shape. |
| PDP | Gallery: product, texture smear and in-hand scale shot. Ingredient callouts appear only for listed ingredients. Usage steps use oversized numerals. |
| Cart | Gradient stages, plus routine-completion suggestions from real catalog relations. |
| About | Lab or founder chapter, skin-macro full-bleed, the brand mark's 3D bloom. |
| Search | Concern and ingredient chips. No results shows an empty jar with a bloom. |
| 404 | A giant word with a floating bottle, on a gradient band. |

### Apparel / fashion

Feel: attitude and editorial confidence. Type and the body carry it. Candidate
exemplars: HUSH and the NovaTrend hero.

Example signature system:
- `display_face`: "Archivo 900 at clamp(4rem, 14vw, 13rem), tight -0.04em, mixed case; Archivo 400 body".
- `palette_roles`: "canvas #FFFFFF; ink #0A0A0A; signature rose #D9737F full band and wordmark; chrome #C8CCD2 props; sale ink #0A0A0A on rose".
- `shape_language`: "Tall arch frames (border-radius 999px 999px 24px 24px) for product media; pill tabs; collage overlaps of 8–12%".
- `recurring_motif`: "Original chrome 3D object renders on home, collection header, About and 404".
- `card_treatment`: "Cut-out on a rose arch frame, with a tag chip only for real attributes ('New', a real collection name)".
- `hero_scene`: "Model or product cut-out crossing the giant headline, with hotspot chips showing real item names and prices".

| Page | Concrete moves |
| --- | --- |
| Home | Giant type hero with the cut-out over it. A rose band with tabbed arrivals and bestsellers, built from real merchandising. Collage chapters and a giant wordmark section. |
| Collection | A look-led header with the arch-frame grid. One editorial look card in every row of eight. |
| PDP | A full-height gallery with arch crop, the fit and size guide drawn as a graphic, and "complete the look" from real relations. |
| Cart | Arch thumbnails and a rose summary panel. |
| About | Collage of studio, process and team, with the giant wordmark. |
| Search | Trending searches shown only if they are real analytics. Otherwise show collection chips. |
| 404 | A chrome object and the giant type, with links to collections. |

Other industries follow the same method. Pet, for example: the animal is the
hero (RoyalPet). Wellness: hands and nature with code pills (Seed). Bakery:
frosting drips and cross-sections (Krem).

## 6. Truth guardrails apply to content, not to visual boldness

The harness's truth rules cover **content**: claims, prices, discounts, reviews
and ratings, review counts, customer counts, urgency (countdowns, stock
scarcity), certifications, delivery promises, retailer relationships and
signup or purchase success. Each one appears only when it is real, sourced and
approved. A reference that shows a rating chip or a countdown does not make one
true.

These rules never limit **visual** boldness. Colour, scale, shape, motif,
illustration, layering, texture, collage and motion are design decisions and
are expected to be bold. "Avoid misleading content" is not a reason to choose a
paper background, a small serif or white boxes. If a move needs content you do
not have (a callout needs a fact, a hotspot needs a price), keep the move and
fill it with real data, or use another expressive move. Do not drop back to
the generic layout.

Accessibility and performance are constraints that boldness meets. They are
not excuses to avoid it: text keeps 4.5:1 contrast on every coloured surface
(pick ink per surface); decoration is `aria-hidden` and pointer-free; looping
motion has a pause control and a reduced-motion static state; display fonts are
subset with fallbacks; the hero cut-out is a sized, optimised LCP image;
decorative SVG stays small and inline. Mobile receives its own art-directed
crop.

## 7. Platform notes

**Shopify (Hydrogen/React).** Put signature tokens (palette roles, display
face, radii, shadows, motion) in the client token fragment and the theme
layer. Build signature regions (hero scene, drip or wave dividers, ribbon,
callout overlay) as small client-owned section components with named media
slots. Register them in the structured `HomeSections` layout so merchants can
reorder them, toggle their visibility and replace their media. Keep decorative
SVG in the component, not in Liquid or CMS copy. Product data stays
loader-owned.

**WordPress (WooCommerce blocks).** Express palette roles, font families and
radii in `theme.json`/Global Styles presets and `--agency-ui-*` tokens. Express
shape language and card treatments as block style variations. Build signature
regions as `agency-ui/*` patterns or bounded dynamic blocks with native media
controls. Keep motif SVGs as theme assets referenced by block attributes, so
editors can change media without code. Native Woo cart, checkout and product
forms keep their behaviour and take the signature styling through block
styles.
