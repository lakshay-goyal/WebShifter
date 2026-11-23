---
title: About delivery and shipping functions
description: Discover the different ways you can customize delivery options and methods.
source_url:
  html: 'https://shopify.dev/docs/apps/build/checkout/delivery-shipping'
  md: 'https://shopify.dev/docs/apps/build/checkout/delivery-shipping.md'
api_type: functions
---

# About delivery and shipping functions

**Plus:**

[Checkout UI extensions](https://shopify.dev/docs/api/checkout-ui-extensions) that render on the information and shipping and payment steps in checkout are available only to stores on a [Shopify Plus](https://www.shopify.com/plus) plan.

Merchants might want to hide, reorder, and rename the delivery options that are available to buyers during checkout. They might also want to offer several different delivery methods in Shopify checkout such as shipping, local pickup, and pickup points.

This guide introduces ways to customize delivery options and methods with Shopify Functions and checkout UI extensions.

***

## How it works

Delivery options are the different ways that customers can choose to have their orders shipped. Some examples of delivery options might include express shipping or standard shipping.

Delivery methods are ways that merchants can fulfill orders from their online stores. Methods include shipping to an address, local pickup, and shipping to a pickup point, all of which are natively supported by Shopify checkout.

Customers can choose different delivery methods for different groups of items in the same checkout. After checkout creates the order, Shopify represents those groups as fulfillment orders.

Shopify caches delivery options during checkout and can reuse results from some delivery functions instead of running them again. Learn more about [delivery option caching](https://shopify.dev/docs/apps/build/checkout/delivery-shipping/delivery-option-caching).

**Note:**

Checkouts and orders can include multiple delivery methods, such as shipping and pickup in the same order. When your app uses delivery or fulfillment data, iterate over all delivery groups or fulfillment orders to determine the delivery method for each one. Don't assume one method for the order. For more information, refer to [split carts in checkout](https://shopify.dev/docs/apps/build/orders-fulfillment/split-carts).

You can customize delivery options and methods in Shopify checkout in the following ways:

* Hide, reorder, and rename [delivery options](#delivery-options)

* Add functionality or content to different kinds of [delivery methods](#delivery-methods):

  * [Shipping](#shipping)
  * [Local pickup](#local-pickup)
  * [Pick-up points](#pickup-points)

***

## Delivery options

You can use [Shopify Functions](https://shopify.dev/docs/apps/build/functions) to hide, reorder, and rename the delivery options that are available to customers during checkout. You can learn how to use Functions to rename a delivery option offered to customers at checkout, based on the shipping destination, in the following tutorial:

[Rename a delivery option\
\
](https://shopify.dev/docs/apps/build/checkout/delivery-shipping/delivery-options/build-function)

[Use Shopify Functions to rename a delivery option offered to customers at checkout.](https://shopify.dev/docs/apps/build/checkout/delivery-shipping/delivery-options/build-function)

***

## Delivery methods

**Plus:**

[Checkout UI extensions](https://shopify.dev/docs/api/checkout-ui-extensions) that render on the information and shipping and payment steps in checkout are available only to stores on a [Shopify Plus](https://www.shopify.com/plus) plan.

You use [checkout UI extensions](https://shopify.dev/docs/api/checkout-ui-extensions) and [Shopify Functions](https://shopify.dev/docs/apps/build/functions) to add functionality or content to a delivery method. You can consult the following tutorials to get started with building and customizing delivery methods:

[Build a date picker\
\
](https://shopify.dev/docs/apps/build/checkout/delivery-shipping/delivery-methods/date-picker)

[Use checkout UI extensions to collect a delivery date for a specific shipping rate.](https://shopify.dev/docs/apps/build/checkout/delivery-shipping/delivery-methods/date-picker)

[Create local pick up charges\
\
](https://shopify.dev/docs/apps/build/checkout/delivery-shipping/delivery-methods/create-local-pickup-charges-function)

[Use Shopify Functions to create charges for local pickup options.](https://shopify.dev/docs/apps/build/checkout/delivery-shipping/delivery-methods/create-local-pickup-charges-function)

[Generate pickup point options\
\
](https://shopify.dev/docs/apps/build/checkout/delivery-shipping/delivery-methods/generate-pickup-points)

[Use Shopify Functions to generate pickup point options for customers.](https://shopify.dev/docs/apps/build/checkout/delivery-shipping/delivery-methods/generate-pickup-points)

### Targets

There are static targets located for all native delivery methods including shipping, local pickup, and pickup points. If multiple delivery methods are available, then customers are shown all options at checkout.

The following example shows a custom field that collects delivery instructions and renders at the [purchase.checkout.shipping-option-item.render-after](https://shopify.dev/docs/api/checkout-ui-extensions/latest/targets) targets:



Each delivery method has its own unique content and targets. These targets can be aware of the available and selected delivery options. Some use cases for targets include collecting additional information from customers or to display specific delivery and shipping information depending on the selected rate.

![Selection of a delivery method](https://shopify.dev/assets/assets/images/apps/checkout/delivery-shipping/enhance-delivery-methods/how-it-works-DQiHhG59.png)

### Shipping

Shipping methods can include the carrier information, expected delivery time, rate names, and costs. Local delivery also displays here. To learn about the targets that are placed in shipping methods, refer to [Checkout locations](https://shopify.dev/docs/api/checkout-ui-extensions/latest/targets).

![Selection of a shipping option](https://shopify.dev/assets/assets/images/apps/checkout/delivery-shipping/enhance-delivery-methods/shipping-63XKG8vd.png)

### Local pickup

Local pickup displays a list of store locations where a customer can choose to pick up their order. To learn about where you can extend local pickup, refer to [supported locations](https://shopify.dev/docs/api/checkout-ui-extensions/latest/targets).

![Selection of a pickup location option](https://shopify.dev/assets/assets/images/apps/checkout/delivery-shipping/enhance-delivery-methods/local-pickup-DXEeR9xa.png)

### Pickup points

**Early access:**

Pickup points are currently only available for [specific stores](https://help.shopify.com/en/manual/shipping/shopify-shipping/pickup-points) that have eligible fulfillment locations and use eligible Shopify Shipping carriers.

**Plus:**

Pickup points are only available to custom apps installed on either [development stores](https://shopify.dev/docs/apps/build/stores/development-stores) or stores on the [Shopify Plus plan](https://help.shopify.com/manual/intro-to-shopify/pricing-plans/plans-features/shopify-plus-plan). Public apps in the Shopify App Store and custom apps built for stores on non-Plus plans aren't eligible to build for pickup points.

A pickup point is a third-party location where customers can have their orders shipped, instead of to their address. Common locations are post offices, relay points, or pickup lockers. Pickup points are often a more secure, flexible, and cheaper delivery option for many customers around the world.

Pickup point options display to merchants in the Shopify admin and to customers at checkout. Merchants must [activate pickup points](https://shopify.dev/docs/apps/build/checkout/delivery-shipping/delivery-methods/generate-pickup-points#step-3-set-up-shipping-to-pickup-points) in the Shopify admin.

During checkout, customers can choose the delivery method to ship to a pickup point, search for available locations, and then select a location where they want their order delivered. The locations work in partnership with different shipping providers.

![Selecting a pickup point from a list of options at checkout.](https://shopify.dev/assets/assets/images/apps/checkout/delivery-shipping/enhance-delivery-methods/pickup-points-BWCQD3uN.png)

Selected pickup points are automatically linked to orders, which can be viewed on the order in the Shopify admin and [accessed through the GraphQL Admin API](https://shopify.dev/docs/apps/build/checkout/delivery-shipping/delivery-methods/generate-pickup-points#step-6-retrieve-the-pickup-point-from-an-order).

A pickup point order can be edited in the Shopify admin. Merchants can [change the selected pickup point delivery option of an order](https://shopify.dev/docs/apps/build/checkout/delivery-shipping/delivery-methods/generate-pickup-points#step-7-optional-edit-the-selected-pickup-point) by providing a new address, which will return a list of pickup points from installed functions.

![Editing a pickup point order in the Shopify admin.](https://shopify.dev/assets/assets/images/apps/checkout/delivery-shipping/enhance-delivery-methods/pickup-points-order-edit-DPVgwRsc.png)

***

## Developer tools and resources

Explore the following developer tools and resources to get familiar with using checkout UI extensions and building delivery customizations:

[Delivery Customization API reference\
\
](https://shopify.dev/docs/api/functions/reference/delivery-customization)

[Consult the GraphQL reference for the Delivery Customization API.](https://shopify.dev/docs/api/functions/reference/delivery-customization)

[Split carts in checkout\
\
](https://shopify.dev/docs/apps/build/orders-fulfillment/split-carts)

[Learn how Shopify represents orders that split across multiple shipments or delivery methods.](https://shopify.dev/docs/apps/build/orders-fulfillment/split-carts)

[Pickup Point Delivery Option Generator API reference\
\
](https://shopify.dev/docs/api/functions/reference/pickup-point-delivery-option-generator)

[Consult the GraphQL reference for the Pickup Point Delivery Option Generator API.](https://shopify.dev/docs/api/functions/reference/pickup-point-delivery-option-generator)

[Example pickup point delivery option generator\
\
](https://github.com/Shopify/function-examples/tree/main/order-routing/rust/pickup-point-delivery-option-generators/default)

[Review the example function that Shopify CLI generates and learn how it works.](https://github.com/Shopify/function-examples/tree/main/order-routing/rust/pickup-point-delivery-option-generators/default)

[Checkout UI extensions API reference\
\
](https://shopify.dev/docs/api/checkout-ui-extensions/latest/apis)

[Consult the API reference for checkout UI targets and their respective types.](https://shopify.dev/docs/api/checkout-ui-extensions/latest/apis)

[Web components for checkout UI extensions\
\
](https://shopify.dev/docs/api/checkout-ui-extensions/latest/web-components)

[Learn about the components that are available in checkout UI extensions.](https://shopify.dev/docs/api/checkout-ui-extensions/latest/web-components)

[Checkout extension configuration\
\
](https://shopify.dev/docs/api/checkout-ui-extensions/latest#configuration)

[Learn about the properties you can configure in your checkout UI extension.](https://shopify.dev/docs/api/checkout-ui-extensions/latest#configuration)

***
