# Messaging responsibility and contracts

`WhatsAppSendPermissionChecker` applies deterministic permission rules. `MetaCloudWhatsAppDeliveryClient` owns
HTTP communication; it has no LLM and never retries a POST. The runtime supplies
both through dependency injection and persists an outbox reservation before
submission. This keeps consent visible in the business workflow and separates
verification from provider transport.

## Marketing workflow

1. Prepare a `OutboundMarketingCampaign` with exact audience, current provider template locale,
   bounded per-contact body parameters, schedule, expiry, products and unit cost.
2. An operator reviews and approves that immutable campaign.
3. Before dispatch, refresh the source and Meta template status. Verify the token
   can access the configured phone through `verify_connection()` and complete the
   separate account-ownership/provider-conflict onboarding checks.
4. Evaluate policy with current contact consent, suppression, takeover, source age,
   countries, template status/category/account/locale/parameter count, stock,
   checkout cancellation, quiet hours, usage and approved cost ceiling.
5. Atomically reserve frequency and budget in the durable repository, then submit
   once. A successful response means **submitted**, never delivered/read.
6. Verify and persist signed callbacks, deduplicate them and derive delivery status
   monotonically. A timeout, 5xx or malformed accepted response is **uncertain** and
   must not be automatically resubmitted.

`evaluate(tenant, campaign, contact, template, snapshot, now, recent_count=0,
daily_count=0, spent=Decimal("0"), suppressed=False) -> MessageSendPermission` returns
all blocking reason codes. Supplied counts/spend must include pending reservations.
The repository repeats the capacity checks atomically to prevent concurrent jobs
overspending. `live_sending=False` selects a dry-run provider in the composition
root; it does not loosen consent, template or budget policy.

Consent requires an explicit WhatsApp marketing grant, timestamp and evidence;
an email/SMS grant, customer link or conversation window never substitutes.
Missing country eligibility blocks marketing. The default conservative US rule
also blocks the entire +1 numbering plan so a false declared country cannot
bypass it. India phone/country consistency is checked. Other destination formats
require an authorized source country and a configured allowlist; add a verified
numbering-plan validator before supporting more complex country rules.

WhatsAppMessageTemplate body text and static footers are supported. Media/header/button
components and named placeholders fail explicitly until a dedicated payload
adapter and reviewed rendering contract are added. `VerifiedProductTemplateDraftService` creates
only `DRAFT` records from supplied verified facts and never submits them to Meta.
`OfflineWhatsAppDeliveryClient` exposes a synthetic `premium_update/en_US` template with one body
parameter. Its approval is test data and never evidence of Meta approval.

## Requested service responses

`evaluate_service_reply(tenant, contact, snapshot, now, suppressed=False)` requires
an observed customer inbound time strictly less than 24 hours old. Future times,
stale snapshots, suppression, takeover and pause block it. Sending a business
template or receiving delivery receipts does not open that window. The service
reply endpoint must provide a prompt human escalation path; a window alone does
not authorize unrelated promotional freeform content.

## Incoming events

`WebhookSignatureVerifier.verify_meta(raw_body, signature, secret)` and
`verify_shopify(raw_body, signature, secret)` verify the exact raw bytes using
constant-time comparisons. Parse only after verification. The GET subscription
challenge uses `verify_challenge(mode, token, challenge, expected_token)`.

`MetaWhatsAppWebhookEventParser.parse(payload, tenant) -> list[CustomerActivityEvent]` checks WABA and phone IDs
against server-selected tenant configuration and normalizes inbound messages,
STOP/UNSUBSCRIBE/CANCEL/END/QUIT/STOPALL, delivery states, template status/quality
and click-to-WhatsApp referral IDs. CustomerActivityEvent IDs are deterministic tenant-scoped
hashes; deduplication remains a repository uniqueness operation. It preserves
option IDs/labels, does not infer workflow transitions, does not download media
and never infers store-customer identity from a phone number. The application
must resolve the provider phone to a known tenant contact before applying the
durable suppression. Unknown senders still need phone-based suppression so a
later import cannot reactivate them accidentally.

Bodies are bounded and redact common email, numeric, identity-code and token
patterns; this is data minimization, not a guarantee of complete personal-data
removal. Raw conversations are not passed to the model by this module. Retention,
erasure and access controls belong to the repository and API boundaries.

## Failure and extension behavior

Transport outcomes are `submitted`, `rejected`, `uncertain`, or `dry_run`.
`rejected` records an explicit non-success response; no retry is hidden in the
provider. Current acceptance guards also require configured maximum message cost;
Meta's callback pricing category is not an actual numeric price. Rates and legal
eligibility are operator-maintained inputs, with no hardcoded financial forecast.
The adapter sends credentials in Authorization headers and never follows provider
pagination URLs carrying access tokens; it reuses only the opaque after cursor.

To add a provider implement `WhatsAppDeliveryClient`, register its factory, add mock
transport/contract tests and keep all policy rules in the gateway. To add a policy,
prefer a small validator injected into the gateway. Supported runtime/provider
compatibility remains separate from store choice.

## Verification evidence

Tests were written first. The initial run failed during collection because the
messaging package did not exist. Run `.venv/bin/python -m pytest
tests/messaging -q` for mocked HTTP, consent, consent-time, template,
takeover, frequency, budget, quiet-window, checkout cancellation, country bypass,
signature tampering, tenant-account mismatch and ambiguous submission examples.
These tests make no real provider calls and do not establish live account approval.

Official sources checked 22 November 2026:

- [WhatsApp Business Messaging Policy](https://whatsappbusiness.com/policy/)
- [Meta webhook signatures](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/)
- [WABA message templates](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/message_templates/)
- [WhatsApp Business Management guides](https://developers.facebook.com/docs/whatsapp/business-management-api/guides/)

The detailed template-message documentation returned a rate-limit response during
research; acceptance tests cover the documented body-only payload contract and
live provider acceptance remains a deployment check.
