# Shared reference and adoption requirements

Read once when planning or implementing selected contracts. Component-specific anatomy, states, accessibility and exceptions stay in each contract.

- Reference HTML defines canonical anatomy. Preserve meaningful elements and label/control relationships. Replace sample copy, IDs and destinations for the project.
- Use theme tokens or documented component variables. Preserve focus, contrast, target sizes and state labels. Verify long copy, 320px, keyboard and both color modes.
- Resolve and export dependencies once. Implement interactions once in the project runtime; avoid duplicate initialization.
- Reference content and values are illustrative. Platform adapters own real URLs, data binding, persistence, authorization and server responses. Reuse the component state contracts.
- Project acceptance and assistive-technology checks remain required. A working static reference does not certify a live platform integration.

[Verification](Component%20and%20Platform%20Verification%20-%20Guide.md) · [Platform boundaries](Platform%20and%20Design%20Vaults%20-%20Agent%20Workflow.md)
