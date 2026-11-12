Read this with `custom-storefront.md` when writing the runtime recommendation for a custom or headless storefront.

# Runtime options for custom storefronts

Verified on 2026-11-11 — warn the operator if this is more than 90 days old.

Reproduced from PRD §21.3 cell by cell, with its evidence tags. [V] verified against a cited
source; [U] unverified. Do not add options, limits or prices that are not in this table.

| Runtime option | Delay primitive | Early exit | Limits relevant here | Free tier (as published) |
|---|---|---|---|---|
| Inngest | `step.sleep`, `step.waitForEvent` | `cancelOn` (between steps) | 30-day maximum run on free plan | 50,000 executions/month [V][RT-1] |
| Trigger.dev | `wait.for`, `wait.until` | `runs.cancel` | — | $5 credit/month [V][RT-2] |
| Upstash Workflow / QStash | `context.sleep`; QStash delay | `client.cancel`; cancel message | QStash free: 7-day maximum delay | 1,000 messages/day [V][RT-3] |
| Vercel Workflows | `sleep()` | Hooks | Hook tokens do not authenticate the sender | 50,000 events/month on Hobby [V][RT-4] |
| Cloudflare Workflows | `step.sleep` (up to 365 days) | Not checked | 1,024 steps | [V][RT-5] |
| Resend Automations | Time delay, wait-for-event | Timeout branch | 30-day limits [U] | 10,000 runs/month [V][DL-1] |
| Database job queue (pg-boss) | Deferred jobs | Delete job / guard at send | Needs a worker process | Self-hosted [V][RT-6] |

Long win-back or replenishment delays exceed some free-tier limits; the adapter check reports
this (PRD §21.3).

## How to choose

The PRD says the recommendation is chosen by the delays involved and the hosting already in
use (§21.3). The build guide's adapter notes list, per workflow, the options whose recorded
limits the waits exceed. Then:

1. Ask the operator which hosting the storefront already uses, if it is not in the conversation.
2. Drop options whose recorded limit the longest wait (or the workflow's maximum duration) exceeds.
3. Prefer an option that matches the hosting in use; state the reason in one sentence.
4. Carry the row's tags into the guide. A limit marked [U] is stated as unverified.

Pricing beyond the "Free tier" column, paid-plan limits and anything not in the table: not
recorded — integrator to confirm.
