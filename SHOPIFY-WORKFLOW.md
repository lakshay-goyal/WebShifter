# Shopify client workflow

Read the guide for the package you sold. Each one lists every step in order, with what Claude does in it, what you open
to check it, and what to do when something is wrong:

- **One-time plugins:** [`shopify-one-time.html`](shopify-one-time.html) (40 steps)
- **Premium plugins:** [`shopify-premium.html`](shopify-premium.html) (34 steps: no offline marketing phase)

Open the file in a browser and fill in the client's details once. Every command on the page fills itself in, and a
**Done** box on each step tracks your progress for that client.

## How the build runs

Every Claude Code session does **one** task: `./agency step <slug> <task> ["notes"]`. It writes
`context/runbook/<task>.md` with what it did, every source, the files changed, the checks run and the open questions,
then stops. It never tells you the next step: the guide does. When the session ends, the CLI commits.
`./agency step <slug> fix "what to change"` corrects the latest stage, and `./agency status <slug>` shows where you are.

Build tasks, in order: `explore intake research catalog scope marketplace scaffold concept pick design assets
admin-model plan slice review visual-qa verify`. Between them come your checks, approvals (`./agency approve`) and the
preview (`./agency preview <slug>`). `slice` and `review` repeat once per slice, and `assets` once per image job.

SEO is `./agency seo <slug> audit`, then `fix`, then `keep` (or `discard`), with your review between each.
One-time marketing is `./agency marketing <slug> email-setup`, then the `email-profile`, `email-plan` and
`email-build` sessions, each followed by `email-approve <gate>`, then `email-export`. WhatsApp follows the same
pattern: `whatsapp-setup`, `whatsapp-plan`, `whatsapp-build`, `whatsapp-approve` and `whatsapp-export`.

## Where a client's env lives

Only in the client's folder, `clients/<name>-shopify/`:

| File | What |
|---|---|
| `.env.client` | Your values from the guide's form. `./agency new <file>` moves the downloaded file here. |
| `.env.client.generated` | Secrets the CLI generated once (settings key, scheduler, bridge and session secrets, agent tokens). |
| `.env.deploy/` | The VPS bundle written by `./agency server`. |

The client repo ignores `**/.env.*`, the VPS rsync skips `.env*`, and the agency repo ignores `/clients`, `*.env` and
`.env.*`. Configs from before 2026-12-02 (`clients/<slug>.env`) are moved in automatically the first time a command
loads them.

## Editing the guides

Both pages are generated from `scripts/agency/guide.template.html`. Edit the template, then run
`python3 scripts/agency/guide.py`. One-time-only content sits between `<!--onet-->` and `<!--/onet-->`, and
premium-only content between `<!--prem-->` and `<!--/prem-->`. Keep the form keys in step with
`scripts/agency/client.example.env` and `gen.py`.

## Tests

```bash
python3 -m unittest discover -s scripts/agency        # CLI, generators, guides (fails if a guide is stale)
cd boilerplate && python3 -m unittest discover -s tests   # create-client + boilerplate
```

## Older clients

Clients from before 2026-11-29 also need the Prisma migrations, `contracts/` and `bunfig.toml` copied from the
template. See the git history of `GO-LIVE-CLI.md`, commit 9821335, Appendix B.
