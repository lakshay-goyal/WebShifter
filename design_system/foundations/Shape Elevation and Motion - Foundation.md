# Shape, elevation and motion

[Foundations](Foundations%20-%20Overview.md)

## Shape

Primitive radii define none, small, medium, large and pill. Semantic roles map them to controls, cards and overlays. A brand can use square controls with softly rounded cards; avoid applying one arbitrary radius to everything. Border width is independently adjustable. Use a visible border when a boundary matters rather than relying only on a faint shadow.

## Elevation

`--ss-shadow-raised` supports temporary or elevated surfaces. Ordinary cards default to a border without a shadow. Do not add shadows to every nested block; that makes hierarchy harder to read. Elevation is visual treatment, not an interactive state.

The ordinary stacking tokens are base, sticky, popover and toast. Native modal dialogs occupy the browser’s top layer; a large z-index on a generic element is not equivalent. Before adding another layer, check clipping and stacking contexts created by transforms or overflow.

## Motion

Use fast and normal durations plus the shared easing curve for short changes that help people track an action. The default button changes background briefly; references avoid autoplay, parallax and persistent shimmer. Layout should remain understandable with all animation removed.

The base stylesheet disables animation, transitions and smooth scrolling under `prefers-reduced-motion: reduce`. If an adapter adds essential timed feedback, make the meaning available through text/state as well. Do not communicate success only through a brief animated checkmark.

Changing shape, border width or scale can alter layout and focus visibility. Recheck button alignment, input height, long labels, overlay scrolling and mode contrast after theme changes.
