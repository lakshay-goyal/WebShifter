# Time handling

Read when writing durations, business-day delays, send windows or date-based triggers
(procedure steps 4, 6 and 8). Source: PRD §18.4 and §11.3. Evidence tags as in the PRD.

## Formats

| Value | Format | Rule |
|---|---|---|
| Delays | ISO 8601 duration (`PT1H`, `P3D`) | Positive; maximum one year. Platform caps are applied later by adapter validation (for example 90 days on Shopify Flow [V][SH-8], 30 days on Resend scheduled sends [V][DL-3]) — do not write them into the workflow. |
| Business-day delays | `{ "duration": "P2D", "calendar": "business_days" }` | The calendar (working days, time zone) is defined in the profile (`business_calendar`). If the target cannot express it, the adapter converts and warns. |
| Instants (metadata) | RFC 3339 in UTC (`2026-11-11T10:02:00Z`) | Never inside a workflow file: timestamps are kept out of hashed content |
| Time zones | IANA identifier (`America/Toronto`) | Checked in code against the runtime's zone database |
| Send windows | `{ "timezone": "recipient" \| "store", "fallback_timezone": "<IANA>", "allowed": [{ "days": ["mon",…], "from": "08:00", "to": "20:00" }] }` | Never applied to transactional workflows |
| Date-based triggers | `{ "event": "customer.birthday", "offset": "-P0D", "at_local_time": "09:00" }` | `offset` may be negative (before the date) |

The hours and the local time in the last two rows show the format; they are the PRD's
illustrations, not defaults.

## Writing durations

- Hours and smaller: `PT1H`, `PT30M`, `PT16H`. Days and larger: `P1D`, `P3D`, `P2W`, `P1M`. Combined: `P1DT12H`.
- A duration is never zero or negative. For an immediate send, leave the wait step out.
- The toolkit counts a month as 30 days and a year as 365 days when it compares a duration with the one-year limit and with `max_duration`.
- The same format is used by `trigger.derivation.window`, `entry.reentry.min_interval`, `frequency.min_gap_between_marketing_emails`, `max_duration`, `error_handling.send_failure.retry.initial`, `error_handling.late_wake.max_lateness`, and an `event_occurred.since` lookback.

## Where a delay comes from

Every wait step carries `timing_source`. The value comes from the plan's `timings`
entry with the same ID, which the operator saw at Gate 2.

| Library row | Plan basis | `timing_source` on the wait |
|---|---|---|
| A timing with [V] and a source ID (for example abandoned checkout [V][KL-2][BR-6], welcome [V][KL-10], browse abandonment [V][KL-11], post-purchase [V][SH-15]) | `vendor_recommendation` | `{ "kind": "vendor_recommendation", "evidence": "<source ID>" }` |
| A timing marked [A] (payment-failed reminder, review request, cross-sell, sunset, and every B2B timing) | `assumption` | `{ "kind": "assumption", "confirmed": <true only after Gate 2 confirmation> }` |
| A timing that depends on business data (replenishment, win-back intervals, B2B reorder cycle) | `assumption` until the operator supplies it, then `operator` | As the plan records it |
| The operator's own value | `operator` | `{ "kind": "operator" }` |

No vendor in scope publishes B2B timings [U]; every B2B delay is an assumption until
the operator confirms it. An unconfirmed assumption produces warning WF-14. Never set
`confirmed: true` yourself, and never relabel an assumption as a vendor recommendation.

## Business days

Use `calendar: "business_days"` with whole days (`P2D`, `P5D`) when the plan timing says
so — typically B2B follow-ups and payment reminders. Leave `calendar` out for elapsed
time. Business days are counted on the calendar in the profile; if the profile has no
`business_calendar`, keep the wait, report it, and let `business-discovery` record
working days and time zone.

## Send windows and frequency

Only commercial workflows may carry `send_window` or `frequency` (rule WF-12).
Transactional and security email is sent at once.

- Add `send_window` only with hours the operator gave or confirmed. If they have none, propose a window, list it under open points in `workflows/README.md` as an assumption to confirm, and leave it out until confirmed.
- `timezone` is `recipient` or `store`; `fallback_timezone` is required and is an IANA identifier — use the time zone of the profile's `business_calendar` when it exists.
- `frequency.respect_global_cap: true` says that the platform's cross-workflow limit applies. Add `min_gap_between_marketing_emails` only with a value the operator gave or confirmed. The PRD mentions "one marketing email per 16 hours" as an example of a platform's cap (§11.1), not as a default.

## Date-based triggers and offsets

- `customer.birthday`: `offset: "-P0D"` sends on the date. Add `at_local_time` only with a time the operator gave.
- `invoice.due_soon` and `invoice.overdue`: the library's −3 days and +7 days are offsets from the due date [A]. The skeletons put them in `trigger.offset` (`-P3D`, `P7D`) and the plan lists them as timings with the ID `trigger_offset`; they need the same confirmation as any assumption.

## Derived triggers

For an event with availability `derivable` (abandoned, inactive, unengaged), the
`derivation` block says how it is computed: `from` (the starting event), `absent` (the
event whose absence defines it), optional `window` (how long to wait before concluding),
optional `description`. Set `window` only with a confirmed value; platforms differ in
their own definition (for example, one counts a checkout as abandoned after ten minutes
[V][SH-3][SH-5][SH-8]), and the handoff states the platform's own rule.

## What changes when a delay changes

Only that workflow file: increment `revision` and re-run `workflow summarize` and
`validate workflows`. `sequence_summary` excludes durations, so content and templates
stay current — unless a content file declares `timing_sensitive: true`, in which case
the toolkit marks it for rewriting.
