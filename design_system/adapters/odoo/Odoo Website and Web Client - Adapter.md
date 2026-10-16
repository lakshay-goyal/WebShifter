# Odoo website and web client adapter

[Adapters](../Platform%20Adapters%20-%20Overview.md)

**Status:** adaptation guide and illustrative QWeb XML. No module install, asset integration or Odoo runtime test has been performed. Confirm exact Odoo version and whether the target is the website, portal, backend client or report.

Odoo’s web client uses Owl components and QWeb templates with Owl-specific directives. Use the Odoo lifecycle and component mechanisms instead of attaching standalone preview listeners to framework-owned DOM. [Official Owl components documentation](https://www.odoo.com/documentation/19.0/developer/reference/frontend/owl_components.html)

QWeb is the relevant templating reference for reusable XML structures. The appropriate directives and execution context differ between server-side and client-side usage. [Official QWeb documentation](https://www.odoo.com/documentation/19.0/developer/reference/frontend/qweb.html)

## Map the surface

| Surface | Approach |
| --- | --- |
| Website and portal | Owned/inherited QWeb templates and frontend assets for the exact version |
| Web client | Owl components, supported extension points and backend asset bundle |
| Reports/PDF | Separate print typography/layout; interactive contracts do not transfer |

[odoo-button.xml](reference/odoo-button.xml) shows an escaped label in a reusable server-side template. It is illustrative source for an existing module, not a complete installable addon. Wire it through the actual module manifest, assets and view inheritance described in the project’s Odoo vault.

Map semantic values into a namespaced stylesheet and respect the host’s existing Bootstrap/theme rules. Avoid broad global resets in the web client. Package only the selected component CSS and reconcile tokens with native styles; not every native control needs to be replaced.

Use Odoo data, translation and permission mechanisms. Prices, record IDs, submissions and business validation remain server-authoritative. Never infer API availability from a vanilla preview.

## Acceptance

Check module upgrade, asset loading, view inheritance, website editor behavior, Owl mount/unmount cleanup, keyboard/focus behavior, real form submissions and permission failures on the exact version. Promote this adapter to validated only after recording those results.
