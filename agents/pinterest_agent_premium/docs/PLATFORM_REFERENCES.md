# Platform references and activation boundaries

Checked on 2026-11-22. Recheck sources when activating merchants; capabilities,
access tiers, scopes, availability and native apps can change.

- [Owner's Pinterest service brief](https://chatgpt.com/c/6b02170b-4730-83ec-8f2e-ae544b664595):
  source for the six recurring functions and setup/premium split. The illustrated
  dashboard numbers are examples and are never claimed as observed results.
- [OpenRouter LangChain integration](https://openrouter.ai/docs/guides/community/langchain)
  and [ChatOpenRouter API reference](https://reference.langchain.com/python/langchain-openrouter/chat_models/ChatOpenRouter):
  model configuration, environment-based authentication and structured output.
  Validate model availability and output support before enabling real reasoning.
- [LangGraph Graph API](https://docs.langchain.com/oss/python/langgraph/graph-api):
  typed state and class-backed workflow nodes. Application publishing persistence
  is separate; graph compilation is not an external delivery guarantee.
- [Pinterest API source](https://github.com/pinterest/api-description/blob/main/v5/openapi.yaml):
  v5 image-Pin request and response contract. Ambiguous writes require reconciliation
  rather than automatic resubmission. Account permissions and merchant access are
  deployment prerequisites, not facts established by local fixture tests.
- [Shopify native connection](https://help.pinterest.com/en/business/article/link-your-shopify-and-pinterest-accounts)
  and [WooCommerce native connection](https://help.pinterest.com/en/business/article/link-your-woocommerce-and-pinterest-accounts):
  merchant-owned catalog/tracking synchronization is preferred where available.
  Exports do not prove successful native installation, claims or event tracking.
- [Pinterest organic analytics](https://developer.pinterest.com/docs/content/analytics/):
  authorized account performance evidence is distinct from merchant store orders.
  Preserve attribution definitions and reporting coverage when importing both.
- [Pinterest developer guidelines](https://policy.pinterest.com/en/developer-guidelines):
  check current policy when enabling production access. The architecture requires
  exact per-Pin user selection and approval, authorized research sources and no
  off-platform targeting exports of Pinterest-derived audience information.

## Deliberate delivery boundaries

No dashboard, commerce plugin, storefront, deployment, scheduler installation,
account permission grant, paid ad activation or external audience export is part
of building these repositories. Native account/claim/tracking tasks remain pending
until evidence is supplied. Optional ad strategies and budget recommendations are
proposals; they do not submit ads or authorize spend.

Editable SVG creative variations use merchant-owned assets. They are templates,
not a claim to photorealistic AI image generation. Approved publishable raster
media must be hosted on a merchant-controlled permitted HTTPS asset location.

Canonical JSON exports provide a stable interchange with existing commerce, SEO,
image and marketing tools. Refresh configured exports on their stated cadence;
a repeated read does not refresh their observation timestamp. Reports measure
the available evidence; missing metrics and conversion coverage remain unknown.
