---
title: "privacy — official source"
type: "source"
updated: "2026-11-08"
status: "outline-reviewed"
summary: "Provenance, review scope, and compiled uses for privacy."
sources: ["privacy"]
repo_paths: []
tags: ["wordpress", "90-sources"]
api_versions: []
---

# privacy — official source

Canonical requested reference: [privacy](https://developer.wordpress.org/plugins/privacy/).

## Captured evidence

- Requested URL: https://developer.wordpress.org/plugins/privacy/
- Resolved URL: https://developer.wordpress.org/plugins/privacy/
- Retrieved: `2026-11-08T07:52:58.515310+00:00`
- Review depth: **outline-reviewed**
- Review scope: Opening description and topic outline inspected for repository applicability; not a full API/reference audit.
- Extracted main/article words: 1151 (an extraction size, not a review count)
- Upstream response SHA-256: `8f2a8d81cf2096c6a7318d498e9fedf04f518dff98f5f07382d51786ac69bb78`
- [Immutable metadata/excerpt record](<../raw/web/privacy/8f2a8d81cf2096c6a7318d498e9fedf04f518dff98f5f07382d51786ac69bb78.json>)

The record archives provenance and a short excerpt, not a full offline copy. Exact current examples, schemas, limits, and version support require opening the upstream page. The mutable source manifest records review scope separately from immutable evidence.

## Compiled uses

- [[06-Integrations/Forms Email and CRM]] — Trace one submission through authorization, validation, persistence, notification, events, and retention.
- [[06-Integrations/Consent Analytics and Privacy]] — Test network behavior before consent and align event collection with retention and user choices.
- [[08-Operations/Privacy and Data Lifecycle]] — Trace personal data across WordPress, external services, logs, and backups.
- [[05-Services/analytics]] — Consent-aware GA4, Google Tag Manager, Plausible or custom analytics injection with a small window.agencyTrack() event helper.
- [[05-Services/comments]] — Controls comment windows, pingbacks, author website fields, existing comment visibility and the comments admin menu.
- [[05-Services/consent]] — Accessible cookie consent banner with category preferences, a cookie/localStorage store, a window.agencyConsent API and script deferral by category.

Related: [[90-Sources/Source Registry]], [[00-Start/Coverage and Freshness]], [[00-Start/Maintenance]].

## Official sources

- [privacy](https://developer.wordpress.org/plugins/privacy/) · [[90-Sources/privacy]]
