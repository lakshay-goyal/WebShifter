---
title: "Checkout MCP server"
type: "source"
updated: "2026-11-06"
status: "section-reviewed"
summary: "Official reference for Checkout MCP server; consult linked topic notes for repository-specific synthesis."
sources: ["agent-checkout"]
repo_paths: []
tags: ["shopify", "sources"]
api_versions: []
---

# Checkout MCP server

## Relevance and provenance

Official reference for Checkout MCP server; consult linked topic notes for repository-specific synthesis.

- Stable source ID: `agent-checkout`
- Requested official URL: [https://shopify.dev/docs/agents/carts-and-checkout/checkout-mcp](https://shopify.dev/docs/agents/carts-and-checkout/checkout-mcp)
- Canonical URL declared by source: [https://shopify.dev/docs/agents/carts-and-checkout/checkout-mcp](https://shopify.dev/docs/agents/carts-and-checkout/checkout-mcp)
- Retrieved Markdown URL: [https://shopify.dev/docs/agents/carts-and-checkout/checkout-mcp.md](https://shopify.dev/docs/agents/carts-and-checkout/checkout-mcp.md)
- Capture date: 2026-11-06; reviewed 2026-11-06
- Declared API version: `not declared / unversioned guide`
- Review depth: **section-reviewed**
- Review scope: Relevant architecture/constraints and implementation sections; large API references are not reviewed field by field.
- Immutable bytes: 47913; SHA-256: `75767af68edb110dd8b5a5a256a951fe26d26f31be040ce48e180f7935a5cbb8`
- [Read local official Markdown snapshot](../raw/shopify/2026-11-06/agent-checkout-75767af68edb.md)

## Source outline

- Checkout MCP
- How it works
- Use with the AI Toolkit
- Authenticate
- https://api.shopify.com/auth/access\_token
- {} Response
- Make requests
- https://{shop-domain}/api/ucp/mcp
- Checkout tools
- `create_checkout`
- Create from cart
- `get_checkout`
- Get
- `update_checkout`
- Update
- `complete_checkout`
- Complete
- `cancel_checkout`
- Cancel
- Convert a cart into a checkout
- Checkout status
- General access
- General access terminal state (example)
- Lifecycle
- Additional sections remain in the raw snapshot (30 headings in total).

## Use and refresh

This dossier is provenance/navigation, not a claim that every field/example is compiled into the wiki. Use the topic backlinks/index for local synthesis and the snapshot for exact detail. Read live official docs and the selected schema before changing an integration, especially for moving `latest`/unversioned guides or canonical redirects. Preserve prior snapshots; record changes in log and dependent notes.

## Related notes

[[90-Sources/Source Registry]]

## Official sources

- [agent-checkout](https://shopify.dev/docs/agents/carts-and-checkout/checkout-mcp) · [[90-Sources/agent-checkout]]
