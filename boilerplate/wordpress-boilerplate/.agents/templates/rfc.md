# RFC template

## Problem

What business or user problem is being solved?

## Scope

In scope:

- …

Out of scope:

- …

## Service modules affected

Which existing service modules change? Which new module is required? Why does the
behaviour belong there rather than in the theme?

## Settings

List new or changed settings, defaults, ranges and whether any are sensitive.

## Data and integrations

Post types, options, metadata, REST routes, webhooks, external services and
ownership of each.

## Security

Capabilities, nonces, validation, escaping, secrets, rate limits, audit.

## Failure modes

What happens when an optional plugin is absent, the remote service is down, or
the request is slow? What is retried and what is idempotent?

## Acceptance criteria

Observable, testable statements. Include negative permission tests.

## Rollout and rollback

Migration steps, feature gating, deploy order, rollback plan.
