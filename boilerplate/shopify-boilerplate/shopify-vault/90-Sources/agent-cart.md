---
title: "Cart MCP server"
type: "source"
updated: "2026-11-06"
status: "section-reviewed"
summary: "Official reference for Cart MCP server; consult linked topic notes for repository-specific synthesis."
sources: ["agent-cart"]
repo_paths: []
tags: ["shopify", "sources"]
api_versions: []
---

# Cart MCP server

## Relevance and provenance

Official reference for Cart MCP server; consult linked topic notes for repository-specific synthesis.

- Stable source ID: `agent-cart`
- Requested official URL: [https://shopify.dev/docs/agents/carts-and-checkout/cart-mcp](https://shopify.dev/docs/agents/carts-and-checkout/cart-mcp)
- Canonical URL declared by source: [https://shopify.dev/docs/agents/carts-and-checkout/cart-mcp](https://shopify.dev/docs/agents/carts-and-checkout/cart-mcp)
- Retrieved Markdown URL: [https://shopify.dev/docs/agents/carts-and-checkout/cart-mcp.md](https://shopify.dev/docs/agents/carts-and-checkout/cart-mcp.md)
- Capture date: 2026-11-06; reviewed 2026-11-06
- Declared API version: `not declared / unversioned guide`
- Review depth: **section-reviewed**
- Review scope: Relevant architecture/constraints and implementation sections; large API references are not reviewed field by field.
- Immutable bytes: 26333; SHA-256: `2d7deaf6206c5ff22698d5f779c08ff0f5215ee0e6f96e74e0914065ebf52ce9`
- [Read local official Markdown snapshot](../raw/shopify/2026-11-06/agent-cart-2d7deaf6206c.md)

## Source outline

- Cart MCP
- How it works
- Cart vs.​checkout
- Use with the AI Toolkit
- Rate limits
- Make requests
- https://{shop-domain}/api/ucp/mcp
- {} Response
- Cart tools
- `create_cart`
- Create
- `get_cart`
- Get
- {} Not-found response
- `update_cart`
- Update
- `cancel_cart`
- Cancel
- Error handling
- Protocol errors
- Protocol error (JSON-RPC error)
- Business outcomes
- Business outcome (result with messages)

## Use and refresh

This dossier is provenance/navigation, not a claim that every field/example is compiled into the wiki. Use the topic backlinks/index for local synthesis and the snapshot for exact detail. Read live official docs and the selected schema before changing an integration, especially for moving `latest`/unversioned guides or canonical redirects. Preserve prior snapshots; record changes in log and dependent notes.

## Related notes

[[90-Sources/Source Registry]]

## Official sources

- [agent-cart](https://shopify.dev/docs/agents/carts-and-checkout/cart-mcp) · [[90-Sources/agent-cart]]
