# Content, AI, and external campaign delivery

These services add managed newsletters and behavior-driven marketing emails to the
existing static automation. The existing transactional runtime stays responsible
for OTPs, receipts and operational notifications. This repository does not install
or modify a Shopify/WordPress plugin.

## Class responsibilities

| Class | Responsibility |
|---|---|
| `OpenAIReasoner` | Interpret aggregate analytics with structured hypotheses and evidence paths |
| `OpenAIContentComposer` | Draft plain-text subject/body blocks from an approved brief and catalog |
| `CampaignContentValidator` | Reject unknown products/facts, unavailable inventory, raw HTML and unsupported numeric/offering claims |
| `OfflineReasoner` | Explicitly labelled deterministic demo reporting without an OpenAI call |
| `OfflineContentComposer` | Conservative generic copy for local demos |
| `RecipientLinkBuilder` | Sign tenant-scoped recipient preference tokens without putting contact addresses in links |
| `BrandedEmailRenderer` | Escape content into responsive HTML and text, verified product cards and required footer |
| `DryRunDeliveryProvider` | Write local previews and return `dry-run:` receipts without network access |
| `ResendDeliveryProvider` | Submit one already-authorized envelope with a stable idempotency key |

Composition uses `langchain_openai.ChatOpenAI.with_structured_output` with Pydantic
schemas. OpenAI credentials come from the environment variable named by
`openai_key_env`; no secret belongs in tenant JSON. Model name is configurable.
Calls have a 45-second timeout, at most two model retries and 3,500 output tokens.
Oversized input is rejected rather than silently truncating evidence.

The reasoning prompt contains numeric aggregate metrics, anonymized campaign labels,
known segment names/counts, explicit source coverage, and aggregate operational
finding counts. It excludes recipient addresses, customer IDs, order histories,
raw dashboard content, event properties and customer traits. Composition receives
only the brief objective/tone, selected catalog facts and explicitly approved facts.
External data is marked as untrusted data in the system prompt. Neither model has
tools for sending, approval, executing code or changing applications.

Hypotheses must cite existing non-null numeric/boolean aggregate paths, distinguish hypotheses from causes,
and define an outcome metric and success criterion. These checks do not prove that
all generated prose is accurate. An operator must review content and approve the
exact draft plus audience before it enters the outbox. An approved fact ID is a
traceability aid, not proof of semantic faithfulness.

The prompt carries the analytics measurement contract: cohort boundaries,
denominators, historical limitations, snapshot-state workflow counters, unknown
sender authentication and observational attribution. Source gaps take precedence
over growth suggestions. Segment counts do not establish segment performance.

## Verified campaign input

`CampaignBrief.verified_facts` must be an exact subset of tenant `approved_facts`.
Do not put arbitrary product benefits, discounts, free-shipping policies or urgency
claims in the objective. The model may use approved facts verbatim; a discount is
never created by the agent. Products require a real absolute HTTPS URL, matching
currency, positive known inventory and `available=true`. Unknown stock is not
treated as in stock. Product details render from the latest verified snapshot,
not an invented model-written card.

The renderer HTML-escapes the tenant name/address, paragraphs, product names and
all labels. The model never supplies raw HTML, executable template expressions or
destination URLs. All links must use absolute credential-free HTTPS URLs.

## Preference links and live sending

Configure a verified sender, postal address and HTTPS storefront URL. Both
`unsubscribe_url` and `preferences_url` must contain exactly one `{token}`
placeholder pointing at working endpoints on this service or an authorized client
application. `RecipientLinkBuilder` needs a durable secret of at least 32 bytes.
The signed token includes a tenant ID and a keyed recipient digest, never a raw or
encoded recipient address. Its `verify()` method returns those values; the API
resolves the digest against tenant contacts. Tokens do not expire, so old campaign
emails retain a usable opt-out. Plan a key migration before rotating this secret.

The renderer includes `List-Unsubscribe` and `List-Unsubscribe-Post` headers. The
destination must implement the one-click POST, while GET should display a choice
without changing consent. A preferences page may never silently resubscribe someone.
The application worker must recheck consent, suppression, snapshot freshness,
inventory, frequency caps, send window, campaign approval and expiry before each
provider submission. Those policy checks are outside the provider transport class.

Resend receives one request to its documented `POST /emails` API with an
`Idempotency-Key` header. A successful response records provider acceptance only.
Delivery, clicks, bounce/complaint and unsubscribe states require authenticated
feedback. Opens are observed pixel events and cannot establish human reading or
continuous reading duration.

`DeliveryRejected` means an explicit rejection (429 is marked retryable).
`DeliveryUncertain` means a timeout after submission, 5xx/redirect response, or a
success without a usable provider receipt. Such a message must be held for review;
there is no automatic transport retry. Resend's idempotency retention is 24 hours,
so it is not a replacement for the durable local outbox/deduplication ledger.

Dry-run defaults must remain enabled until client credentials, verified sending
domain, working preference URLs and live tenant policy are configured. Previews
contain private recipient details and belong only in the ignored local `var/`
directory. No actual external email was sent during implementation.

## Provider references

- [LangChain ChatOpenAI integration](https://docs.langchain.com/oss/python/integrations/chat/openai)
- [Resend send-email API](https://resend.com/docs/api-reference/emails/send-email)
- [Resend idempotency contract](https://resend.com/docs/dashboard/emails/idempotency-keys)
