---
title: Create Flow action endpoints
description: >-
  Learn about the endpoints that you need to add to your app to support Shopify
  Flow actions.
source_url:
  html: 'https://shopify.dev/docs/apps/build/flow/actions/endpoints'
  md: 'https://shopify.dev/docs/apps/build/flow/actions/endpoints.md'
---

# Create Flow action endpoints

Before your app can receive communication from Flow actions, you need to create one or more standardized API endpoints on your web server. Review the information for each endpoint to understand its requirements, the format of the payload, and the expected response. You'll also learn how to avoid processing duplicate requests, identify an action by its ID, and verify requests for security purposes.

| Endpoint | Purpose |
| - | - |
| [Flow action execution](https://shopify.dev/docs/apps/flow/actions/endpoints#flow-action-execution) | The endpoint where the automation tool sends your action's payload. The payload contains data that you can use to execute the action in your app. |
| [Custom configuration page preview](https://shopify.dev/docs/apps/flow/actions/endpoints#custom-configuration-page-preview) | An endpoint that provides data about your [custom configuration page](https://shopify.dev/docs/apps/build/flow/actions/build-config-ui) to display in the automation tool. This endpoint is required if you want to use a custom configuration page. |
| [Custom validation](https://shopify.dev/docs/apps/flow/actions/endpoints#custom-validation) | An endpoint that validates the contents of merchant-configurable properties in an action payload when an action is saved. This endpoint is required if you want to use a custom configuration page. |

**Managing endpoint changes:**

When you deploy a new version of your extension, existing actions in merchants' workflows pick up your URL changes and point to the updated locations. See [Updating endpoints](https://shopify.dev/docs/apps/build/flow/actions/update#updating-endpoints) for more details.

***

## General endpoint requirements

The requirements for Shopify Flow action endpoints are as follows:

| Rule / concern | Type / requirement |
| - | - |
| API format | REST |
| Content type | JSON |
| Security mechanism | [HMAC / Signed requests](#verifying-requests) |
| Protocol | HTTPS (app domain requires valid SSL certificate) |

***

## Flow action execution

When a workflow that contains your action is executed, Flow sends an HTTP request to your Flow action execution endpoint (runtime URL). The request contains a payload that matches the payload schema that you configured for your action.

### Set up your endpoint

Create a route in your app to handle incoming Flow action requests. The URL of this route should match the `runtime_url` you configured in your extension's `shopify.extension.toml` file. You can use either an absolute HTTPS URL or, if the endpoint is served by the same app, a relative path, such as `/api/flow/actions/place-bid`.

Flow action requests are always `POST` requests signed by Shopify, so you must authenticate them before taking any action. Use the `authenticate.flow` function to verify the request and access the payload.

**Note:**

Flow action endpoints should respond quickly. If you need to run a long-running job, then consider using [background tasks](https://shopify.dev/docs/apps/build/flow/actions/endpoints#expected-response) by returning a `202 Accepted` status code followed by a `200 OK` status code when complete.

## Handle Flow action requests

## /app/routes/api.flow\.actions.place-bid.tsx

```tsx
import type {ActionFunctionArgs} from 'react-router';


import {authenticate} from '../shopify.server';


export const action = async ({request}: ActionFunctionArgs) => {
  const {payload, session, admin} = await authenticate.flow(request);


  // Access properties from the Flow action payload
  const {handle, properties, shop_id, shopify_domain, action_run_id} = payload;


  // Identify the action by its handle
  if (handle === 'place-bid') {
    const customerId = properties.customer_id;
    const amount = properties.amount;


    // Perform your action logic here
    // For example, use the admin client to make GraphQL API calls
    const response = await admin.graphql(
      `#graphql
      mutation updateCustomerMetafield($customerId: ID!, $value: String!) {
        metafieldsSet(metafields: {
          ownerId: $customerId
          namespace: "auction"
          key: "last_bid"
          value: $value
          type: "string"
        }) {
          metafields {
            id
          }
        }
      }`,
      {
        variables: {
          customerId: customerId,
          value: String(amount),
        },
      }
    );


    const result = await response.json();


    if (result.errors) {
      // Return a 4XX error with a merchant-friendly message
      return new Response(
        JSON.stringify({message: 'Failed to place bid. Please try again.'}),
        {status: 400, headers: {'Content-Type': 'application/json'}}
      );
    }
  }


  // Return 200 to indicate success
  return new Response();
};
```

[authenticate.flow](https://shopify.dev/docs/api/shopify-app-react-router/authenticate/flow)

### Request

## POST \<Flow action HTTPS request URL>

```json
{
  "shop_id": "1",
  "shopify_domain": "{shop}.myshopify.com",
  "action_run_id": "xxxx-xxxx-xxxx-xxxx",
  "action_definition_id": "Place auction bid",
  "handle": "place-auction-bid",
  "step_reference": "320d4f8a-aaab-40ff-9ed2-2bc079633705",
  "properties": {
    "customer_id": "gid://shopify/Customer/1234567",
    "amount": 10.5
  }
}
```

The payload contains the following parameters:

| Property Name | Property Usage |
| - | - |
| `shop_id` | The ID of the store as an integer. |
| `shopify_domain` | The myshopify.com domain of the store. |
| `action_run_id` | An ID that represents an instance of an action being run. [Learn more](#prevent-apps-from-processing-duplicate-requests). |
| `handle` | The handle for the extension. We recommend using this property to identify your actions. In some legacy workflows, requests might not include `handle`. |
| `step_reference` | A unique ID for the step within a workflow. This property only appears if you’ve set a [Custom Configuration Page](https://shopify.dev/docs/apps/build/flow/actions/build-config-ui). |
| `action_definition_id` | A unique ID for the action. (Deprecated: use `handle` instead.) You might need this property as a fallback for older workflow action requests that don't include `handle`. |
| `properties` | The fields that you selected as part of the action configuration. |

To learn how to configure the payload schema, refer to [Shopify Flow actions](https://shopify.dev/docs/apps/build/flow/actions).

**Note:**

A workflow can run an older version of your action, so the `properties` object might not match the fields you currently have configured. See [Adding or removing fields](https://shopify.dev/docs/apps/build/flow/actions/update#adding-or-removing-fields) for more details.

### Expected response

After the automation tool sends a POST request to your web server, it waits for a maximum of 10 seconds for an [HTTP status code](https://en.wikipedia.org/wiki/List_of_HTTP_status_codes).

If after 10 seconds the automation tool hasn't received a response from your web server, then the automation tool closes the connection to your web server and resends the request later.

When the automation tool receives a response, it processes the codes as displayed in the following table:

| Status codes | Description |
| - | - |
| 200 Success | The automation tool assumes that the POST request has been processed by your web server. |
| 202 Success | The automation tool assumes that the POST request has been accepted but not processed by your web server. The automation tool will resend the POST request at increasing intervals for up to 36 hours. |
| 4XX Client errors | If your web server sends a 429 status code without a `Retry-After` header, then the automation tool resends the POST request at increasing intervals for up to 36 hours.If your web server sends a 429 status code with a `Retry-After` header that specifies a wait time, then the automation tool resends the POST request after the wait time ([formatted in seconds or using HTTP date format](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Retry-After#syntax)) has passed. The value of the `Retry-After` header is treated as a minimum wait time and only supports wait times between 5 and 3600 seconds (1 hour). The automation tool will add a jitter to the `Retry-After` value and wait at increasing intervals if it receives multiple 429 responses.If your web server sends any other 4XX code, then the automation tool assumes that there was a failure and it doesn't resend the POST request. Merchants see a notification in the automation tool that includes the raw contents of your web server's response.**Example**: `400 Bad Request { "error1": "server unresponsive" }`You can provide a merchant-friendly description of the error by adding a key named `message`. For example:**Example**: `{ "message": "Finish the onboarding on our website." }` |
| 5XX Server errors | The automation tool resends the POST request at increasing intervals for up to 36 hours. |
| Other status code | If your web server returns a code that isn't described in this table, then the automation tool assumes that there was a failure and it doesn't resend the POST request. |

### Prevent apps from processing duplicate requests

Each request from an automation workflow contains an `action_run_id` that's unique to the associated action run. This ID is included in the body of the request.

You can use `action_run_id` as an [idempotency key](https://shopify.dev/docs/api/usage/idempotent-requests) to check if the request is unique. In some cases, your app could receive an identical request more than once. For example, the automation tool might resend a request because it didn't receive your response in time. Your app can store the idempotency key in a cache with a set expiry time to avoid reprocessing duplicate requests.

### Identify actions

The `handle` property is how you identify the action for processing when your web server receives a request from Flow during workflow execution. In some legacy workflows, requests might not include `handle`. If your app has existing workflows from before handles were available, then maintain an explicit mapping from known legacy `action_definition_id` values to the corresponding action handler.

```json
{
"shop_id": 0,
"shopify_domain": "{shop}.myshopify.com",
"action_run_id": "xxxx-xxxx-xxxx-xxxx",
"handle": "auction-bid",
"action_definition_id": "Auction Bid",
"properties": {}
}
```

***

## Custom configuration page preview

An endpoint that provides data about your [custom configuration page](https://shopify.dev/docs/apps/build/flow/actions/build-config-ui) to display in the automation tool. This endpoint is required if you want to use a custom configuration page.

Using the endpoint, you can dynamically set the following information:

* The field’s label
* A text preview
* A last updated at timestamp
* An image preview
* The text used by the button that redirects to the custom configuration page

### Request

## POST \<Custom configuration page preview URL>

```json
{
  "shop_id": "gid://shopify/Shop/1",
  "shopify_domain": "{shop}.myshopify.com",
  "step_reference": "122438de2e57d8bad7e50958d2bd4999ca2c4c35ee3b5120e85e42a17fc1ce93",
  "handle": "my-extension-handle",
  "locale":"en",
  "properties": {
    "customer_id": "gid://shopify/Customer/1234567",
    "sms_message": "Thanks for making the purchase!",
    "marketing_activity_id": "gid://shopify/MarketingActivity/1234567"
  }
}
```

The payload contains the following parameters:

| Parameter | Description |
| - | - |
| `shop_id` | The ID of the store. |
| `shopify_domain` | The myshopify.com domain of the store. |
| `handle` | The extension’s handle. We recommend using this property to identify your actions. |
| `step_reference` | A unique ID for the step within a workflow. |
| `locale` | The locale of the store making the request, in ISO format. |
| `properties` | The fields that you selected as part of the action configuration. |

### Expected response

```json
{
  "label_text": "Abandonment Email Template",
  "text_preview": "We want you back. Enjoy a 15% discount on your next purchase.",
  "button_text": "Edit Email",
  "image_preview": {
    "url": "http://someUrl.io/assets/preview_image.png",
    "alt": "Abandonment Email Template Preview Image"
  },
  "last_updated_at": "2023-02-10T16:50:24.709Z"
}
```

Other than `text_preview`, all fields are nullable.

| Parameter | Label | Description |
| - | - | - |
| 1 | `label_text` | A title for the custom configuration page. If no value is specified, then the label text defaults to **Configuration Page Preview**. |
| 2 | `text_preview` | A preview that indicates the resource that's tied to the step. For example, in the case of an email content editor, this might be a preview of the email text. This field is required. |
| 3 | `button_text` | The text for the button that the merchant clicks to access the custom configuration page. If no value is specified, then the label text defaults to **Edit**. If the value for `button_text` is longer than 23 characters, then the label is truncated to twenty characters with an ellipsis. |
| | `image_preview` | The details of the image. |
| 4 | `image_preview.url` | The URL for a preview image of the custom configuration page. The image should be between 500px and 600px wide, and 100KB or less. There is no maximum height. |
| | `image_preview.thumbnail_url` | The URL for a thumbnail version of the preview image. This image is not currently used in the user interface. |
| | `image_preview.alt` | The alt text for the preview image. This text appears if your image fails to render, and is accessible to screen readers. |
| 5 | `last_updated_at` | The date and time that the resource was last updated, in [ISO-8601](https://en.wikipedia.org/wiki/ISO_8601) format. |

![A labeled custom configuration page.](https://shopify.dev/assets/assets/images/apps/flow/ccp-preview-annotated-B435pv2n.png)

***

## Custom validation

An endpoint that validates the contents of merchant-configurable properties in an action payload when an action is saved. This endpoint is required if you want to use a custom configuration page.

### Request

The request contains a payload that matches the payload schema you configured for your action.

## POST \<Validation endpoint>

```json
{
  "shop_id": 1,
  "shopify_domain": "{shop}.myshopify.com",
  "locale": "en",
  "steps": [
    {
      "step_reference": "122438de2e57d8bad7e50958d2bd4999ca2c4c35ee3b5120e85e42a17fc1ce93",
      "properties": {
        "outside_na": true,
        "guest_no": 22,
        "first_name": "John",
        "customer_id": "{\"value\":\"\",\"default_value\":\"customer.id\"}"
      }
    },
    {
      "step_reference": "ca2c4c35ee3b5120e85e42a17fc1ce93122438de2e57d8bad7e50958d2bd4999",
      "properties": {
        "outside_na": false,
        "guest_no": 14,
        "first_name": "Kim",
        "customer_id": "{\"value\":\"\",\"default_value\":\"customer.id\"}"
      }
    }
  ],
  "handle": "my-extension-handle"
}
```

The payload contains the following parameters:

| Parameter | Description |
| - | - |
| `shop_id` | The ID of the store. |
| `shopify_domain` | The myshopify.com domain of the store. |
| `handle` | The extension’s handle. We recommend using this property to identify your actions. |
| `locale` | The locale of the store, in ISO format. |
| `steps` | An array of all of the steps to validate. Each child step object represents a separate action on the merchant’s workflow. |
| `steps.step_reference` | The unique identifier for the step. This ID should be used when returning errors for a step. |
| `steps.properties` | An object containing the properties specified on the action.**Merchant-configurable properties**: These properties are passed as strings, with the following exceptions:- Checkbox properties: Boolean
- Number properties: integer**Shopify properties**:- **Marketing activity ID**: The GID for the marketing activity that was specified in the action configuration.

  **Example:**

  * Validation payload value: "gid://shopify/MarketingActivity/123456"
  * Runtime value: "gid://shopify/MarketingActivity/123456"

- All other commerce object properties: A JSON-encoded string with two keys: `value` (any Liquid entered by the merchant, often empty) and `default_value` (the path to the commerce object in the workflow environment, such as `customer.id`). If no path is available, then `default_value` is an empty string. At runtime, the property is populated with the commerce object's GID.

  **Example 1: Customer ID is available in the workflow environment**

  * Validation payload value: `{"value":"","default_value":"customer.id"}`
  * Runtime value: "gid://shopify/Customer/123456"

  **Example 2: Customer ID isn't available in the workflow environment**

  * Validation payload value: `{"value":"","default_value":""}`
  * Runtime value: null

  If a property is marked as optional, then the workflow tool won't validate the presence of the commerce object, and will only rely on external validation. The path to the value for the commerce objects is still returned as a path, but Shopify can't guarantee their presence at runtime. If you need a commerce object to be present at runtime, then you should mark it as required. This allows the workflow tool to assess the presence of the commerce object and return any errors to the editor.

  **Example 3: Customer ID might be available in the workflow environment (for example, when using a custom trigger and an order step)**

  * Validation payload value: `{"value":"","default_value":"customer.lastOrder.id"}`
  * Runtime value: "gid://shopify/Customer/123456" OR null |

### Expected response

Your app should return an array of the steps that you validated, which are identified by their `step_reference`. If there are any validation errors, then specify them in a `step_errors` array. The error messages that return display to the merchant in the action configuration pane in Shopify Flow.

![An image of error messages in the action configuration pane.](https://shopify.dev/assets/assets/images/apps/flow/validation-error-ygdp3Pc2.png)

```yml
[
{
  step_reference: '122438de2e57d8bad7e50958d2bd4999ca2c4c35ee3b5120e85e42a17fc1ce93',
  step_errors: [
    {
      message: 'A step level error occurred'
    }
   ],
  properties_errors: [
    {
      id: 'guest_no',
      message: 'Number of guests is limited to 8 when outside of North America'
    }
  ]
},
{
  step_reference: 'ca2c4c35ee3b5120e85e42a17fc1ce93122438de2e57d8bad7e50958d2bd4999',
  step_errors: [],
  properties_errors: []
}
]
```

| Parameter | Description |
| - | - |
| `step_reference` | The unique identifier for the step. This ID should be used when returning errors for a step. |
| `step_errors` | An array of errors that apply to the entire step. |
| `step_errors.message` | An error message to display at the top of the action configuration pane. |
| `properties_errors` | An array of errors that apply to particular properties. |
| `properties_errors.id` | The key of the property that contains the error. |
| `properties_errors.message` | An error message to display for the property. |

***

## Verifying requests

For security reasons, your web service should enforce a hash-based message authentication (HMAC) header verification that uses the client secret that you created when you configured your app.

The name of the HMAC header is `x-shopify-hmac-sha256`. If you are using a Ruby-based web framework, then the name of the header is `http-x-shopify-hmac-sha256`.

When the action runs in a workflow, the automation tool posts the contents (JSON payload and the HMAC header) of the action to the URL that you entered when you created the action. When your web server receives the POST request, it needs to verify the HMAC header against the JSON payload and your app's API secret. The HMAC verification works the same as [webhooks](https://shopify.dev/docs/apps/build/webhooks/verify-deliveries#hmac-verification).

When `handle` is present, your web server also needs to [verify that it matches the `handle` of an action that your app created](#identify-actions). For legacy requests without `handle`, verify the HMAC and route the request using only an explicit allowlist or mapping of known legacy `action_definition_id` values.

After you've verified the HMAC header, you can process the contents of the payload. For example, you could log the contents of the payload to your web server's console.

***
