# Workflows — northwind-b1

| File | Scenario | Legal class | Trigger | Emails |
|---|---|---|---|---|
| `wf_order_confirmation.workflow.json` | order_confirmation | transactional | `order.placed` | em_order_confirmation_1 |
| `wf_welcome_series.workflow.json` | welcome_series | commercial | `customer.subscribed` | em_welcome_series_1 → wait 3 days → em_welcome_series_2 → wait 1 day → em_welcome_series_3 |
| `wf_abandoned_checkout.workflow.json` | abandoned_checkout | commercial | `checkout.abandoned` | wait 1 hour → em_abandoned_checkout_1 → wait 1 day → em_abandoned_checkout_2 |

These files are the canonical, platform-agnostic JSON export. Platform-specific output is produced by the handoff stage.
