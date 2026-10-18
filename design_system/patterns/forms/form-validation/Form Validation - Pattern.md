---
id: form-validation
type: pattern
status: reference
version: 0.2.0
---
# Form validation

Make failed submission recoverable without discarding entered values.

[Pattern category](../Forms%20-%20Pattern%20Library.md) · [Runnable composition](reference/form-validation-reference.html) · [Composition CSS](reference/form-validation.css)

## Content and anatomy

Visible labels, inline messages, error summary links, submit state and success status. Reference validates a required email and project name locally.

## Flow and state ownership

Validate on submit; associate errors with controls; focus the summary; clear resolved errors on the next submit; retain values. Production repeats validation and authorization server-side.

The reference is an isolated composition. The platform adapter owns real URLs, data binding, persistence, authorization and server responses. Sample values are explicitly illustrative. Reuse component state contracts rather than adding conflicting copies of their behavior.

## Failure and edge cases

Server failure leaves fields intact. Duplicate requests and stale responses must not overwrite a later successful submission. Never store credentials in the vault.

## Customize and adapt

Select the brand, mode and density before styling. Start with semantic token overrides, then local component variables. Change composition with a named project variant when content or hierarchy changes. Preserve DOM reading order, labels, focus handling and messages. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

Summary links move to matching controls; errors include corrective wording. A successful preview says explicitly that data was not sent.

Also verify 320px width, 200% text, long labels, keyboard operation, both modes and the actual platform editor/runtime. This reference does not imply a validated integration.

## Dependencies

- [Field wrapper](../../../components/forms/field/Field%20Wrapper%20-%20Component.md)
- [Button](../../../components/actions/button/Button%20-%20Component.md)
- [Alert](../../../components/feedback/alert/Alert%20-%20Component.md)

Load the dependency closure from [design-system.catalog.json](../../../design-system.catalog.json). Include shared styles once and initialize each interaction once after its markup exists.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-2668)
