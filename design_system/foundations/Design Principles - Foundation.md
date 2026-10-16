# Design principles

[Foundations](Foundations%20-%20Overview.md)

**Reuse decisions and behavior.** A project should not recreate a button, field or modal for each page. Shared contracts define anatomy and interaction; themes define identity; adapters use platform-native implementation units.

**Make state explicit.** Selected, loading, invalid, unavailable and empty are meaningful product states. Show honest server outcomes. A spinner is not a substitute for a recovery path, and sample data is not evidence of business performance.

**Let content determine composition.** Use fluid containers, wrapping rows and content-driven grids. Test real product names and translations. Do not force every client into one fixed page template or crop away important product information.

**Use native capabilities.** Start with links, buttons, inputs, tables, details and dialog. Preserve the platform’s editor, cart, account and authentication mechanisms where appropriate. Visual resemblance does not justify replacing working semantics.

**Keep identity configurable.** Values flow from primitive → semantic tokens → optional component overrides. A different brand should not require rewriting all component styles. New anatomy or behavior gets a named variant or new contract.

**Release deliberately.** Central authoring gives one source of design truth; project adoption remains explicit. Record versions and local differences. Changes to a brand palette can break contrast and changes to markup can break adapters, even when they look small.

A good addition solves a repeated need, has a clear boundary, composes existing parts where possible, and includes evidence of behavior. A screenshot alone is inspiration, not a component specification.
