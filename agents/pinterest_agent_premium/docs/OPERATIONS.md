# Running scheduled reviews and approved jobs

Run short-lived CLI commands from an external scheduler; `deploy/cron.example`
contains examples only and is never installed. Source collection, deterministic
metrics and file exports live in a bounded LangGraph invocation. Human approval
and scheduled work persist in SQLite; the process does not wait indefinitely for
an LLM or an operator. A graph checkpoint service is not required for these bounded
review runs; repeat a failed read-only review. Queue claims and outcomes survive
process restarts independently of the review graph.

Use one deployment with a persistent local disk. SQLite `BEGIN IMMEDIATE` claims
one due tenant job atomically across local workers sharing that database. Job
leases last five minutes; a lease that expires while `running` transitions to
`uncertain`, never back to `queued`. Use a distributed repository/queue before
scaling across machines, ephemeral disks or network filesystems.

States:

| State | Meaning and next action |
|---|---|
| `queued` | Individually selected approval waits until its frozen due time |
| `running` | Claimed by one worker; revalidating current product/evidence or submitting |
| `dry_run` | Terminal local preview; no real publication receipt |
| `published` | Pinterest accepted and returned a Pin ID; delivery/reach not inferred |
| `blocked` | Failed before possible external acceptance; repair evidence, create a new draft/version and select/approve it again |
| `rate_limited` | Explicit Pinterest 429, no acceptance; retry deliberately through a new draft/version and new selection after the limit clears |
| `uncertain` | Timeout/ambiguous response/crashed worker may have published; inspect the merchant account and reconcile, do not resend blindly |

`reconcile-accepted JOB_ID --pin-id PINTEREST_ID --actor REVIEWER` records an operator
confirmation that the exact uncertain content was accepted. It creates an audit
record and cannot affect another tenant's job. The operator must verify the Pin
and account outside this tool. No automated 'not found therefore resend' operation
exists: eventual consistency can hide an accepted Pin. No exactly-once external
API guarantee is claimed.

Content duplicate identity is tenant + mode + merchant photograph URL + product
destination with tracking removed. Cosmetic title/board/tracking changes cannot
bypass it. Active, published, dry-run and uncertain jobs hold that identity.
Definitively blocked/rate-limited jobs release it, but their original draft remains
immutable and cannot receive another job. A new version and new per-Pin approval
are required. Dry-run and live identities are separate, allowing a new live version
to be explicitly selected after a dry run. Distinct reviewed media URLs are needed
for future fresh creative publication.

Workers refresh the source for every submission. Stale/future catalog collection,
stock/rights/dimension/page-evidence problems, changed product facts, changed
configuration/account/mode, expired approvals, tampered content, changed photo or
changed destination stop the job. A merchant page verification timestamp is
supplied evidence, not a live HTTP check inside the publisher. Keep that evidence
fresh with a registered source or merchant export process.

Back up the SQLite file with SQLite's backup API or while workers are stopped.
Protect database/report/config files through OS permissions. CLI access is trusted
operator access; this package does not expose a public API or viewer role. Secrets
are environment references and are not stored in reports or sent to the model.
No deployment, scheduler installation, app permission setup or token refresh
installation is performed by this repository.
