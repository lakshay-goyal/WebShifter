# React adaptation

[Adapters](../Platform%20Adapters%20-%20Overview.md)

**Status:** illustrative JSX; no React package or application is installed here. The canonical library remains vanilla HTML/CSS/JS.

Translate HTML attributes into JSX and define a stable props API around the same slots and states. Reuse the exported tokens and CSS instead of converting every CSS declaration into inline styles. The [button example](reference/ReactButton.jsx) preserves native button props and lets the application own state.

For interactive units, implement lifecycle-aware state and effects. Do not load a standalone DOM-query script repeatedly during rendering. A native dialog wrapper should synchronize open state with showModal/close, handle cancel/close events, and restore focus appropriately. Complex widget behavior needs its own testing; copying ARIA attributes alone does not recreate the interaction.

Generate stable unique IDs using the framework’s supported mechanism and avoid hydration-dependent random IDs. Keep server/client boundaries appropriate to the application. Business data, authorization and mutation handling remain outside decorative component styling.

Use the host project’s existing component library where its behavior meets the contract, especially for complex widgets absent from this vault. Map its semantic tokens and supported variants rather than forcing identical internal markup.

Verify selected components, keyboard flows, hydration, routing, real form outcomes and reduced motion in the project’s own test environment. Record deviations and the exact source version.
