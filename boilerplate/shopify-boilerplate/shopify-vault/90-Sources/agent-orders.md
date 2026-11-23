---
title: "Order MCP server"
type: "source"
updated: "2026-11-06"
status: "section-reviewed"
summary: "Official reference for Order MCP server; consult linked topic notes for repository-specific synthesis."
sources: ["agent-orders"]
repo_paths: []
tags: ["shopify", "sources"]
api_versions: []
---

# Order MCP server

## Relevance and provenance

Official reference for Order MCP server; consult linked topic notes for repository-specific synthesis.

- Stable source ID: `agent-orders`
- Requested official URL: [https://shopify.dev/docs/agents/orders/order-mcp](https://shopify.dev/docs/agents/orders/order-mcp)
- Canonical URL declared by source: [https://shopify.dev/docs/agents/orders/order-mcp](https://shopify.dev/docs/agents/orders/order-mcp)
- Retrieved Markdown URL: [https://shopify.dev/docs/agents/orders/order-mcp.md](https://shopify.dev/docs/agents/orders/order-mcp.md)
- Capture date: 2026-11-06; reviewed 2026-11-06
- Declared API version: `not declared / unversioned guide`
- Review depth: **section-reviewed**
- Review scope: Relevant architecture/constraints and implementation sections; large API references are not reviewed field by field.
- Immutable bytes: 30461; SHA-256: `2f49128658ce3dcb51be10f8e7826ecaa1c7ee9a97c74056f799d9a23cb710fe`
- [Read local official Markdown snapshot](../raw/shopify/2026-11-06/agent-orders-2f49128658ce.md)

## Source outline

- Order MCP
- How it works
- Use with the AI Toolkit
- Rate limits
- Authenticate
- https://api.shopify.com/auth/access\_token
- {} Response
- Make requests
- https://{shop-domain}/api/ucp/mcp
- Order tools
- `get_order`
- Fetch order state
- Order data model
- Example order
- Top-level fields
- Totals
- Line items
- Fulfillment
- Adjustments
- Error handling
- Protocol errors
- Protocol error (JSON-RPC error)
- Order error codes
- Order error (result with messages)

## Use and refresh

This dossier is provenance/navigation, not a claim that every field/example is compiled into the wiki. Use the topic backlinks/index for local synthesis and the snapshot for exact detail. Read live official docs and the selected schema before changing an integration, especially for moving `latest`/unversioned guides or canonical redirects. Preserve prior snapshots; record changes in log and dependent notes.

## Related notes

[[90-Sources/Source Registry]]

## Official sources

- [agent-orders](https://shopify.dev/docs/agents/orders/order-mcp) · [[90-Sources/agent-orders]]
