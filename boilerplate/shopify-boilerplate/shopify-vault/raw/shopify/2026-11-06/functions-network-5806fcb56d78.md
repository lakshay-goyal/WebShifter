---
title: About network access for Shopify Functions
description: >-
  Learn about configuring a Shopify Function to use fetch logic for network
  requests.
source_url:
  html: 'https://shopify.dev/docs/apps/build/functions/network-access'
  md: 'https://shopify.dev/docs/apps/build/functions/network-access.md'
api_type: functions
---

# About network access for Shopify Functions

Network access for [Shopify Functions](https://shopify.dev/docs/apps/build/functions) allows you to configure HTTP requests for your functions to use data from an external service as an input to your function logic. It's available primarily for merchants on [Shopify for enterprises](https://www.shopify.com/enterprise).

This guide introduces how network access for Shopify Functions works and provides examples.

***

## Availability of network access for functions

| Function | Availability |
| - | - |
| [Cart and Checkout Validation](https://shopify.dev/docs/api/functions/reference/cart-checkout-validation) | [Shopify for enterprises](https://www.shopify.com/enterprise) with custom apps |
| [Local Pickup Delivery Option Generator](https://shopify.dev/docs/api/functions/reference/local-pickup-delivery-option-generator) | [Shopify for enterprises](https://www.shopify.com/enterprise) with custom apps |
| [Pickup Point Delivery Option Generator](https://shopify.dev/docs/api/functions/reference/pickup-point-delivery-option-generator) | [Development stores](https://shopify.dev/docs/apps/build/stores/development-stores) and [Shopify Plus](https://www.shopify.com/plus) with custom apps |
| [Discount Functions](https://shopify.dev/docs/api/functions/reference/discount) | [Shopify for enterprises](https://www.shopify.com/enterprise) with custom apps |

Network access for functions needs to be enabled by Shopify, as it's currently not available in a feature preview, or on dev stores unless otherwise noted above. Contact [Support](https://help.shopify.com) for more information about the available Shopify Functions that support network access.

***

## How it works

Network access for Shopify Functions enables you to define your HTTP request using the fetch target of the function. When your function is executed, Shopify performs the HTTP request and includes the response in the input of the run target.

The following diagram shows the different requests that occur with a function that has network access:

![An overview of the requests associated with a function that has network access](https://shopify.dev/assets/assets/images/api/functions/network/function-with-network-access-e51WKQN5.png)

1. The `fetch` function target defines an HTTP request based on the existing function [input query](https://shopify.dev/docs/apps/build/functions/input-queries/metafields-for-input-queries).

2. The outcome of `FunctionFetchResult` conveys an `HttpRequest` to be executed.

3. Shopify schedules the request with optimizations.

   Read more about network request caching in the [Performance](https://shopify.dev/docs/apps/build/functions/network-access/performance-and-resilience) page.

4. Shopify executes network calls to the external service.

5. The `run` function target contains the main logic and has access to the HTTP response through the input query.

6. The outcome of `FunctionRunResult` conveys the function's final output.

***

## Alternatives to network access

Instead of fetching data with an external network call, consider retrieving the data from a metafield in your functions. Most objects support metafields, including products, locations, and customers.

Fetching data from metafields during checkout is more efficient as it doesn't involve an external network call. This lets you to depend on Shopify for the uptime, scalability, and durability of the data storage.

Use the GraphQL [Admin](https://shopify.dev/docs/api/admin-graphql) or [Storefront](https://shopify.dev/docs/api/storefront) APIs to write [metafields](https://shopify.dev/docs/api/admin-graphql/latest/objects/metafield) on the store before a buyer reaches checkout.

***

## API restrictions

Network access for Shopify Functions is subject to the following API restrictions:

* GraphQL Storefront API types are supported only when used in conjunction with the Storefront API [`@defer`](https://shopify.dev/docs/storefronts/headless/building-with-the-storefront-api/defer) directive.

* Online store cart [Ajax](https://shopify.dev/docs/api/ajax/reference/cart) API endpoints aren't supported.

  If you call an unsupported API endpoint, then the function still executes locally, but no actual network request is sent. Instead, the function run target receives a network response with the status `502 - Not supported`.

***

## Developer tools and resources

Explore the following developer tools and resources to learn more about network access for Shopify Functions.

[Using network access\
\
](https://shopify.dev/docs/apps/build/functions/network-access/use-network-access)

[Learn how to create and handle a network request.](https://shopify.dev/docs/apps/build/functions/network-access/use-network-access)

[GraphQL reference\
\
](https://shopify.dev/docs/apps/build/functions/network-access/graphql)

[Consult the network access GraphQL schema reference for Functions.](https://shopify.dev/docs/apps/build/functions/network-access/graphql)

[Performance and resilience\
\
](https://shopify.dev/docs/apps/build/functions/network-access/performance-and-resilience)

[Learn how how to optimize your app with timeouts, caches and error management.](https://shopify.dev/docs/apps/build/functions/network-access/performance-and-resilience)

***

## Next steps

* Learn how to [use network access](https://shopify.dev/docs/apps/build/functions/network-access/use-network-access).
* Learn how to [use network access with Discount Functions](https://shopify.dev/docs/apps/build/discounts/network-access).

***
