---
id: auth-form
type: pattern
status: reference
version: 0.2.0
---
# Authentication form

Compose familiar credential fields while leaving authentication to a real provider.

[Pattern category](../Forms%20-%20Pattern%20Library.md) · [Runnable composition](reference/auth-form-reference.html) · [Composition CSS](reference/auth-form.css)

## Content and anatomy

Sign-in heading, email, password, submit status and genuine recovery link. Use provider-approved passkey/SSO controls when selected; the reference deliberately has no real login.

## Flow and state ownership

Credentials submit only to the authorized authentication flow. Do not invent authentication, keep sessions in demo state or log passwords. Reference validates field shape and states that no authentication occurred.

The reference is an isolated composition. The platform adapter owns real URLs, data binding, persistence, authorization and server responses. Sample values are explicitly illustrative. Reuse component state contracts rather than adding conflicting copies of their behavior.

## Failure and edge cases

Use provider error and rate-limit responses. Preserve email but avoid persisting passwords. Recovery should not disclose whether a user exists.

## Customize and adapt

Select the brand, mode and density before styling. Start with semantic token overrides, then local component variables. Change composition with a named project variant when content or hierarchy changes. Preserve DOM reading order, labels, focus handling and messages. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

Permit paste and password managers, use autocomplete=username/current-password, label every field and preserve focus on errors.

Also verify 320px width, 200% text, long labels, keyboard operation, both modes and the actual platform editor/runtime. This reference does not imply a validated integration.

## Dependencies

- [Field wrapper](../../../components/forms/field/Field%20Wrapper%20-%20Component.md)
- [Button](../../../components/actions/button/Button%20-%20Component.md)

Load the dependency closure from [design-system.catalog.json](../../../design-system.catalog.json). Include shared styles once and initialize each interaction once after its markup exists.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2720)
