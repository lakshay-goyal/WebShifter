# Workflow — feature

1. Write the requirement and acceptance criteria (`.agents/templates/rfc.md`).
2. Identify the owning service module. Do not put business logic in the theme.
3. Add or change settings; update the README.
4. Implement PHP/JS with guards for optional dependencies.
5. Run lint, validation, PHP syntax and the relevant E2E.
6. Review permissions, secrets and failure modes.
7. Update the client config only if the feature is in scope for that client.
8. Sync the loader; smoke-test the health endpoint and the affected surface.
9. Commit with a message that names the service module and the behaviour change.
