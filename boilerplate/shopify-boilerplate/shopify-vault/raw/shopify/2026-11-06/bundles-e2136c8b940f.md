---
title: About product bundles
description: Get familiar with how bundles work and learn how to get started.
source_url:
  html: 'https://shopify.dev/docs/apps/build/product-merchandising/bundles'
  md: 'https://shopify.dev/docs/apps/build/product-merchandising/bundles.md'
---

# About product bundles

Product bundles are used by merchants to group products together and sell them as a single unit. This critical merchandising strategy helps merchants to increase average order value, decrease marketing and distribution costs, and reduce inventory waste.

***

## How it works

Shopify offers different methods to merchandise bundles of products and includes product and cart APIs to support a wide range of bundle use cases. The product bundles methods extend the existing product and variant model.

![An example of a bundle in checkout. A hair and skin bundle product enables the customer to purchase shampoo, conditioner, and moisturizer in a bundle at a discounted price.](https://shopify.dev/assets/assets/images/apps/bundles/checkout-xTIryTRr.png)

### Bundle options

The following bundle options are available:

* **Fixed bundles**: Shopify’s default implementation to support basic bundle use cases across Shopify’s ecosystem. These include Standard bundles and Multipack bundles that fit within Shopify’s variant limits.
* **Customized bundles**: Used for more complex use cases, particularly when offering more choices to customers, or modelling a more complex composition of products, such as Mix-and-match bundles.

Using these options, merchants can create and manage bundles from their product page without leaving their Shopify admin.

***

## Where you can build

Bundle apps extend multiple Shopify surfaces. Choose where you want to add functionality:

[Checkout\
\
](https://shopify.dev/docs/apps/build/checkout)

[Use Shopify Functions to group products into bundles in the customer's cart and at checkout.](https://shopify.dev/docs/apps/build/checkout)

[Admin\
\
](https://shopify.dev/docs/apps/build/admin)

[Let merchants configure bundles directly on the product details page with product configuration extensions.](https://shopify.dev/docs/apps/build/admin)

[Online store\
\
](https://shopify.dev/docs/apps/build/online-store)

[Display bundle selection on product detail pages with theme app blocks.](https://shopify.dev/docs/apps/build/online-store)

***

## Lifecycle of a bundle

The following table describes the journey and responsibilities of a bundle app:

| Area | App responsibilities | Shopify responsibilities |
| - | - | - |
| Admin - Configuration | 1. In the Shopify admin, merchant creates a product.
2. In the app, merchant configures bundles for each variant and option.
3. On save, merchant returns to the Shopify admin product page to continue product setup.
4. On the product details and product variant details pages in the Shopify admin, an app-powered UI extension summarizes bundle information and links to the related bundle management page within the app.
5. For variant updates, merchant returns to the app to configure bundles. | Not applicable. |
| Storefront | Storefronts that use the online store channel:- Customized bundle paired with theme app block to select bundle components on product details page.
- Apps have flexibility to build product selection.
- Fixed bundles work on existing product pages, without theme changes.
- Cart page shows bundle parent, with the option to return bundle components using [`item_components`](https://shopify.dev/docs/api/liquid/objects/line_item#line_item-item_components).Custom storefronts:- Storefront API supports fixed and customized bundles across the APIs. | Not applicable. |
| Checkout | Not applicable. | Checkout lines present bundle products as a group of lines. |
| Orders | Partner fulfillment apps have access to bundle information. | Order lines return bundle components, with a reference to the bundle parent. |

***

## Limitations

The following limitations apply to bundle apps.

### Store configurations

Some store configurations and customizations, such as with specific apps, make the store incompatible with bundles:

* Bundles can be sold through the [Online Store](https://help.shopify.com/en/manual/online-store), [Shop](https://help.shopify.com/en/manual/online-sales-channels/shop), and [Shopify POS](https://help.shopify.com/en/manual/sell-in-person) sales channels. You can also sell bundles on [custom storefronts](https://help.shopify.com/en/manual/custom-storefronts) by [enabling bundle publishing](https://shopify.dev/docs/apps/build/product-merchandising/bundles/turn-on-publishing).
* Bundles can't be sold with [selling plans](https://shopify.dev/docs/apps/build/purchase-options/subscriptions/selling-plans), such as subscriptions, pre-orders, and try-before-you-buy.

### Store eligibility

You can use the [`BundlesFeature`](https://shopify.dev/docs/api/admin-graphql/latest/objects/BundlesFeature) GraphQL object to determine whether a store is [eligible for bundles](https://help.shopify.com/manual/products/bundles#eligibility-requirements). If the store isn't eligible for bundles, then Shopify prevents you from publishing bundled products to sales channels.

If you add [customized bundles](https://shopify.dev/docs/apps/build/product-merchandising/bundles/add-customized-bundle-function) using the [Cart Transform Function API](https://shopify.dev/docs/api/functions/reference/cart-transform), and the parent variant can't be purchased without components, then you must mark the parent bundles with the [`requiresComponents`](https://shopify.dev/docs/api/admin-graphql/latest/objects/ProductVariant#field-productvariant-requiresComponents) attribute to `true`.

***

## Next steps

* Learn how to [get started with bundles](https://shopify.dev/docs/apps/build/product-merchandising/bundles/start-building).

***
