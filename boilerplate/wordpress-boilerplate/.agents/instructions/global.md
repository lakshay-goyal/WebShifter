# Agent instructions — global

This repository ships WordPress service modules (the `blocks:*` CLI calls them blocks). Read `AGENTS.md` at the root and
`docs/architecture/module-contract.md` before changing code.

- Work in small, verifiable units.
- Prefer the smallest composition that satisfies the client.
- Put durable behaviour in `modules/<id>/`, presentation in the theme.
- Never edit generated files: `wordpress/site/web/app/mu-plugins/agency/` or
  `agency-loader.php`.
- Never commit secrets, `.env`, `vendor/`, `web/wp/` or database dumps.
- Run the composition validator, module linter (`bun run agency lint`) and `php -l` before claiming done.
- Report evidence: commands, output, URLs, screenshots.
- If a task needs a shared file, say so rather than racing another workstream.
