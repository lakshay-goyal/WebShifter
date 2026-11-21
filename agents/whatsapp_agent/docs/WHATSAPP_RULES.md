# WhatsApp authoring rules

Verified 2026-11-21 against Meta's official documentation. Recheck before real integration; no pricing, rate limits or API version are pinned here.

- Session reply buttons: at most 3; unique static labels up to 20 characters; body up to 1024.
  Source: [Meta reply buttons](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/interactive-reply-buttons-messages).
- Session lists: at most 10 rows total across sections; row labels up to 24 characters. This harness uses flat lists and an opener label up to 20 characters.
  Source: [Meta lists](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/interactive-list-messages).
- Freeform replies require the 24-hour service window reset by customer messages. Outside it, approved templates are required. Automation needs clear escalation. Respect permission, opt-out and data protections; avoid sensitive identifiers.
  Source: [WhatsApp Business Messaging Policy](https://whatsappbusiness.com/policy/).
- Proposed template categories: UTILITY, MARKETING, AUTHENTICATION. Authoring classification never means provider approval.
  Source: [Meta templates](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/message_templates/).

Conservative kit bounds: text <=4096 characters; draft templates <=1024; worst-case variable expansion counts. Stable lowercase IDs <=100 characters stay within provider limits. Labels/buttons accept no variables. Templates have text bodies only; advanced media, template buttons, catalog commerce and Meta WhatsApp Flows need separate future contracts.

Stop suppresses subsequent communication. Human takeover pauses the bot. Unknown/unsupported queries recover or escalate. An open session does not grant permission for unrelated marketing.
