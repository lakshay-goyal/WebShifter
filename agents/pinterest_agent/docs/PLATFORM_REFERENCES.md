# Platform references and activation boundaries

Checked on 2026-11-22. Recheck these sources when activating a real merchant;
capabilities, access tiers, scopes, country availability and native apps can change.

- [Owner's Pinterest service brief](https://chatgpt.com/c/6b02170b-4730-83ec-8f2e-ae544b664595):
  requirements source, read in the owner's authenticated browser. Its illustrated
  dashboard figures are examples, never production fixtures or outcome promises.
- [OpenRouter's LangChain integration](https://openrouter.ai/docs/guides/community/langchain)
  and [ChatOpenRouter API reference](https://reference.langchain.com/python/langchain-openrouter/chat_models/ChatOpenRouter):
  official provider integration, configurable model, environment-based API key,
  request limits and structured-output interface. Model availability and support
  must be checked with the merchant's selected provider before activation.
- [LangGraph Graph API](https://docs.langchain.com/oss/python/langgraph/graph-api):
  typed state, service-backed nodes, edges and compilation. Publishing persistence
  belongs to the application's durable repository; a compiled graph alone does
  not guarantee exactly-once external writes.
- [Pinterest's official API description](https://github.com/pinterest/api-description/blob/main/v5/openapi.yaml):
  source of the v5 image-Pin request contract. Keep credentials scoped to the
  intended account. Missing, expired or insufficient permissions require operator
  correction. Never treat an HTTP timeout as proof a Pin was not created.
- [Connect Shopify](https://help.pinterest.com/en/business/article/link-your-shopify-and-pinterest-accounts):
  native merchant connection can provide catalog, site claim, tag and Conversions
  API support where eligible. The owner completes installation and permissions;
  this repository produces instructions/evidence records, not storefront edits.
- [Connect WooCommerce](https://help.pinterest.com/en/business/article/link-your-woocommerce-and-pinterest-accounts):
  native plugin supports catalog sync, tag, Rich Pins and Save features. Installation
  and successful synchronization require external account evidence. Market support
  must be checked independently; it is not inferred from a product export.
- [Pinterest developer guidelines](https://policy.pinterest.com/en/developer-guidelines):
  review the applicable current policies before production access. This service
  uses merchant-selected, individually approved content and authorized data sources;
  no competitor scraping or Pinterest-audience export is implemented.

## Deliberate delivery boundaries

The requested deliverable is agent code, not a plugin, storefront, dashboard or
deployment. The code prepares and validates portable artifacts and approved
publication jobs. Account setup, ownership claims, native commerce integration,
tracking installation and ad account eligibility remain external tasks until
verified evidence is supplied. Editable SVG templates are design assets; they are
not proof of image-model generation or automatically uploaded Pinterest media.

Canonical JSON exports are the stable interchange with existing SEO, commerce,
image and marketing tools. Production data collection and freshness are operator
responsibilities for configured export sources. A local report measures supplied
evidence and must not imply live monitoring unless a live source is configured.
