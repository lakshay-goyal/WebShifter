---
title: About Shopify Markets
description: >-
  Learn how merchants can localize their stores for international markets, how
  your apps can access localized data to be consistent with the merchant’s
  configuration, and how you can use Shopify Markets to build powerful tools for
  merchants selling internationally.
source_url:
  html: 'https://shopify.dev/docs/apps/build/markets'
  md: 'https://shopify.dev/docs/apps/build/markets.md'
---

# About Shopify Markets

**Note:**

Markets are no longer defined by geography alone. A market is defined by the conditions that qualify a buyer for it. Markets can be nested, and a market inherits customizations from its parents. Refer to the [Markets API](https://shopify.dev/docs/apps/build/markets/overview) for the conditions and market types that are currently supported.

Shopify helps merchants expand their business to a global audience, sell to multiple countries, and scale internationally. With Shopify Markets, you can configure multiple languages, international pricing, market-specific domains and subfolders, and more. By creating localized shopping experiences, merchants can better expand their business internationally.

**Note:**

Unless otherwise stated, the concepts and examples in this guide apply equally to stores using Shopify Markets, [Managed Markets](https://help.shopify.com/en/manual/markets/markets-pro), and [Global-E's native integration](https://www.global-e.com/) that works with Shopify's checkout.

***

## How it works

In Shopify, a market is a group of buyers that a merchant targets with a specific buying experience. Each market is defined by [conditions](https://shopify.dev/docs/apps/build/markets/overview#market-conditions) that determine which buyers match it. Conditions can match a buyer on signals such as where they're located, the retail location they're shopping at, or the company location they're buying for. Refer to [market types](https://shopify.dev/docs/apps/build/markets/market-types) for the types available today. For markets scoped to sales channels, refer to [Channel markets](#channel-markets).

A merchant can configure a different buyer experience for each market depending on their needs. A buyer can match more than one market at a time. Shopify ranks the markets a buyer matches from most specific to least specific and applies the most specific match. For example, if a merchant nests a Canada market under a North America market, then a buyer in Canada matches both, and the Canada market wins. If no market a buyer matches defines a customization, then Shopify falls back to the store's default settings. How a market inherits a customization depends on the customization type. Some customizations are overridden when the child market defines its own, and others, such as catalogs and web presences, are added to the child market alongside the inherited ones. Learn how markets are ranked and how inheritance works in [market inheritance](https://shopify.dev/docs/apps/build/markets/market-inheritance). If your app helps a merchant sell, then you might need to reference their market configuration to know where they sell and what buyer experiences they've configured.

**Caution:**

Market IDs and handles aren't stable identifiers for targeting buyers. Because a buyer can match both a parent market and a child market, the value returned by deprecated single-market endpoints changes as merchants add markets. If your app uses those deprecated single-market endpoints to target buyers by region, then [migrate to country-based targeting](https://shopify.dev/docs/apps/build/markets/target-buyers-by-country).

When you're building experiences for customers, don't expose the merchant's internal market names or groupings. Merchants group buyers into markets based on their needs, and visitors to a store shouldn't be asked to interpret those groupings. In the geographic case, they shouldn't have to guess whether a particular merchant considers Germany to be "Western Europe" or "Central Europe." When you show or ask for location, use the actual countries or regions that a merchant sells to, not the merchant's market names.

### Examples

* Explore an example of [how to query for a merchant's markets configuration with the Admin API](https://shopify.dev/docs/api/admin-graphql/latest/queries/markets#examples-Get_the_first_three_markets).
* Check out an example of [how to load a store's supported countries and languages using the Storefront API](https://shopify.dev/docs/api/storefront/latest/queries/localization#examples-Load_the_countries_a_shop_sells_to_and_the_supported_languages_for_each).
* Learn about [the localization data available in Liquid](https://shopify.dev/docs/api/liquid/objects/localization).

### Determining which localized experience is best for a visitor

If you have multiple localized versions of a single store, then you should make sure that each visitor interacts with the optimal version of the store. Depending on the merchant's store configuration, search engines might be able to pre-localize visitors, and Shopify might automatically redirect visitors. However, it's still possible for a visitor to be browsing in a context for a market that they aren't actually located in.

Learn how to [detect a visitor's optimal localized experience and help them access it](https://shopify.dev/docs/storefronts/themes/markets/localization-discovery).

***

## Local web presences

For SEO purposes, and to localize marketing efforts, merchants often configure dynamic URLs for their international markets. Shopify Markets makes this automatic for merchants using Liquid storefronts. Developers of custom storefronts are encouraged to follow similar patterns.

Localized web presences for a specific market can take the form of different domains, subdomains, or subfolders. For example, if a store sells in the United States on `example.com`, then when a Canadian market is created, the merchant can enable a Canadian subfolder at `example.com/en-ca`. Alternatively, the merchant could choose to configure a Canadian subdomain at `ca.example.com` or purchase a ccTLD `example.ca`.

When a merchant translates their storefront, they need a language-specific subfolder for each alternative language. This configuration is automatic for Liquid storefronts. If the same example merchant enables French translations for their United States and Canadian markets, then they'll get a new URL for each market. The French version of their United States market will be at `example.com/fr`, and the French version for Canada will be at `example.com/fr-ca`, `ca.example.com/fr`, or `example.ca/fr` depending on the merchant's configuration for the Canadian market.

**Caution:**

Given these possible dynamic changes in URL structure, avoid hardcoding URL when integrating or linking to the online store. If you've hardcoded a URL like `/cart` in a link or Ajax request, then visitors browsing in another language or market context will be forced back to the domain defaults. This means they might see the wrong language or currency.

### Examples

* Learn about [how to generate dynamic, locale-aware URLs in theme app extensions and script tags](https://shopify.dev/docs/storefronts/themes/markets/multiple-currencies-languages#locale-aware-urls).
* Refer to an example of [how to use the Admin API to access the root URLs for a shop's market web presences](https://shopify.dev/docs/api/admin-graphql/latest/queries/markets#examples-Get_market_web_presences_and_their_root_URLs).

***

## International pricing

When selling internationally, localized pricing is essential. Automatic conversion with price rounding might be the perfect balance between effort and reward for many merchants, but some merchants need more control. To account for costs or competitive positioning, merchants can adjust product prices in specific international markets up or down by a percentage. Marketing needs or agreements with partners might require merchants to set a fixed, local-currency price for a given product.

**Note:**

When reading product prices from Shopify, don't try to compute an international market's price from the base variant prices. Instead, you should load each international market's prices explicitly, treating Shopify as the source of truth.

### Examples

* Explore an example of [how to query for local prices using the Storefront API](https://shopify.dev/docs/api/storefront/latest/queries/product#examples-Retrieve_local_prices_for_a_product).
* Refer to example of [how to use the Admin API to preview contextual prices for a product](https://shopify.dev/docs/api/admin-graphql/latest/queries/product#examples-Get_the_price_range_for_a_product_for_buyers_from_Canada) or [a specific variant](https://shopify.dev/docs/api/admin-graphql/latest/queries/productVariant#examples-Get_the_price_for_a_product_variant_for_buyers_from_Canada).
* Learn how to use locale-aware URLs and [automatically get correct prices in Liquid](https://shopify.dev/docs/storefronts/themes/markets/multiple-currencies-languages#locale-aware-urls) and the [Ajax API](https://shopify.dev/docs/api/ajax/reference/product#get-locale-products-product-handle-js).

### Configuring international prices

There are a number of strategies that you can use to configure a market's international pricing. Automatic conversion can be configured by [updating a market's currency settings](https://shopify.dev/docs/api/admin-graphql/latest/mutations/marketUpdate). If automatic conversion is insufficient, then you can [build a catalog](https://shopify.dev/docs/apps/build/markets/build-catalog) for the market. To configure custom prices, associate a price list with a [catalog](https://shopify.dev/docs/apps/build/markets/catalogs) that's assigned to the market. The catalog's price list can adjust prices by a percentage or set fixed prices for individual variants.

### Currencies and foreign exchange

When a merchant's payment gateway supports selling in local currencies, it is often a merchant's first step in localizing their shop for international customers. When integrating with a store using Markets, expect to deal with money values in various presentment currencies.

The following concepts in Shopify's APIs are important to understand when working with multi-currency orders:

| Concept | Description |
| - | - |
| Presentment currency | The presentment currency is what store visitors see in checkout, what they agree to pay, and how their payment method is charged. These values are the source of truth. Presentment currency values are also displayed to the merchant as their source of truth on the order details page. Refunds and order edits are always based on the presentment currency. [Shopify Functions](https://shopify.dev/docs/apps/build/functions) are also provided monetary input values in the presentment currency. |
| Shop currency | The shop currency is the merchant's common reference for their business on Shopify. If an order is placed in a different presentment currency, then shop currency values are back-converted from presentment values using the live exchange rate. These values power the merchant's [Analytics](https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports) in the Shopify admin. Since the values are converted, intermediate shop currency values might not sum perfectly to totals, and shop currency values of corresponding transactions performed at different times (such as [captures](https://shopify.dev/docs/api/admin-graphql/latest/mutations/orderCapture) and [refunds](https://shopify.dev/docs/api/admin-graphql/latest/mutations/refundCreate)) might not match. |
| Settlement currency | The settlement currency is the currency of the merchant's payout. It might equal the shop currency or the presentment currency, but it's not guaranteed. These values are the most appropriate for accounting purposes. When a merchant is not using [Shopify Payments](https://help.shopify.com/en/manual/payments/shopify-payments), settlement currency values must be fetched and reconciled directly from their payment gateways. |

***

## Channel markets

A channel market is a market that's scoped to a [sales channel connection](https://shopify.dev/docs/apps/build/sales-channels/channel-connections). Merchants use channel markets when they want channel-specific product availability, pricing, or currency for the channel's [product feed](https://shopify.dev/docs/apps/build/sales-channels/contextual-product-feeds). Merchants can't configure web presence, domains, or discounts for channel markets.

***

## Market catalogs

Whether for strategic or logistical reasons, sometimes merchants don't want to sell all of their products in every market. With Shopify Markets, you can restrict specific products from sale in a specific market. Products that are excluded from a market's catalog are hidden from storefronts, omitted from search results, and blocked from being added to cart when a visitor is browsing in that market's context. If a customer is browsing in the wrong context, then the restricted product is removed from their cart when they change their shipping address in checkout. A market [inherits catalogs](https://shopify.dev/docs/apps/build/markets/market-inheritance) from its parent markets, and inherited catalogs are added to the market rather than replaced.

In buyer-facing contexts, a product which is excluded from a market's catalog will behave just like it was archived or deleted when accessed from that market's perspective. It will be omitted from lists and not found when queried by handle or ID.

### Examples

* Refer to an example of [how to use the Storefront API to query for products published in a certain context](https://shopify.dev/docs/api/storefront/unstable/queries/product#examples-Load_products_which_are_published_in_a_given_context).
* Learn how to restrict products from sale in a market by [unpublishing it from that market's catalog](https://shopify.dev/docs/apps/build/markets/build-catalog).
* Explore an example of [how to use the Admin API to query whether a product is published in a given country](https://shopify.dev/docs/api/admin-graphql/latest/queries/product?example=query-whether-a-product-is-published-in-a-given-country).

***

## Translations and localized content

Translation of store content is a major contributor to successfully selling in an international market, and in some parts of the world it's essential to reach the domestic market as well. You can assign an alternate language to one or more of a store's markets, and translations in that language are shared across all those markets. A merchant can also localize their store's content for a specific combination of market and language. For example, a merchant selling a product titled "Wool sweater" in English might translate it to French as "Pull en laine," and then localize it for their Canada market as "Chandail en laine."

### Building an experience for customers

When building experiences for a merchant's customers, you should always query for and display the right content for the customer's language and country context. Shopify uses a defined fallback order when loading localized content. Consider a United States store with English as its primary language, which also sells in Belgium in French and Dutch. French is the default language for the shop's Belgian market. When loading content for a customer browsing in a Dutch Belgian context, Shopify follows the following fallback order:

1. Dutch (Belgium)
2. Base Dutch
3. French (Belgium)
4. Base French
5. Base English (shop primary)

Shopify's buyer-facing APIs, including Liquid and the Storefront API, handle this fallback automatically.

#### Examples

* Learn how to [load localized content with the Storefront API](https://shopify.dev/docs/api/storefront/latest/queries/product#examples-Load_translated_and_localized_content_for_a_product).
* Learn how to use locale-aware URLs and [automatically get localized content in Liquid](https://shopify.dev/docs/storefronts/themes/markets/multiple-currencies-languages#locale-aware-urls) and the [Ajax API](https://shopify.dev/docs/api/ajax/reference/product#get-locale-products-product-handle-js).

### Building an experience for merchants

To better serve merchants around the world, you should [internationalize the user interface of a merchant-oriented app](https://shopify.dev/docs/apps/build/localize-your-app). However, merchant-oriented tools should typically identify a store's resources by their untranslated base attributes. For example, it might be confusing to a merchant if product titles in an inventory management app were shown in different languages based on their staff member's language preferences.

If your app helps a merchant build an experience for shoppers, then you should show localized and translated store data in previews, as applicable. If a merchant can use your app to create buyer-facing content, then consider making that content translatable. If you're storing the content in Shopify as metafields, for example, then your content will be translatable using the GraphQL Admin API. If not, you'll have to implement your own translation system.

#### Examples

* Refer to an example of [how to load translations and localizations with the Admin API](https://shopify.dev/docs/api/admin-graphql/latest/queries/product#examples-Loading_translations_and_localizations_of_a_product_s_title_and_description) to power a merchant-facing preview of a shopper's experience.
* Learn about [how to save translations of merchant-provided content](https://shopify.dev/docs/apps/build/markets/manage-translated-content).

***

## Locally required order data

Some countries require additional information on international orders which must be collected from customers. If your app creates draft orders or orders with shipping addresses in these countries, then you might need to add the locally required data as "localized extensions" to the order. However, if your app helps merchants fulfill international orders, then you might need to [read the locally required data collected in checkout](https://shopify.dev/docs/apps/build/markets/add-locally-required-order-data).

***

## Developer tools and resources

Explore the following developer tools and resources to learn more about Shopify Markets.

[Markets API\
\
](https://shopify.dev/docs/apps/build/markets/overview)

[Create markets with conditions and customizations using the GraphQL Admin API.](https://shopify.dev/docs/apps/build/markets/overview)

[GraphQL Admin API\
\
](https://shopify.dev/docs/api/admin-graphql/latest/objects/Market)

[Consult the GraphQL Admin API reference to learn more about the `Market` object.](https://shopify.dev/docs/api/admin-graphql/latest/objects/Market)

[Building for Markets with the Storefront API\
\
](https://shopify.dev/docs/storefronts/headless/building-with-the-storefront-api/markets)

[Learn how to build localized customer experiences with the Storefront API and Shopify Markets.](https://shopify.dev/docs/storefronts/headless/building-with-the-storefront-api/markets)

[User manual for Shopify Markets\
\
](https://help.shopify.com/en/manual/markets)

[Learn more about how merchants use Shopify Markets to sell internationally.](https://help.shopify.com/en/manual/markets)

***
