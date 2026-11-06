---
title: Customer Privacy API
description: >-
  Learn how to make calls to the customer privacy API and how to interpret its
  responses.
source_url:
  html: 'https://shopify.dev/docs/api/customer-privacy'
  md: 'https://shopify.dev/docs/api/customer-privacy.md'
---

# Customer Privacy API

The Customer Privacy API is a browser-based, JavaScript API that you can use to [verify data processing permissions](#check-data-processing-permissions) or [build a cookie consent banner](#collect-and-register-consent).

This API is used to apply consent decisions to Shopify-managed surfaces, like [pixels](https://help.shopify.com/manual/promoting-marketing/pixels/overview), [audiences](https://help.shopify.com/manual/promoting-marketing/shopify-audiences), and [checkout](https://help.shopify.com/manual/checkout-settings).

**Note:**

Mobile app developers using Checkout Kit should see [privacy compliance guide](https://shopify.dev/docs/storefronts/mobile/checkout-kit/privacy-compliance) to learn how to pass visitor consent through the Storefront API's `@inContext` directive.

Refer to the [full list of cookies](https://www.shopify.com/legal/cookies) that Shopify uses.

***

## What you'll learn

Check what processing is allowed

* [Using API calls](#call-the-api)
* [Using an event listener](#use-an-event-listener)

To build a cookie banner

* [Load the Customer Privacy API](#loading-the-customer-privacy-api)
* [Collect and set consent](#collect-and-register-consent)
* [Custom storefront installation](#installation-on-a-custom-storefront)
* [Control the cookie banner](#cookie-banner-api)

***

## Loading the Customer Privacy API

To use the Customer Privacy API, you must load it using `loadFeatures` as follows:

```javascript
window.Shopify.loadFeatures(
 [
   {
     name: 'consent-tracking-api',
     version: '0.2',
   },
 ],
 error => {
   if (error) {
     // Rescue error
   }
   // If error is false, the API has loaded and ready to use!
 },
);
```

The second argument to `loadFeatures` is a callback that indicates that the API has loaded. When invoked without an error, the API is globally available at `window.Shopify.customerPrivacy`.

***

## Check data processing permissions

**Caution:**

Collecting data without consent might not comply with applicable laws. Consult legal counsel to discuss the requirements that apply to your business.

To check what processing is allowed, use the `Allowed` methods. These methods combine the following factors to determine what processing is allowed:

* **The current merchant settings**: Is consent required in this region?

* **User location**: Is the customer in a region where consent is required?

* **User consent given**: Did the customer give consent for a specific purpose?

  You can check for permission by [calling the API](#call-the-api) or [with an event listener](#use-an-event-listener).

  The default permissions state depends on how merchants have [configured their privacy settings](https://help.shopify.com/manual/privacy-and-security/privacy/customer-privacy/settings/privacy-settings). For regions that are configured to require consent, non-essential purposes are not allowed by default until consent is given. For other regions, the default behavior is to allow all processing purposes.

### Call the API

The Customer Privacy API offers the following methods to check if data can be processed:

```javascript
window.Shopify.customerPrivacy.preferencesProcessingAllowed();
window.Shopify.customerPrivacy.analyticsProcessingAllowed();
window.Shopify.customerPrivacy.marketingAllowed();
window.Shopify.customerPrivacy.saleOfDataAllowed();
```

These methods return `true` / `false` if permission is given for the following:

* `preferencesProcessingAllowed`: customer preferences such as language, currency, size, and more.
* `analyticsProcessingAllowed`: customer analytics about how the storefront was used and interactions made on the storefront.
* `marketingAllowed`: Marketing, attribution and targeted advertising from the merchant.
* `saleOfDataAllowed`: Sharing data with third parties, usually for behaviorial advertising.

### Use an event listener

The Customer Privacy API publishes the document event `visitorConsentCollected` when consent changes.

```javascript
document.addEventListener("visitorConsentCollected", (event) => console.log(event.detail));
```

## Output

```javascript
{
   marketingAllowed: true,
   saleOfDataAllowed: true,
   analyticsAllowed: false,
   preferencesAllowed: true,
 }
```

Updates are published only when consent changes, not when the listener is added.

### Check customer location

You can see the detected geolocation by using the `getRegion` method. It returns a [ISO 3166-2-formatted string](https://www.iso.org/iso-3166-country-codes.html) with a two character country code, followed by an optional one to three character region code. Returns an empty string if the location can't be determined.

Examples:

* "USCA": California, USA
* "CAON": Ontario, Canada
* "IEL": Leinster, Ireland
* "GBENG": England, United Kingdom

```javascript
window.Shopify.customerPrivacy.getRegion()
```

### Retrieve a Consent ID

A customer can retrieve their consent id using the `consentId` command. This is useful to check their consent history in the merchants consent audit log.

```javascript
window.Shopify.customerPrivacy.consentId()
```

***

## Collect and register consent

**Caution:**

1. Never read/modify any Shopify cookies directly or your processing will fail when new versions are released. Instead, always use this API to manage customer privacy settings.
2. Recording customer consent should only be done on a visitor interaction (such as a visitor accepting or declining via a cookie banner), and never done automatically on behalf of the visitor.

To record customer consent, use the `setTrackingConsent` method:

```javascript
window.Shopify.customerPrivacy.setTrackingConsent(
  {
    "analytics":    true | false,
    "marketing":    true | false,
    "preferences":  true | false
  },
  () => console.log("Consent captured")
);
```

The following consent purposes are supported:

* `Preferences`: Cookies that remember customer preferences, such as country or language, to personalize visits to the website.

* `Analytics`: Cookies to understand how customers interact with the site.

* `Marketing`: Cookies to provide ads and marketing communications based on customer interests.

  See the [Shopify Cookie Policy](https://www.shopify.com/legal/cookies) for the full list of cookies used by Shopify.

  You can set one or more consent signals at once:

```javascript
// A visitor visits our shop for the first time.
// We have no consent information about them as it's their first visit
window.Shopify.customerPrivacy.currentVisitorConsent();
```

## Output

```js
{marketing: '', analytics: '', preferences: '', sale_of_data: ''}
```

```js
// The visitor is shown a banner that asks for analytics consent.
// They grant analytics consent.
window.Shopify.customerPrivacy.setTrackingConsent({"analytics": true}, () => {});


// This is now reflected in the registered consent
window.Shopify.customerPrivacy.currentVisitorConsent();
```

## Output

```js
{marketing: '', analytics: 'yes', preferences: '', sale_of_data: ''}
```

***

## Collect and register data sale / sharing opt-out

**Caution:**

Data sale / sharing opt-out should be managed in an opt-out flow started by customers, instead of an opt-in flow that activates immediately upon page load.

To record a customer's opt-out from data sale / sharing, use the `setTrackingConsent` method with the `sale_of_data` option:

```javascript
window.Shopify.customerPrivacy.setTrackingConsent(
  {
    "sale_of_data": true | false,
  },
  () => console.log("Data sale/sharing preference captured")
);
```

Data sale opt-outs should be initiated by the customer, not presented immediately with a banner. For this reason, `true` allows data sale / sharing and `false` blocks data sale / sharing when requested by a customer.

Data sale / sharing opt-out is enforced independently from consent, and caution is advised when combining them.

To opt a Customer out of server-side data sale / sharing use the [dataSaleOptOut GraphQL API](https://shopify.dev/docs/api/admin-graphql/latest/mutations/dataSaleOptOut).

The GPC signal is automatically collected and honored in regions configured for data sale opt-out and cannot be adjusted through `setTrackingConsent`.

```js
// The visitor elects to opt out of data sale/sharing.
window.Shopify.customerPrivacy.setTrackingConsent({"sale_of_data": false}, () => {});


// The `sale_of_data` opt-out is saved. The `analytics` consent isn't affected.
window.Shopify.customerPrivacy.currentVisitorConsent();
```

## Output

```js
> {marketing: '', analytics: 'yes', preferences: '', sale_of_data: 'no'}
```

### Metafields

You can save custom data to this API using the optional `metafields` argument, which is also available through [checkout UI extensions](https://shopify.dev/docs/api/checkout-ui-extensions/).

`Metafields` takes an `Array` containing an object with two keys:

1. `key`: A string containing the key used to identify this value. This value must be 25 characters or less.
2. `value`: A string containing the value. `Null` may be passed to delete the key. This value must be 100 characters or less. The `metafields` object must be less than 250 characters in total.

```javascript
// Set custom metafields
window.Shopify.customerPrivacy.setTrackingConsent({
  metafields: [
    {key: "my-custom-state-a", value: "true"},
    {key: "my-custom-state-b", value: "false"}
  ]
});


// Set consent and metafields
window.Shopify.customerPrivacy.setTrackingConsent({
  marketing: true,
  metafields: [
    {key: "my-custom-state-a", value: "true"},
    {key: "my-custom-state-b", value: "false"}
  ]
});


// Read the stored metafield value and print to the console
value = window.Shopify.customerPrivacy.getTrackingConsentMetafield("my-custom-state")
console.log(value)
```

### Custom storefronts

For custom storefronts, pass the following additional parameters to the `setTrackingConsent` method:

* `headlessStorefront`: `true`,

* `checkoutRootDomain`: Your checkout domain

* `storefrontRootDomain`: Your storefront domain

* `storefrontAccessToken`: Your Storefront API access token

  Learn more about installing the Customer Privacy API into a [custom storefront](#installation-on-a-custom-storefront).

### Check consent given

Check users' consent decisions by calling the `currentVisitorConsent` method. This returns the preferences selected by the users and doesn't include critical information like location and merchant configuration.

**Note:**

Use the [`Allowed` methods](#check-data-processing-permissions) to check what processing is allowed. They combine several factors missing from the `currentVisitorConsent` method.

```javascript
window.Shopify.customerPrivacy.currentVisitorConsent();
```

## Output

```javascript
{marketing: 'yes', analytics: 'no', preferences: 'yes', sale_of_data: ''}
```

* `'yes'` - the current visitor has actively granted consent.
* `'no'` - the current visitor has actively denied consent.
* `''` (empty string) - the current visitor has not yet granted or denied consent.

### Check if a consent banner should be displayed

To check if a cookie consent banner should be displayed to the current customer, use `shouldShowBanner`. This method indicates if the current customers is in a [region that's configured to show a cookie banner](#regions-showing-consent-banners).

**Note:**

The method doesn't indicate if consent has already been given.

```javascript
window.Shopify.customerPrivacy.shouldShowBanner();
```

## Output

```javascript
true | false
```

This is `true` if consent isn't already set and the visitor is in a [region showing consent](#regions-showing-consent-banners).

### Check if data sale opt out is available

To check if the current customer is eligible for data sale opt-out, use the `saleOfDataRegion` method. This method indicates whether the current customers is in a [region configured for data sale opt outs](#regions-showing-data-sale-opt-out).

```javascript
window.Shopify.customerPrivacy.saleOfDataRegion();
```

## Output

```javascript
true | false
```

This is `true` if the visitor is from a region that requires data sale opt-outs.

### Regions showing consent banners

When the Shopify cookie banner is enabled, it displays in the configured regions and automatically passes consent to this API.

If you're using an app to provide cookie banners, then contact the app's developer to understand where the consent banner is rendered.

Learn more about configuring a [cookie banner](https://help.shopify.com/manual/privacy-and-security/privacy/customer-privacy-settings/privacy-settings).

### Regions showing data sale opt out

When the data sale opt out page is enabled, the opt out form is available to visitors from the configured regions, which is usually US states. In these regions, the [Global Privacy Control (GPC)](https://globalprivacycontrol.org/) is honored automatically, `sale_of_data` will be set to `false`, refer [above for details](#collect-and-register-consent).

***

## Installation on a custom storefront

Use [Hydrogen analytics and consent](https://shopify.dev/docs/storefronts/hydrogen/analytics#step-5-handle-consent) to collect visitor consent and analytics. Hydrogen Analytics manages the Shopify session server-side, so consent persists across page loads and is honored by checkout. It's also the only way to fully integrate the cookie banner with Shopify Analytics.

***

## Cookie Banner API

These API methods let you control and interact with the Shopify cookie banner at runtime.

### Showing the preferences modal

You can show the preferences modal of the Shopify cookie banner using the `showPreferences()` method:

```javascript
privacyBanner.showPreferences().then(() => {
  console.log('preferences modal opened');
});
```

***
