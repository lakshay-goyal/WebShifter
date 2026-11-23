# Deterministic intelligence and extension contracts

`PremiumAnalysisService(config).analyze(snapshot, period)` is the implementation of
the shared `AnalysisService` port. All services are classes, receive dependencies
in their constructors and have no network or database dependencies. Pass custom
metrics, segmentation, recommendation or anomaly components to replace a single
behavior without changing orchestration.

## Definitions and data quality

- Periods are `[start, end)`; comparisons use the preceding interval of identical
  duration. IDs are deduplicated. Platform adapters must use stable tenant-local IDs.
- Sending/engagement is a marketing-send cohort: messages sent in the period, and
  matching events between each send and period end. Recent cohorts have shorter
  observation time; compare matured cohorts for experiments.
- Unique clicks/observed opens count messages with at least one qualifying event.
  Unique clickers count distinct customer IDs. Known automation and privacy
  prefetches are excluded. Remaining activity is observed, not verified attention.
- Click/open rates divide qualifying **delivered messages** by delivered messages.
  Bounce/complaint rates divide affected messages by sent messages. Empty or
  untracked denominators produce `null`, never a misleading zero. Tracking
  coverage keys (`clicked`, `opened`, `delivered`, etc.) override `events` coverage.
- Attribution selects one last non-automated click before each paid order in the
  configured window, with verified message/customer/campaign correlation. One order
  is attributed once across campaigns. The report period is the **order period**;
  the matching message may predate it. Thus attributed orders / sends is explicitly
  a period activity ratio, not a send-cohort conversion rate. There is no automatic
  causal or incremental-revenue claim.
- Money uses Decimal and is serialized as decimal strings. Only the configured
  currency is summed; foreign currencies are excluded and disclosed, without FX
  guessing. Order total is assumed already discounted. Recorded refunds reduce
  that order's net amount; this is not cash-basis refund-date accounting. Fully
  refunded/cancelled/pending orders do not contribute attributed revenue.
- Sending costs require supplied message costs or a configured per-message cost.
  Management cost is a supplied weekly cost allocated by interval duration. Net
  contribution stays unknown without complete supplied contribution/cost evidence.
  Refunded contribution stays unknown. Discounts are disclosed separately and are
  not subtracted a second time.
- Workflow totals describe the source's current snapshot state, not report-period
  changes. Authentication/reputation, universal reading time, predicted lifetime
  value, and incremental revenue remain unknown without separate evidence.

## Customer intelligence

`RfmSegmentationService` uses supplied purchase history: prospects, one recent
purchase, returning (2+ orders), loyal (3+), high observed spend (default 500 in the
configured currency), inactive (60+ days), and repeated discount usage. Thresholds
are constructor arguments, not claimed industry standards. Segments are withheld
when order/customer coverage is unavailable. These are observed-history rules,
not trained churn or lifetime-value predictions.

`ProductRecommendationService` ranks verified, available, known-positive-stock
HTTPS catalog products by category affinity and observed popularity, excluding
already-purchased items. It never invents a product, price, stock level or margin.

## Adaptive journeys and campaign calendar

`JourneyPlanner(config).plan(snapshot, analysis, now)` yields `JourneyProposal`
objects containing a `CampaignBrief`, explicit customer IDs and source evidence.
Proposals require current subscribed, unsuppressed customers and never enroll,
approve or send. The main application can save them as drafts for review.

`JourneyCatalog` declares browse/cart/checkout recovery, cross-sell, upsell,
win-back, replenishment, VIP, birthday, anniversary, rewards, referrals,
price drops, back-in-stock, B2B quote/reorder/nurture, newsletters, launches and
seasonal campaigns. Event-based journeys need a supplied verified event; catalog
and B2B facts remain required where applicable. Recovery is cancelled by an observed
subsequent purchase/recovered checkout. Replenishment needs an explicit interval
and is cancelled by a newer purchase of that item. Price/stock messages additionally
need explicit notification interest. Loyalty messages never invent benefits.

`CampaignCalendarService` accepts approved fact keys `<kind>.date` (timezone-aware
ISO timestamp), `<kind>.objective`, and optionally `<kind>.product_id`, for
`newsletter`, `new_launch`, `seasonal_campaign`. Launches require an available
product. Dates and offers are never guessed. Entries remain proposals; the
application must preserve scheduled dates when turning them into drafts.

Welcome journeys require a recent verified `subscribed` event and current consent;
they may use approved `welcome.*` facts. `PostPurchaseJourneyService` creates
personalized thank-you proposals from a paid order observed within seven days,
explicitly separate from client-owned confirmations, receipts and shipping notices.
Product care additionally requires a purchased current catalog product and approved
`product_care.<product_id>.instructions` (or generally applicable
`product_care.instructions`). Review requests require approved
`review_request.instructions`; they do not infer delivery or invent incentives.

`RecoveryStrategyService` chooses a trust-focused objective for customers without
verified repeat history, a relationship-focused reminder for returning/loyal
customers, and a concierge-style invitation for high-value customers. These are
copy objectives, not promises of discounts or dedicated services. Approved
`brand.*`, `support.*`, `returns.*` and `shipping.*` facts may inform the draft.

## Experiments

`ExperimentService.assign(tenant_id, experiment_id, customer_id)` creates stable
holdout/control/variant assignments (default 10/45/45%). Keep experiment IDs and
allocation fixed through the experiment. The assignment result is not a send.

`evaluate(list[ExperimentObservation], window_closed=True)` deduplicates
participants and rejects conflicting assignments. It requires the configured
minimum sample in both active arms and a closed observation window before declaring
a conversion-rate winner, using conservative non-overlapping Wilson 95% intervals.
It never automatically rolls out winners. Revenue/contribution comparisons are
descriptive. A holdout incremental-revenue estimate is shown only with a closed
window and sufficient participants in every arm; randomization, contamination and
stopping rules still need review. Opens are never the primary success metric.

`ExperimentCoordinator(config, repository, campaigns, snapshots, experiments=None)`
connects these statistical utilities to real application drafts. `prepare` records
an immutable specification and deterministic assignments before the window starts;
only control/variant participants become campaign audiences. Repeating preparation
with the same specification reuses drafts. Changing a specification requires a new
experiment ID. `queue` only queues individually approved, unchanged active-arm
drafts, and never queues holdouts. `evaluate` uses all assigned participants
(intention-to-treat) and configured-currency paid orders net of recorded refunds in
the observation window. It counts observed accepted/delivered messages by the
exact draft/customer/message linkage, without treating assignment as proof of send.
Missing order coverage or a snapshot predating the window produces insufficient
data. Monetary primary metrics stay descriptive and never receive an automatic
statistical winner. An ended wall-clock window alone is insufficient if the source
snapshot has not yet covered its end.
