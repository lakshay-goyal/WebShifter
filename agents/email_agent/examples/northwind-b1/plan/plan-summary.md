# Plan summary — northwind-b1

Three workflows and six emails are proposed for Northwind Coffee (B2C, Shopify with Klaviyo, market US, English).

| Scenario | Decision | Reason |
|---|---|---|
| order_confirmation | included | Requested; `order.placed` is native on the platform |
| welcome_series | included | Requested; consent captured; `customer.subscribed` is native |
| abandoned_checkout | included | Requested; email captured at checkout; trigger native |
| browse_abandonment and 19 other B2C scenarios | excluded | Operator exclusion (scope of this first package) |
| 7 B2B scenarios | excluded | Business model is B2C |

| Email | Purpose | Legal class | Tier |
|---|---|---|---|
| em_order_confirmation_1 | Confirm the order and show what was bought | transactional (test 2) | T1 (rule 2) |
| em_welcome_series_1 | Welcome; what the roastery does | commercial (test 4) | T2 (rule 5) |
| em_welcome_series_2 | How ordering, dispatch and delivery work | commercial (test 4) | T2 (rule 5) |
| em_welcome_series_3 | Returns policy and support | commercial (test 4) | T2 (rule 5) |
| em_abandoned_checkout_1 | Reminder with the saved items | commercial (test 4) | T2 (rule 5) |
| em_abandoned_checkout_2 | Shorter reminder; returns reassurance | commercial (test 4) | T2 (rule 5) |

**Assumed timings to confirm:** none. All four delays are vendor recommendations: welcome +3 days and +4 days from sign-up [V][KL-10]; abandoned checkout 1 hour, then 1 day [V][KL-2].

**Needs legal review:** none flagged. US commercial email: opt-out regime, postal address, honest subject [V][LG-1]. This applies recorded rules and is not legal advice.

**Needed from you:** a public HTTPS URL for the logo (templates use a text wordmark until then). No offer is planned: none was supplied.

**Open question:** should a first order end the welcome series early? Planned without that exit.
