---
title: About discounts
description: >-
  Learn how you can extend your app code into Shopify checkout and customize the
  discounts experience.
source_url:
  html: 'https://shopify.dev/docs/apps/build/discounts'
  md: 'https://shopify.dev/docs/apps/build/discounts.md'
api_type: functions
---

# About discounts

Discount apps integrate with the Shopify admin to provide discount types for app users. This guide introduces the ways that you can extend your app code into Shopify checkout and customize the discount experience.

* Use the [GraphQL Admin API](#build-with-the-graphql-admin-api) to create and manage [discounts that are native to Shopify](https://help.shopify.com/manual/discounts/discount-types).
* Use [Shopify Functions](#build-with-shopify-functions) to extend your app code into Shopify checkout and create discount functionality that isn't offered out of the box with Shopify.
* Build configuration UIs with [admin UI extensions](https://shopify.dev/docs/apps/build/discounts/ux-for-discounts#admin-ui-extensions-vs-react-router-app-ui) or [React Router App UI](https://shopify.dev/docs/apps/build/discounts/ux-for-discounts#admin-ui-extensions-vs-react-router-app-ui), to allow merchants to configure the discount functionality in the Shopify admin.

***

## Build with the Graph​QL Admin API

The [GraphQL Admin API](https://shopify.dev/docs/api/admin-graphql) enables you to create and manage Shopify discounts.

### Discount methods

You can create discounts that are either applied automatically, or applied with discount codes.

The following table describes the different discount methods you can use as part of your app using the GraphQL Admin API:

| Discount method | Description | Example use cases |
| - | - | - |
| Automatic discount | A discount that's automatically applied at checkout and on a cart if prerequisites are met. | - A [Buy X Get Y or Spend X Get Y automatic discount](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountAutomaticBxgyCreate) - A [percentage or fixed-amount automatic discount](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountAutomaticBasicCreate) |
| Code discount | A discount that customers can redeem using a specific code. Merchants can create and share discount codes individually with customers. | - A [Buy X Get Y or Spend X Get Y code discount](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountCodeBxgyCreate) - A [percentage or fixed-amount code discount](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountCodeBasicCreate) - A [free shipping code discount](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountCodeFreeShippingCreate) |

Visit the Shopify Help Center to learn about the limitations and considerations that apply to each discount type:

* [Automatic discounts](https://help.shopify.com/manual/discounts/discount-types#automatic-discounts)
* [Code discounts](https://help.shopify.com/manual/discounts/discount-types#considerations-for-creating-discount-codes)

### Access scopes

To use discount-related GraphQL mutations when building with the GraphQL Admin API, your app needs to request the following [access scopes](https://shopify.dev/docs/api/usage/access-scopes) for a Shopify store:

| Access scope | Required or optional? | Description |
| - | - | - |
| `write_discounts` | Required | Allows apps to create and update Shopify discounts |
| `read_customers` | Optional | Allows apps to query a store's customers |
| `read_products` | Optional | Allows apps to query a store's products |
| `read_shipping` | Optional | Allows apps to query the countries that a store ships to |

***

## Build with Shopify Functions

[Shopify Functions](https://shopify.dev/docs/apps/build/functions) enable you to create discount functionality that isn't offered out of the box with Shopify. For example, a discount Function can be used to create a single discount that can reduce the price of a product and shipping rate at once, or volume discounts with different discount rates when a line item quantity meets defined thresholds.

When you create and deploy an app with a Function, you can define a new discount type. After merchants install the app, they can create discounts using these custom discount types. Shopify executes the Function to calculate discounts in real-time when buyers add products to their cart.

![How a developer can create, test, and deploy a Function](https://shopify.dev/assets/assets/images/api/functions/create-test-deploy-B8EIsTvz.png)

### Choose a configuration UI

Choose how merchants configure discounts backed by your Function. Existing Function UI configurations continue to work, so you don't need to migrate them.

| Option | How it works | Use it when | Shopify admin and Sidekick integration |
| - | - | - | - |
| [Discount UI extension](https://shopify.dev/docs/apps/build/discounts/build-ui-extension) | Renders an `admin.discount-details.function-settings.render` extension in Shopify's discount details page. Shopify provides common discount fields and saves the discount. | Your Function needs a focused set of custom settings, such as metafield-backed inputs. | Shopify automatically displays the discount in the discount type picker and registers its `shopify/Discount` intents. Sidekick can open the create and edit flows, but doesn't fill fields in the embedded extension. |
| [React Router app UI](https://shopify.dev/docs/apps/build/discounts/build-ui-with-react-router) | Opens a page that your app hosts and manages. Register `admin.app.intent.link` targets alongside the Function's `[extensions.ui.paths]` configuration. | You need a complex, full-page experience and want control over the entire form and its GraphQL operations. | App intent links make each discount type discoverable in the discount type picker and let Sidekick open its create and edit pages. You can add optional tools so Sidekick can fill in or adjust the form after opening it. |

For deeper Sidekick integration with an existing React Router app UI, keep your Function UI paths and add `shopify/Discount` app intent links for the create and edit flows.

### How discounts are applied

Shopify's discount system allows for targeted price reductions across different parts of the shopping experience. Discounts can be applied to the following:

* **Cart lines**: Reductions applied to specific products in the cart

* **Order subtotals**: Discounts applied to the entire purchase amount

* **Shipping rates**: Reductions in shipping costs

  When you create a Discount, you can specify where the discount should be applied by defining discount classes on a discount instance. These classes determine which part of the cart the discount Function targets, enabling Shopify to correctly calculate and apply the appropriate price reduction during checkout.

### Discount classes

Discount classes are used to define the effect of a discount on a cart. The discount's `discountClasses` field determines which Function targets will be executed during checkout.

App discounts built with the Discount Function API can return operations that use Order and Product discount classes in their [`CartLinesDiscountsGenerateRunResult`](https://shopify.dev/docs/api/functions/reference/discount/graphql/cartlinesdiscountsgeneraterunresult) and the Shipping class in [`CartDeliveryOptionsDiscountsGenerateRunResult`](https://shopify.dev/docs/api/functions/reference/discount/graphql/cartdeliveryoptionsdiscountsgeneraterunresult).

| Discount Class | API Target | Description |
| - | - | - |
| Order | [`CartLinesDiscountsGenerateRunResult`](https://shopify.dev/docs/api/functions/reference/discount/graphql/cartlinesdiscountsgeneraterunresult) | Applies discounts to the entire cart through cart operations |
| Product | [`CartLinesDiscountsGenerateRunResult`](https://shopify.dev/docs/api/functions/reference/discount/graphql/cartlinesdiscountsgeneraterunresult) | Applies discounts to specific products through cart operations |
| Shipping | [`CartDeliveryOptionsDiscountsGenerateRunResult`](https://shopify.dev/docs/api/functions/reference/discount/graphql/cartdeliveryoptionsdiscountsgeneraterunresult) | Applies discounts to shipping rates through delivery operations |

***

## Related mutations and queries

Explore the following resources to manage discounts in your app. Use mutations to craft, modify, and remove discounts, and use queries to retrieve detailed listings.

### Automatic discount mutations

The following table outlines some common mutations for creating, updating, and deleting [automatic](#discount-methods) discounts:

| Discount type | Mutations |
| - | - |
| Buy X Get Y or Spend X Get Y | [discountAutomaticBxgyCreate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountAutomaticBxgyCreate) [discountAutomaticBxgyUpdate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountAutomaticBxgyUpdate) [discountAutomaticDelete](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountAutomaticDelete) |
| Percentage or fixed amount | [discountAutomaticBasicCreate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountAutomaticBasicCreate) [discountAutomaticBasicUpdate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountAutomaticBasicUpdate) [discountAutomaticDelete](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountAutomaticDelete) |
| Free shipping | [discountAutomaticFreeShippingCreate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountAutomaticFreeShippingCreate) [discountAutomaticFreeShippingUpdate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountAutomaticFreeShippingUpdate) [discountAutomaticDelete](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountAutomaticDelete) |
| App | [discountAutomaticAppCreate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountAutomaticAppCreate) [discountAutomaticAppUpdate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountAutomaticAppUpdate) [discountAutomaticDelete](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountAutomaticDelete) |

### Code discount mutations

The following table outlines some common mutations for creating, updating, and deleting [code](#discount-methods) discounts:

| Discount type | Mutations |
| - | - |
| Buy X Get Y or Spend X Get Y | [discountCodeBxgyCreate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountCodeBxgyCreate) [discountCodeBxgyUpdate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountCodeBxgyUpdate) [discountCodeDelete](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountCodeDelete) |
| Percentage or fixed amount | [discountCodeBasicCreate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountCodeBasicCreate) [discountCodeBasicUpdate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountCodeBasicUpdate) [discountCodeDelete](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountCodeDelete) |
| Free shipping | [discountCodeFreeShippingCreate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountCodeFreeShippingCreate) [discountCodeFreeShippingUpdate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountCodeFreeShippingUpdate) [discountCodeDelete](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountCodeDelete) |
| App | [discountCodeAppCreate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountCodeAppCreate) [discountCodeAppUpdate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountCodeAppUpdate) [discountCodeDelete](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountCodeDelete) |
| Bulk actions | [discountCodeBulkActivate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountcodebulkactivate) [discountCodeBulkDeactivate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountcodebulkdeactivate) [discountCodeBulkDelete](https://shopify.dev/docs/api/admin-graphql/latest/mutations/discountcodebulkdelete) |

### Queries

The following table outlines some common queries for interacting with [automatic and code](#discount-methods) discounts.

| Discount type | Queries |
| - | - |
| Automatic discounts | [discountNodes](https://shopify.dev/docs/api/admin-graphql/latest/queries/discountNodes), filtered with `query: "method:automatic"` |
| Code discounts | [discountNodes](https://shopify.dev/docs/api/admin-graphql/latest/queries/discountNodes), filtered with `query: "method:code"` |

If you already have a discount's ID, use the [discountNode](https://shopify.dev/docs/api/admin-graphql/latest/queries/discountNode) query to fetch that single discount. It accepts the ID of either an automatic or a code discount.

***

## Where you can build

Discount apps extend multiple Shopify surfaces. Choose where you want to add functionality:

[Checkout\
\
](https://shopify.dev/docs/apps/build/checkout)

[Use Shopify Functions to apply custom discount logic when customers complete their purchase.](https://shopify.dev/docs/apps/build/checkout)

[Admin\
\
](https://shopify.dev/docs/apps/build/admin)

[Let merchants configure your custom discount types with admin UI extensions or React Router app UIs.](https://shopify.dev/docs/apps/build/admin)

[Point of Sale\
\
](https://shopify.dev/docs/apps/build/pos)

[Apply custom discounts at the register during in-person sales.](https://shopify.dev/docs/apps/build/pos)

***

## Getting started

[Build a Discount Function\
\
](https://shopify.dev/docs/apps/build/discounts/build-discount-function)

[Learn how to create a Discount Function that applies discounts to cart lines, order subtotal, and shipping rates.](https://shopify.dev/docs/apps/build/discounts/build-discount-function)

[Build a UI extension\
\
](https://shopify.dev/docs/apps/build/discounts/build-ui-extension)

[Add configuration to your discounts experience using metafields and build a user interface with UI extensions.](https://shopify.dev/docs/apps/build/discounts/build-ui-extension)

[Build a React Router app UI\
\
](https://shopify.dev/docs/apps/build/discounts/build-ui-with-react-router)

[Add configuration to your discounts experience using metafields and build a user interface with React Router.](https://shopify.dev/docs/apps/build/discounts/build-ui-with-react-router)

[Add network access\
\
](https://shopify.dev/docs/apps/build/discounts/network-access)

[Learn how to add network access to your Discount Function to query external systems for discount validation.](https://shopify.dev/docs/apps/build/discounts/network-access)

[Reject invalid discount codes\
\
](https://shopify.dev/docs/apps/build/discounts/discount-rejections)

[Learn how to build a Discount Function that rejects invalid discount codes and displays custom error messages.](https://shopify.dev/docs/apps/build/discounts/discount-rejections)

***

## Developer tools and resources

Explore the following developer tools and resources to learn more about building with Shopify Functions:

[Shopify Functions\
\
](https://shopify.dev/docs/apps/build/functions)

[Customize the backend logic that powers parts of Shopify.](https://shopify.dev/docs/apps/build/functions)

[Input queries and metafields\
\
](https://shopify.dev/docs/apps/build/functions/input-queries/metafields-for-input-queries)

[Make your code reusable by replacing hard-coded variables in your Function with metafield values.](https://shopify.dev/docs/apps/build/functions/input-queries/metafields-for-input-queries)

[Admin UI extension web components\
\
](https://shopify.dev/docs/api/admin-extensions/latest/web-components)

[Build your user interface using admin UI extension web components.](https://shopify.dev/docs/api/admin-extensions/latest/web-components)

[Shopify App Bridge\
\
](https://shopify.dev/docs/api/app-home)

[Build your user interface using Shopify App Bridge.](https://shopify.dev/docs/api/app-home)

***
