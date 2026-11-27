<!-- harness-src platforms=wordpress -->
# Skill — composing a client

1. Start from `config/clients/example-marketing.json` or `example-store.json`.
2. Rename `name` to the client slug.
3. Select service modules with `include` / `exclude`; never copy unrelated modules.
4. Choose presets for security/CDN/analytics where appropriate.
5. Configure the service settings the selected blocks need. This step composes
   services, not the storefront's look: the default starter composition is a
   failing outcome. Every client gets a signature system in its theme's
   `signature/` layer (`.agents/harness/DESIGN.md`, "Signature system").
6. Run `plan` and read the dependencies and resolved settings with the client.
7. `scaffold` the standalone repository.
8. Run `setup`, then test the selected services end to end.
9. Record why each service module is present in `CLIENT.md` or the project RFC.
