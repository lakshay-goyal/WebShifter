# Intelligence capabilities and extension guide

The intelligence package calculates observations, proposes campaigns and answers
bounded commerce questions. It receives canonical `CollectedClientData` records through
constructor-injected interfaces. It has no database connection, provider access
token, send method, approval method or plugin mutation method.

## Reports and metric definitions

`WhatsAppPerformanceMetricsCalculator.calculate_performance_metrics(snapshot, window)` returns an `PerformanceAnalysis`. The report
window is `[start, end)` in aware UTC instants. Adapters must supply the intended
history coverage; the analytics service cannot reconstruct data that a plugin
never recorded.

| Measure | Definition / limitation |
|---|---|
| Attempted | Unique outbound message IDs created in the window whose state is submitted/sent/delivered/read/failed/rejected/uncertain. Queued/dry-run/cancelled records are excluded. |
| Delivery | Observed delivered/read records divided by attempted. A late `sent` duplicate cannot downgrade `read`. |
| Read/reply/click | Unique cohort messages with those observed outcomes, divided by delivered cohort messages. No read-time or human-attention estimate is produced. |
| Opt-out | Unique delivered cohort contacts with an observed opt-out event in the window, divided by unique delivered contacts. This is explicitly a contact denominator. |
| Cost | Supplied message costs summed separately by currency, with a cost-coverage fraction. Partial observed costs are never represented as the full bill. |
| Revenue | Net non-cancelled paid orders, clamped at zero after supplied refunds, summed separately by currency. OutboundMarketingCampaign tags are source-owned observational attribution. |
| Revenue per delivered message | Source-attributed net revenue in each currency divided by delivered cohort message IDs from the corresponding campaigns. Unrelated campaigns and message-cost currencies do not enter the denominator. Null for missing corresponding deliveries; not profit per message. |
| Conversion | Verified customer/contact links matching campaign-tagged orders divided by explicit `campaign.recipient_eligible` event contacts. Null if the eligibility denominator is absent. |
| Incremental revenue/profit/ROI | Null in routine reports. A campaign tag or temporal coincidence is insufficient evidence of causal revenue or known profit. |
| Paths | Accepted authoritative `from_node -> to_node` interactions, with an additional workflow-version breakdown. Rejected choices are counted separately. |
| Handoffs | Distinct contact requests and observed acceptances. An acceptance only counts toward success if that contact requested a handoff. |
| AI resolution | Independently evaluated `ai.case_evaluated` events with explicit boolean `correct`. An AI declaring itself resolved is insufficient. |
| CSAT/NPS | Supplied `survey.csat` scores 1–5 and `survey.nps` scores 0–10; absent samples remain null. |
| Retention | Repeat purchasing in supplied historical orders. It is not lifetime retention, predictive churn or a modeled lifetime value. |
| Fatigue | Contacts with more than two observed campaign messages over seven days. Sending uses the independently configured policy limits. |
| Drop-off | Null until the source supplies complete, versioned start/exit/observation-window evidence. Missing next choices alone are not abandoned conversations. |

Capability keys `delivery`, `read`, `reply`, `click`, `opt_out`, and `orders`
describe source coverage. Explicit `false` suppresses an unsupported rate. An
actual positive observation can still establish an observed numerator when
coverage is undeclared, accompanied by a coverage caveat. Empty arrays without
coverage do not prove zero engagement or zero revenue.

RFM-style segments use verified customer associations: prospect, first-time,
returning, loyal (at least three purchases), recent (within 30 days), at-risk
(90 days without an observed purchase), and top-quartile observed spend **within
each currency**. These simple thresholds are configurable by replacing the
analyzer. Unverified contacts remain unlinked. The labels are descriptive.

## PerformanceReview agents

`OfflinePerformanceReviewGenerator.generate_performance_review(analysis, cadence)` produces a useful deterministic daily
summary. `OpenAIPerformanceReviewGenerator(model, api_key, client=None)` uses LangChain
`ChatOpenAI.with_structured_output` for weekly/monthly proposals. Its payload
allows only known numeric aggregate metrics, currency totals and segment counts.
It excludes contact IDs, phone numbers, transcripts, paths, arbitrary alerts and
source metadata. The model selects evidence keys; the adapter constructs the
actual evidence values from the payload, rejects unknown metric references and
forces `requires_approval=True`.

Model failures propagate to the application boundary. They do not create a
successful report or silently claim that a review occurred. Output is bounded,
model storage is disabled, no action tools are installed and calls time out.
The application enforces the per-tenant AI allowance before calling these ports.

## Shopping, lead qualification and support

- `VerifiedCatalogShoppingAssistant.recommend_catalog_products(snapshot, query, max_price=None, currency=None)` is a
  deterministic catalog matcher. `compare(snapshot, product_ids)` returns only
  current available product facts.
