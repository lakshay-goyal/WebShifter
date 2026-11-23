---
title: "Forms, email, and CRM choreography"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Trace one submission through authorization, validation, persistence, notification, events, and retention."
sources: ["mail", "nonces", "privacy", "cron"]
repo_paths: ["modules/forms/forms.php", "modules/email/email.php", "modules/crm-webhooks/crm-webhooks.php", "modules/privacy/privacy.php"]
tags: ["wordpress", "06-integrations"]
api_versions: []
---

# Forms, email, and CRM choreography

## Local flow

`[agency_form id="contact"]` renders a form that submits through REST with JavaScript or `admin-post.php` without it. A REST nonce or signed form token authorizes the intended public submission path; honeypot, rate limits, field validation, consent, storage, mail, and the submission hook happen in the service. Inspect the code's exact ordering and error handling before adding an external side effect.

`email` configures delivery through WordPress/PHPMailer. `crm-webhooks` listens for `agency_form_submitted` and queues outbound events when selected/enabled/configured. `privacy` adds lifecycle policy; forms also has cleanup settings. These collaborators are independently selectable, so absence must remain safe and one submission must not require an unrelated client integration.

## Failure semantics

`wp_mail()` returning true means the mail system accepted processing, not that a mailbox received the message. A submitted form can be stored while mail or CRM delivery fails; choose and communicate the intended success semantics. A queued webhook is not a received webhook. Do not retry the whole submission blindly if that duplicates storage/mail/events.

## Verification

Exercise JavaScript and no-JS paths, expired cached form tokens, malformed/oversized fields, missing consent, honeypot, rate limit, no storage mode, and mail failure. Inspect Mailpit locally, the private submission record, the event, queue execution, receiver HMAC verification, and duplicate delivery behavior. Test that anonymous/public APIs cannot read stored submissions.

Use a visitor-facing success message that reflects the defined contract. Keep unnecessary form contents out of logs, analytics events, and this wiki.

## Official sources

- [mail](https://developer.wordpress.org/reference/functions/wp_mail/) · [[90-Sources/mail]]
- [nonces](https://developer.wordpress.org/apis/security/nonces/) · [[90-Sources/nonces]]
- [privacy](https://developer.wordpress.org/plugins/privacy/) · [[90-Sources/privacy]]
- [cron](https://developer.wordpress.org/plugins/cron/) · [[90-Sources/cron]]

## Repository evidence

- [modules/forms/forms.php](<../../modules/forms/forms.php>)
- [modules/email/email.php](<../../modules/email/email.php>)
- [modules/crm-webhooks/crm-webhooks.php](<../../modules/crm-webhooks/crm-webhooks.php>)
- [modules/privacy/privacy.php](<../../modules/privacy/privacy.php>)
