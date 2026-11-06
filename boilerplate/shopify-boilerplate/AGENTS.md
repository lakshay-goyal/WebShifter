# Shopify engineering rules

- Read the relevant official Shopify schema and docs before changing an API integration.
- Keep Admin/private tokens and model credentials in server-only environments.
- Derive merchant identity from verified sessions; isolate every client's secrets and data.
- Preserve the Shopify template's authentication, session, and webhook helpers.
- Keep Hydrogen's request-scoped state separate for every request and buyer.
- Keep Oxygen code compatible with Web APIs; do not assume a Node filesystem exists.
- Use public Storefront APIs in native clients and browser bundles.
- Check GraphQL errors and mutation userErrors; never invent commerce success.
- Implement the selected extension's activation step as well as its generated code.
- Require authorized buyer/merchant approval for payments, refunds, and sensitive writes.
- Keep generated extension UIDs and production configuration under controlled review.
- Run affected type/build/test checks and record manual Shopify verification.
- Use separate client repositories from this template; never reuse client credentials.
- Do not use parallel agents unless the user explicitly requests them.
