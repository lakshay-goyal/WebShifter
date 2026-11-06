---
title: AI and agents
description: >-
  Make your app's data and actions available to the AI agents that merchants and
  buyers use, in the Shopify admin and beyond.
source_url:
  html: 'https://shopify.dev/docs/apps/build/ai'
  md: 'https://shopify.dev/docs/apps/build/ai.md'
---

# AI and agents

Merchants use AI assistants like Sidekick to get work done in the admin, and buyers use AI assistants to find and purchase products. If you want these agents to answer questions with your app's data or take actions in your app, then you need to expose that data and those actions in a form that agents can use.

This section covers how to make your app's data and actions available to AI agents.

**Building with AI vs. building for AI:**

This section covers making your app available *to* agents. If you're looking for tools to help you *write* your app, that's the [Shopify AI Toolkit](https://shopify.dev/docs/apps/build/ai-toolkit), which gives your coding agent Shopify's schemas, docs, and skills.

***

## Sidekick for merchants

[Sidekick](https://shopify.dev/docs/apps/build/sidekick) is the AI assistant built into Shopify. Your app connects to it with app extensions, and Sidekick can then search your app's data, answer questions using your app's context, and send merchants straight to the right page in your app.

You can also define scoped actions, such as editing an email template or updating a support issue. Sidekick proposes the change and opens your UI, and the merchant confirms the change before anything is saved.

There are two kinds of extensions: ones that [surface your app's data](https://shopify.dev/docs/apps/build/sidekick/build-app-data) for Sidekick to read and search, and ones that [surface app actions](https://shopify.dev/docs/apps/build/sidekick/build-app-actions) that Sidekick can propose on the merchant's behalf.

***

## Buyer-facing agents

To build an agent that helps buyers search a catalog, check out, and track orders, use the [Universal Commerce Protocol (UCP)](https://shopify.dev/docs/agents). If you built on Storefront MCP, then refer to [Migrate from Storefront MCP](https://shopify.dev/docs/apps/build/storefront-mcp).

***

## Best practices

Agents choose tools and interpret results by reading your descriptions, so clear metadata matters as much as the functionality itself. Follow these practices when you expose data and actions:

* **Use plain, specific names and descriptions.** An agent chooses a tool by reading its description, so describe what the tool does instead of using brand language.
* **Keep actions small and focused.** An action that does one thing is easier for an agent to invoke correctly than an action that does several things.
* **Store your app's data as [custom data](https://shopify.dev/docs/apps/build/custom-data)** instead of keeping it only in your own database, so that agents querying Shopify can access it.
* **Ask for confirmation before writing data.** Propose the change and show your UI so that the merchant can review it before anything is saved.

***
