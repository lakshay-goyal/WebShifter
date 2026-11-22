# Operational report email

`ReportEmailService(config, repository, provider, renderer=None)` emails an existing
tenant-scoped daily, weekly or monthly report. `send(report_id, now)` accepts no
recipient argument. Recipients come exclusively from the tenant's configured
`report_recipients` list, which is validated and deduplicated by mailbox (maximum
20). Live transport requires `live_sending=true`; dry-run is explicit and writes
previews through the configured provider.

The operational service report is separate from marketing campaigns. It does not
enroll customers, consume marketing consent as authorization, or append marketing
unsubscribe headers. Configure report recipients as authorized client/agency
service contacts. The subject and escaped HTML/text contain aggregate metrics,
campaign labels, segment counts and advisory analysis. The email projection omits
customer IDs, contact lists, product recommendations by recipient, file paths and
raw source warnings; known customer identifiers and addresses are redacted from
model prose. Offline reports explicitly state that OpenAI interpretation was not
run. Unknown metrics remain labelled unknown.

Each tenant/report/recipient has an atomic job claim and a durable `report_receipt`
record. Before calling the provider the receipt becomes `submitting`. Concurrent
invocations respect the claim lease. If a process dies during submission, a later
call marks the receipt uncertain after acquiring the expired lease and does not
replay it. Provider rejection, acceptance, dry-run and uncertainty remain durable
terminal states. Automatic retry is intentionally absent for report email; operator
reconciliation is required to resolve a failed or uncertain report. A new reviewed
report can use a new report ID. Provider idempotency keys are stable and supplement
the durable receipt; they do not replace it.

Returned status/count maps use recipient digests rather than contact addresses.
`accepted` means provider acceptance, not delivery or reading. `dry_run` means no
external email was sent. Never remove a `submitting` or `uncertain` receipt merely
to force a retry before checking the provider's actual submission history.
