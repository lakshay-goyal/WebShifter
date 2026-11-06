---
title: About metaobjects
description: Use metaobjects to create custom data structures with multiple related fields.
source_url:
  html: 'https://shopify.dev/docs/apps/build/metaobjects'
  md: 'https://shopify.dev/docs/apps/build/metaobjects.md'
---

# About metaobjects

Metaobjects enable you to define custom data structures with multiple related fields. While metafields add individual custom fields to existing Shopify resources, metaobjects let you create entirely new types of structured data that can be referenced and reused across your store.

You can use metaobjects to, for example, create product size charts with multiple measurements, author profiles with biographical information and contact details, ingredient lists with nutritional data, or warranty information with terms and conditions. This flexibility allows you to model complex data relationships and create rich content structures.

**Info:**

Metaobjects create complex data structures with multiple related fields.

* Need to add a single custom field to an existing Shopify resource? Use [metafields](https://shopify.dev/docs/apps/build/metafields) instead.
* For a deep dive on how to structure your data using both tools, see [Data modeling with metafields and metaobjects](https://shopify.dev/docs/apps/build/metaobjects/data-modeling-with-metafields-and-metaobjects).



Want to skip ahead? Choose a path based on what you're building:

* **Building an app**: Use [app-owned metaobjects](#app-owned-metaobjects) with TOML configuration.
* **Extending store content**: Use [merchant-owned metaobjects](#merchant-owned-metaobjects) with GraphQL.

***

## What is a metaobject?

A metaobject is an instance of structured data with multiple related field values. Unlike [metafields](https://shopify.dev/docs/apps/build/metafields) that attach single values to existing resources, metaobjects are standalone entities that can be referenced from multiple resources.

Each metaobject contains:

* **ID**: Unique identifier assigned by Shopify.
* **Handle**: URL-friendly identifier (auto-generated from display name, or custom).
* **Display name**: Human-readable name (auto-generated from a specified field).
* **Field values**: Data defined by its metaobject definition.
* **Capability states**: Optional states like published/unpublished (if enabled).

For example, an author metaobject might include a name, biography, email, and profile photo - all stored together as a single reusable entity.

### Metaobject definitions

Before creating metaobjects, you create a metaobject definition. Metaobject definitions are schemas that specify the structure, fields, and rules for a metaobject type.

A definition establishes:

* **Type identifier**: The category name for your custom object (for example, `$app:author` or `size_chart`). This identifies what kind of metaobject entries you'll create.
* **Fields**: What data the metaobject stores (name, key, data type, validation rules).
* **Access permissions**: Who can edit and where entries can be accessed (Shopify admin, storefront).
* **Capabilities**: Optional features like publishable or renderable.
* **Display configuration**: How entries appear (field order, display name field).

The relationship is: one definition can have many metaobject instances (entries). For example, one "author" definition can have metaobjects for Jane Smith, John Doe, and other individual authors.

### Metaobject ownership

Ownership determines access and control. When creating metaobjects, you choose between two ownership models:

| **Ownership Type** | **Purpose** | **Type prefix** |
| - | - | - |
| App-owned | App-managed entries for features, configurations, and content | Use reserved prefix `$app` (GraphQL) or `app` (TOML) |
| Merchant-owned | Merchant-managed content shared across all apps | Use any non-reserved prefix, such as `custom` |

**Additional ownership types:**

* **Shopify-reserved**: Standard metaobject definitions for platform features. Shopify controls the structure, but merchants typically own and manage the entries. Developers don't create these but can enable [standard definitions](https://shopify.dev/docs/apps/build/metaobjects/list-of-standard-definitions) for certain use cases like product reviews.

***

## App-owned metaobjects

App-owned metaobjects are custom data structures that are managed by your app. These metaobject entries are used for features requiring multiple related fields, such as configuration panels, content templates, or complex product attributes.

App-ownership is defined using the `app` reserved type prefix and can be created using your app's `shopify.app.toml` file.

**Info:**

App-owned metaobject entries are viewable by default in the Shopify admin. Edit access can be configured using the [`access.admin`](#shopify-admin-permissions) setting.

### Example

You want to create author profiles with biographical information that can be referenced from blog posts. Because you want your app to own and control the structure, you create an app-owned metaobject.

#### Step 1: Create a metaobject definition

Create the metaobject definition using your app's `shopify.app.toml` file. The following creates the definition with app-owned prefix `app` and type identifier `author`:

## File

shopify.app.toml

```toml
[metaobjects.app.author]
name = "Author"
access.admin = "merchant_read_write"
access.storefront = "public_read"


[metaobjects.app.author.fields.full_name]
name = "Full Name"
type = "single_line_text_field"


[metaobjects.app.author.fields.bio]
name = "Biography"
type = "multi_line_text_field"


[metaobjects.app.author.fields.email]
name = "Email"
type = "single_line_text_field"


[metaobjects.app.author.fields.photo]
name = "Profile Photo"
type = "file_reference"
```

Deploy it with your app:

## Terminal

```bash
shopify app deploy
```

#### Step 2: Create the metaobjects

After you create the metaobject definition, create metaobjects (entries) using the GraphQL Admin API. Use the same type identifier and field keys as your definition:

## GraphQL

POST https://{shop}.myshopify.com/api/{api\_version}/graphql.json

```graphql
mutation CreateAuthor {
  metaobjectCreate(metaobject: {
    type: "$app:author"
    fields: [
      { key: "full_name", value: "Jane Smith" }
      { key: "bio", value: "Award-winning author with 20 years of experience..." }
      { key: "email", value: "jane@example.com" }
      { key: "photo", value: "gid://shopify/MediaImage/123" }
    ]
  }) {
    metaobject {
      id
      handle
      displayName
      fields {
        key
        value
      }
    }
    userErrors {
      field
      message
    }
  }
}
```

***

## Merchant-owned metaobjects

Merchant-owned metaobjects are custom data structures that can be managed in the Shopify admin or through any installed app. These metaobject entries are ideal for content that should be accessible and editable through the admin interface or multiple apps.

Merchant-ownership is defined by using any [non-reserved type](#metaobject-ownership) and can be created using the GraphQL Admin API.

**Info:**

Merchant-owned metaobjects must be created using GraphQL. TOML configuration only creates app-owned metaobjects.

### Example

You want to add size chart information to products. Because this type of structured data should be managed in the Shopify admin and accessible to all apps, you use a merchant-owned metaobject.

#### Step 1: Create the metaobject definition

Create the metaobject definition using GraphQL. The following creates the definition with type identifier `size_chart` (no prefix makes it merchant-owned):

## GraphQL

POST https://{shop}.myshopify.com/api/{api\_version}/graphql.json

```graphql
mutation CreateSizeChartDefinition {
  metaobjectDefinitionCreate(definition: {
    type: "size_chart"
    name: "Size Chart"
    description: "Product sizing information"
    access: {
      storefront: PUBLIC_READ
    }
    fieldDefinitions: [
      {
        key: "size"
        name: "Size"
        type: "single_line_text_field"
      }
      {
        key: "chest_inches"
        name: "Chest (inches)"
        type: "number_decimal"
      }
      {
        key: "waist_inches"
        name: "Waist (inches)"
        type: "number_decimal"
      }
      {
        key: "length_inches"
        name: "Length (inches)"
        type: "number_decimal"
      }
    ]
  }) {
    metaobjectDefinition {
      id
      type
      name
      fieldDefinitions {
        key
        name
        type { name }
      }
    }
    userErrors {
      field
      message
    }
  }
}
```

#### Step 2: Create the metaobjects

Create metaobjects (entries) for specific size charts:

## GraphQL

POST https://{shop}.myshopify.com/api/{api\_version}/graphql.json

```graphql
mutation CreateSizeChartEntry {
  metaobjectCreate(metaobject: {
    type: "size_chart"
    fields: [
      { key: "size", value: "Medium" }
      { key: "chest_inches", value: "38" }
      { key: "waist_inches", value: "32" }
      { key: "length_inches", value: "29" }
    ]
  }) {
    metaobject {
      id
      handle
      displayName
      fields {
        key
        value
      }
    }
    userErrors {
      field
      message
    }
  }
}
```

***

## Permissions

Configure who can read and write your metaobjects using the `access` settings on your definition.

### Shopify admin permissions

`admin` controls permissions for both the Shopify admin and the GraphQL Admin API.

**For app-owned metaobjects:**

##### TOML

```toml
# Merchants can view but not edit (default)
access.admin = "merchant_read"

# Merchants can view and edit
access.admin = "merchant_read_write"
```

##### GraphQL

```graphql
access: {
  admin: MERCHANT_READ  # view only (default)
}

access: {
  admin: MERCHANT_READ_WRITE  # view and edit
}
```

**For merchant-owned metaobjects:**

* Always full access - readable and writable by merchants and all apps with appropriate scopes. No configuration needed.

### Storefront permissions

`storefront` controls permissions for the Storefront API (used by headless and custom storefronts).

**Available settings:**

##### TOML

```toml
# Not accessible on storefront (default)
access.storefront = "none"

# Accessible via Storefront API
access.storefront = "public_read"
```

##### GraphQL

```graphql
access: {
  storefront: NONE  # not accessible (default)
}

access: {
  storefront: PUBLIC_READ  # accessible via Storefront API
}
```

***

## Use in Shopify Functions

You can query app-owned metaobjects directly in [function input queries](https://shopify.dev/docs/apps/build/functions/input-queries/metafields-for-input-queries). This works across all function types, including discounts, cart transforms, delivery customization, and fulfillment constraints.

The type must use the `$app` reserved prefix (for example, `$app:pricing-config`). Merchant-owned types don't work in function input queries.

Each `metaobject` root costs 1 complexity point, and each `field(key:)` call costs 3 points. A query with one metaobject and three fields costs 10 points total. The input query budget is 30 points. For the full cost breakdown, refer to [input query limits](https://shopify.dev/docs/api/functions/latest#input-query-limits).

***

## Next steps

* Learn how to [model your data structure](https://shopify.dev/docs/apps/build/metaobjects/data-modeling-with-metafields-and-metaobjects).
* Learn how to [work with metaobject definitions](https://shopify.dev/docs/apps/build/metaobjects/manage-metaobject-definitions).
* Learn how to [work with metaobject entries](https://shopify.dev/docs/apps/build/metaobjects/manage-metaobjects).
* Learn how to use metaobjects to [query entries](https://shopify.dev/docs/apps/build/metaobjects/query-metaobjects).
* Learn how to [enable advanced features](https://shopify.dev/docs/apps/build/metaobjects/use-metaobject-capabilities).
* Learn how to use app-owned metaobjects in [function input queries](https://shopify.dev/docs/apps/build/functions/input-queries/metafields-for-input-queries).

***
