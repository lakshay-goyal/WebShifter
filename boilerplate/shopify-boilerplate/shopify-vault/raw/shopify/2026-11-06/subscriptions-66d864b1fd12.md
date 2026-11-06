---
title: About subscriptions
description: >-
  Familiarize yourself with all aspects of the subscription apps creation
  process, from explore and build, through to launch.
source_url:
  html: 'https://shopify.dev/docs/apps/build/purchase-options/subscriptions'
  md: 'https://shopify.dev/docs/apps/build/purchase-options/subscriptions.md'
---

# About subscriptions

Subscriptions enable customers to purchase products on a recurring basis. For example, customers can do the following:

* Pay-per-delivery subscription: Pay for products for each delivery. New orders are created at regular intervals. This option is also known as "Subscribe and save".

* Pre-paid subscription: Make a single payment upfront and receive products on a regular cadence until the order is fulfilled.

  Subscription apps enable developers and merchants to build subscription experiences directly into Shopify's ecosystem. This guide describes what a subscription is, subscription APIs, migration to subscription APIs, and limitations for subscription apps.

***

## Overview of merchant and buyer experiences

Subscriptions are deeply integrated across merchant and customer experiences. Here's a high-level overview:

![Overview of merchant and buyer experiences](https://shopify.dev/assets/assets/images/api/subscriptions/subscriptions-overview-CobJUghK.png)

***

## How do subscriptions work?

Subscriptions include policy configurations and subscription contracts.

### Policy configurations

A subscription includes [delivery, pricing, and billing policies](https://shopify.dev/docs/apps/build/purchase-options#how-do-purchase-options-work). This enables you to build more flexible and extensible apps that support various ways to sell and buy products.

[Learn more about policies and selling plans](https://shopify.dev/docs/apps/build/purchase-options/subscriptions/selling-plans#subscription-shipping-and-delivery).

![Policy configurations](https://shopify.dev/assets/assets/images/api/subscriptions/subscriptions-configuration-lEs3Notn.png)

### Subscription contracts

A subscription contract is the agreement between a customer and a merchant over a specific term for recurring purchases over a set or undefined period of time.

[Learn more about subscription contracts](https://shopify.dev/docs/apps/build/purchase-options/subscriptions/contracts).

***

## Subscription APIs

Shopify provides the following APIs to help you build and manage subscriptions in your app:

* [**Selling plan APIs**](https://shopify.dev/docs/api/admin-graphql/latest/objects/sellingplan): Create and manage various ways to sell and buy products.

* [**Subscription contract APIs**](https://shopify.dev/docs/api/admin-graphql/latest/objects/subscriptioncontract): Create and manage subscription agreements between a customer and merchant.

* [**Customer payment method APIs**](https://shopify.dev/docs/api/admin-graphql/latest/objects/customerpaymentmethod): Store payment methods that can be used to pay for future orders without requiring the customer to manually go through checkout.

* [**Subscription contract calculation APIs**](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/subscriptionContractCreateCalculate): Create and edit subscription contracts through an asynchronous calculate, poll, and commit flow.

***

## Migrating to use the Subscription APIs?

If you already have a subscription app and need to migrate to use Subscription APIs, then refer to the [Subscription API migration guide](https://shopify.dev/docs/apps/build/purchase-options/subscriptions/migrate-to-subscriptions-api).

If your existing subscription app uses Stripe to process subscription payments, refer to [Migrate customer information to Shopify](https://shopify.dev/docs/apps/build/purchase-options/subscriptions/migrate-to-subscriptions-api/migrate-customer-information#migrate-from-stripe).

If your app uses the `SubscriptionDraft` API to create or edit contracts, then refer to the [`SubscriptionContractCalculation` API migration guide](https://shopify.dev/docs/apps/build/purchase-options/subscriptions/contracts/migrate-to-subscription-calculation-api) to move to the calculate, poll, and commit flow.

***

## Developer tools and resources

To help you build and manage purchase options, Shopify offers the following developer tools and resources.

| Tools/Resources | Description |
| - | - |
| [App extensions](https://shopify.dev/docs/apps/build/purchase-options/purchase-options-extensions) | Surfaces your app's purchase options in the Shopify admin |
| [App proxy](https://shopify.dev/docs/apps/build/purchase-options/customer-portal) | Fetches data from an app proxy server to display on a page of the online store. By using an app proxy, customers can have a seamless experience managing their existing agreements under the shop's domain. |
| Storefront Liquid drops and properties | Allows you to integrate purchase options into a store's theme |

***

## Legacy subscription apps

If you have merchants that are dependent on features in your legacy subscription app that are currently unresolved limitations of the subscription APIs, then any existing installs can continue to use your app.

All new installs and apps should use the new Subscription APIs.

***

## Subscriptions on Shopify POS

### POS support

**Requirements:**

* Shopify POS app version 10.13 or later
* POS UI extensions API version 2025-10 or later
* Shopify Payments enabled

Merchants can sell subscriptions through Shopify Point of Sale (POS). This enables customers to purchase subscription products in-store with the same subscription experience they have online.

### POS limitations

The following limitations apply to subscriptions on Shopify POS:

* Managing existing selling plan contracts must be done through the online store. You can't manage contracts directly on POS.
* [Ship and carry out orders](https://help.shopify.com/en/manual/sell-in-person/shopify-pos/order-management/ship-and-carry-out) aren't supported with subscriptions on POS.
* [Split payment capabilities](https://help.shopify.com/en/manual/sell-in-person/shopify-pos/payment-management/multiple-partial-payments) aren't supported with subscriptions on POS.
* Shipping selling plans outside of the [shipping zone](https://help.shopify.com/en/manual/fulfillment/setup/shipping-rates/shipping-zones) isn't supported because custom rates can't be applied when calculating recurring shipping rates.
* Subscriptions on POS require Shopify Payments. POS stores that don't use Shopify Payments can't sell subscriptions.
* Subscription-only products are not supported on POS.

### Building subscription apps for POS

To support subscriptions on POS, subscription apps need to build a [POS UI extension](https://shopify.dev/docs/api/pos-ui-extensions) that uses the Cart API to add selling plans to products.

The POS UI extensions API version 2025-10 introduces new methods for managing selling plans:

* [`addLineItemSellingPlan`](https://shopify.dev/docs/api/pos-ui-extensions/2025-10/apis/cart-api#cartapi-propertydetail-addlineitemsellingplan): Adds a selling plan to a line item in the cart
* [`removeLineItemSellingPlan`](https://shopify.dev/docs/api/pos-ui-extensions/2025-10/apis/cart-api#cartapi-propertydetail-removelineitemsellingplan): Removes a selling plan from a line item

The `LineItem` interface also includes new fields to support selling plans:

* `requiresSellingPlan`: Indicates if a product must have a selling plan
* `hasSellingPlanGroups`: Indicates if a product has available selling plans
* `sellingPlan`: The currently applied selling plan

**Important:**

Attempting to use selling plan APIs in POS UI extensions versions earlier than 2025-10, or on POS app versions earlier than 10.13, results in blocked checkouts. Ensure your system meets the version requirements.

For more information, refer to the [POS UI extensions reference](https://shopify.dev/docs/api/pos-ui-extensions).

***

## Subscriptions on draft orders

### Draft order support

**Requirements:**

* GraphQL Admin API version 2027-01 or later
* The `write_draft_orders` access scope

Merchants can add subscription products to draft orders in the Shopify admin and send the invoice to the customer. Apps can do the same with the GraphQL Admin API. When the customer pays the invoice at checkout, Shopify creates the order and the subscription contract.

### Draft order limitations

* Draft orders that have selling plans can't be completed with [`draftOrderComplete`](https://shopify.dev/docs/api/admin-graphql/2027-01/mutations/draftOrderComplete). The customer completes the draft order by paying the invoice at checkout.
* Draft orders support only recurring subscription selling plans. Fixed-billing selling plans, such as pre-order and try before you buy (TBYB) plans, aren't supported.
* B2B draft orders don't support selling plans.
* Custom line items can't have a selling plan.
* Line items that have a selling plan can't use [`priceOverride`](https://shopify.dev/docs/api/admin-graphql/2027-01/input-objects/DraftOrderLineItemInput#fields-priceOverride) or [`generatePriceOverride`](https://shopify.dev/docs/api/admin-graphql/2027-01/input-objects/DraftOrderLineItemInput#fields-generatePriceOverride).

### Building subscription apps for draft orders

To add a selling plan to a draft order, set [`sellingPlanId`](https://shopify.dev/docs/api/admin-graphql/2027-01/input-objects/DraftOrderLineItemInput#fields-sellingPlanId) on [`DraftOrderLineItemInput`](https://shopify.dev/docs/api/admin-graphql/2027-01/input-objects/DraftOrderLineItemInput) for a variant line item in the [`draftOrderCreate`](https://shopify.dev/docs/api/admin-graphql/2027-01/mutations/draftOrderCreate), [`draftOrderUpdate`](https://shopify.dev/docs/api/admin-graphql/2027-01/mutations/draftOrderUpdate), or [`draftOrderCalculate`](https://shopify.dev/docs/api/admin-graphql/2027-01/mutations/draftOrderCalculate) mutation.

To read the applied selling plan, query `sellingPlanApplication` on [`DraftOrderLineItem`](https://shopify.dev/docs/api/admin-graphql/2027-01/objects/DraftOrderLineItem#field-DraftOrderLineItem.fields.sellingPlanApplication) or [`CalculatedDraftOrderLineItem`](https://shopify.dev/docs/api/admin-graphql/2027-01/objects/CalculatedDraftOrderLineItem#field-CalculatedDraftOrderLineItem.fields.sellingPlanApplication). The value is a snapshot from the last time the draft order was saved or calculated. At checkout, Shopify uses the selling plan's current terms, so the price that the customer pays might differ from the snapshot.

To collect payment, share the draft order's [`invoiceUrl`](https://shopify.dev/docs/api/admin-graphql/2027-01/objects/DraftOrder#field-DraftOrder.fields.invoiceUrl) with the customer, or send the invoice with the [`draftOrderInvoiceSend`](https://shopify.dev/docs/api/admin-graphql/2027-01/mutations/draftOrderInvoiceSend) mutation.

The [subscription contract](https://shopify.dev/docs/apps/build/purchase-options/subscriptions/contracts) belongs to the app that owns the selling plan group, even if the merchant or a different app created the draft order. Only that app receives the [`subscription_contracts/create`](https://shopify.dev/docs/api/webhooks?reference=toml#list-of-topics-subscription_contracts/create) webhook.

***

## UX guidelines

For information on UX guidelines, refer to the [Subscription UX guidelines](https://shopify.dev/docs/storefronts/themes/pricing-payments/subscriptions/subscription-ux-guidelines).

***

## Next steps

* Learn about the different methods of [authenticating and authorizing apps](https://shopify.dev/docs/apps/build/authentication-authorization) with Shopify's platform.

* Use [Events and webhooks](https://shopify.dev/docs/apps/build/events-webhooks) to stay in sync with Shopify or execute code after a specific event occurs in a shop.

* Learn how to use [metafields](https://shopify.dev/docs/apps/build/custom-data/metafields) to share additional information about Shopify resources with your app.

* Learn about the [structure](https://shopify.dev/docs/apps/build/cli-for-apps/app-structure) of an app built with Shopify CLI.

* Refer to the [Shopify Partners Blog](https://www.shopify.com/ca/partners/blog/shopify-subscription-apis) for more information about why we built this feature and how to get started.

***