- `OpenAIProductRecommendationService(model, api_key, client=None)` has the same answer
  signature. It supplies at most 100 available catalog candidates and a bounded
  sanitized query. The model can return up to five product IDs and a handoff
  decision, with **no price or copy field**. Unknown IDs, invented fields and
  missing inventory cause handoff. The deterministic renderer supplies actual
  prices, titles and facts. Explicit budget/currency filters run before the model.
  Search is bounded; it does not imply that every catalog item was considered.
- `SalesLeadQualificationService.qualify_sales_lead(fields)` scores the completeness of supplied
  product, budget, timing and quantity details. It is an explainable sales-review
  heuristic, not a trained likelihood score or demographic inference.
- `OpenAISalesLeadQualificationService(model, api_key, client=None).qualify_sales_lead(query)` extracts those
  four fields. Text fields must be exact query excerpts and numbers must occur in
  the input. Invented details cause handoff. Marketing consent always remains
  `unknown`; a conversational request is never converted into an opt-in record.
- `CustomerSupportTriageService.triage_customer_support_request(snapshot, query, contact, order_id=None)` only reads
  an order when the canonical contact in **this snapshot** has a verified matching
  customer association. Refund/cancel/payment/account issues and human-active
  conversations escalate. It never mutates an order, promises a delivery time or
  marks a support case resolved.
- `MarketingChannelRecommendationService.recommend_marketing_channel(...)` recommends an independently permitted
  channel and suppresses a supplied recent duplicate offer. It does not send an
  email or change another channel's preferences.

Obvious contact details and credential-shaped tokens are removed from model
queries, but free text is not guaranteed anonymous. Callers must send only the
authorized product/buying question, never private order details or full transcripts.

## Lifecycle planning

`CustomerJourneyCampaignPlanner(strategies=None).propose_customer_journey_campaigns(snapshot, now)` returns reviewable briefs,
not executable campaigns. Contacts need explicit granted WhatsApp consent with
evidence, a timestamp and no active human takeover. CustomerActivityEvent strategies support
confirmed checkout/cart/browse abandonment, post-purchase, supplied replenishment
due dates, requested back-in-stock/price-drop alerts, supplied birthday,
anniversary, loyalty/VIP, survey/review/education, B2B quote/reorder, referral,
waitlist, subscription reminders and approved calendar events.

Checkout creation does not establish abandonment. Recovery requires a confirmed
abandoned token at least one hour old; observed purchase/completion cancels it.
Unavailable referenced products block a brief. Price-drop alerts require a
supplied higher previous price. Events over seven days old or in the future are
ignored. `InactiveCustomerWinBackStrategy` uses verified purchasing recency. Brief IDs are stable
by tenant, evidence and audience, allowing the application to deduplicate drafts.
All sending requires a separate current template, immutable approval and send-time
policy. Real discounts, replenishment cadence and program terms must be supplied;
the planner invents none of them.

Add another journey by implementing `CustomerJourneyProposalStrategy.propose_customer_journey_campaigns(...)` and injecting
the class into `CustomerJourneyCampaignPlanner`; core send orchestration remains unchanged.

## Experiments and improvement

`ExperimentAssignmentAndStatisticsService.create_plan(...)` creates stable tenant/experiment/contact
assignments with 45% control, 45% variant and 10% no-message holdout. Persist the
plan, approved variant content, evaluation window, metric and minimum sample
before scheduling. Both active arms need independent approvals; holdout receives
no experiment message. Do not change IDs or audience after enrollment.

`evaluate(outcomes, min_sample=100, window_closed=False,
randomization_verified=False)` uses assigned recipients as the intention-to-treat
denominator. It checks bounded conversion counts, all three groups, minimum
sample, a closed fixed window, verified randomization and non-sparse outcomes
before proposing a candidate. A descriptive normal-approximation interval is
shown; sequential monitoring, multiple testing and sparse outcomes need a more
suitable statistical strategy. No winner is automatically promoted and no
profit claim is made. The application owns immutable persistence and approved
campaign execution; this class only assigns and evaluates.

## Verification

Run `.venv/bin/python -m pytest tests/customer_assistance tests/reporting tests/campaigns -q` and
`.venv/bin/python evals/run_offline_agent_evaluations.py`. The recorded preimplementation import failures
and synthetic acceptance results are under `evals/reports/`. Model clients are
injected fakes in tests, including invented catalog IDs/prices and hostile query
instructions. Passing these tests does not establish live-model factual quality,
provider approval, client consent or actual delivery.

Official contracts consulted on 22 November 2026:
[ChatOpenAI integration](https://docs.langchain.com/oss/python/integrations/chat/openai),
[structured output reference](https://reference.langchain.com/python/langchain-openai/chat_models/base/BaseChatOpenAI/with_structured_output).
