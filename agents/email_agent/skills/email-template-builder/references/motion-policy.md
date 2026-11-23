# Motion and interactivity policy

Source: PRD §14.6, with rule A-07 (PRD §20.6) and the tier table (PRD §12.4). Read this
only when the plan entry's `motion` is not `none`. If it is `none`, add no motion.
The plan decides whether an email has motion; this skill only implements it.

## Facts

| Fact | Evidence |
|---|---|
| JavaScript does not run in email clients. | [U] — no client documents support; Mailpit scores `<script>` as unsupported everywhere [V][EM-20] |
| CSS animation and transitions work in Apple Mail only. | [V][EM-8] |
| Animated GIF is supported everywhere except older Outlook on Windows, which shows a static frame. | [V][EM-8] |
| `:hover` works in Gmail web, Apple Mail and Yahoo, but not on mobile Gmail or in Outlook on Windows. | [V][EM-8] |
| AMP for Email requires per-sender registration with Google and is unsupported by Apple Mail and Outlook. | [V][EM-14] |

## Policy

| Technique | Use | Conditions |
|---|---|---|
| Static design quality (type, spacing, colour, imagery) | Always | This is where refinement comes from |
| Hover states on buttons and links | T2, T3 | Pure enhancement; no information depends on it |
| CSS fade or slide-in on hero | T3 only | Inside `@media (prefers-reduced-motion: no-preference)`; the un-animated state is the complete design |
| Animated GIF | T2, T3, at most one per email | First frame is a complete, meaningful image; under 500 KB [R]; no flashing between 2 and 55 Hz [V][EM-19]; descriptive alt text; supplied by the business or built from supplied assets |
| Countdown timers, live content images | Not generated | Require a third-party runtime service |
| AMP for Email, embedded video, forms | Not generated | Poor support; out of scope for static templates |
| JavaScript | Never | Does not execute |

The generator does not create animated assets itself in this phase. It specifies them
(dimensions, frame content, fallback frame) in the content file when the plan calls
for one, and uses a static image until the asset is supplied.

## How to implement each permitted technique

You never write CSS in a source. Motion comes from theme classes.

| Plan `motion` | Tier | What to do in `source.mjml` |
|---|---|---|
| `none` | any | Nothing. No GIF, no `motion-fade` class |
| `css` | T3 | Add the `motion-fade` class after the hero image's class: `<mj-image mj-class="hero-img motion-fade" … />`. The theme holds the animation inside `@media (prefers-reduced-motion: no-preference)`. Use it on the hero only, once |
| `gif` | T2, T3 | Use the image snippet with the GIF URL given in the content file. One GIF per email. Until the business supplies the asset, the content file carries a static image: use that and add nothing else |
| `css` or `gif` | T1, T4 | Not permitted by the tier table. Do not add motion; report the plan entry for `email-strategy-planner` |

Hover states are already in the theme for buttons; there is nothing to add.

## Checks

- A-07 (critical): any animation or transition outside `@media (prefers-reduced-motion: no-preference)`. `template lint` checks this automatically.
- No flashing content: you check a GIF against the content file's description of its frames. If the description is missing, say so; do not judge an asset you cannot see.
- TIER-03 (warning, toolkit check): motion in the template that the plan does not call for, or more than one GIF.
- I-06: a single animated GIF stays under 500 KB [R]. This needs the network and is checked by the audit, not here.
- Look at the previews: they are rendered with reduced motion, so they show the un-animated state. It must be the complete design.
