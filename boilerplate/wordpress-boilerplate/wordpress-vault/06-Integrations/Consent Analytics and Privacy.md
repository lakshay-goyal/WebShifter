---
title: "Consent, analytics, and privacy interactions"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Test network behavior before consent and align event collection with retention and user choices."
sources: ["privacy", "privacy-exporters", "privacy-erasers"]
repo_paths: ["modules/consent/consent.php", "modules/analytics/analytics.php", "modules/privacy/privacy.php"]
tags: ["wordpress", "06-integrations"]
api_versions: []
---

# Consent, analytics, and privacy interactions

## Local contract

The consent module stores category preferences, exposes `window.agencyConsent`, and activates tagged inert scripts. Analytics selects one provider and exposes `agencyTrack`. When analytics respects consent **and** the consent module is selected, provider scripts are deferred. Without that module, analytics falls back to normal tags. Custom markup is not automatically made safe or gated.

The helper does not queue pre-consent events. A consent change activates newly permitted tagged scripts, but revoking consent cannot un-execute already loaded third-party code; provider teardown/cookie cleanup needs explicit handling. A preset named `gdpr` is a UI configuration, not proof of legal compliance.

## Composition consequences

Keep one analytics owner, and avoid duplicate injections from theme/plugins/tag manager. Do not put names, email addresses, messages, order secrets, or tokens in browser analytics. Privacy retention/export/erase features are separate from consent UI, and a cookie expiry is not a complete personal-data lifecycle.

## Verification

In a fresh browser context, inspect network/storage before any choice, after reject, after individual choices, after acceptance, after reopen/revoke, and on reload. Test no JavaScript, blocked storage, logged-in tracking policy, custom snippets, and duplicate event handling. Confirm necessary cookies and optional third-party calls against the actual client policy.

Trace submission/order data into mail, CRM, logs, backups, and external providers. Document export/erasure limitations rather than promising that a WordPress deletion reaches every external copy.

## Official sources

- [privacy](https://developer.wordpress.org/plugins/privacy/) · [[90-Sources/privacy]]
- [privacy-exporters](https://developer.wordpress.org/plugins/privacy/adding-the-personal-data-exporter-to-your-plugin/) · [[90-Sources/privacy-exporters]]
- [privacy-erasers](https://developer.wordpress.org/plugins/privacy/adding-the-personal-data-eraser-to-your-plugin/) · [[90-Sources/privacy-erasers]]

## Repository evidence

- [modules/consent/consent.php](<../../modules/consent/consent.php>)
- [modules/analytics/analytics.php](<../../modules/analytics/analytics.php>)
- [modules/privacy/privacy.php](<../../modules/privacy/privacy.php>)
