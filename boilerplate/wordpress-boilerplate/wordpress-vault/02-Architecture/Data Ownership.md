---
title: "Data ownership and persistence"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Choose a WordPress data API according to lifecycle, query needs, and privacy."
sources: ["post-types", "taxonomies", "metadata", "options", "db-tables"]
repo_paths: ["modules/forms/forms.php", "modules/privacy/privacy.php", "modules/crm-webhooks/crm-webhooks.php"]
tags: ["wordpress", "02-architecture"]
api_versions: []
---

# Data ownership and persistence

| Data | Owner/API | Local consequence |
|---|---|---|
| Published content | WordPress posts, types, taxonomies, metadata | Model in a service module; theme only renders |
| Site policy | Composition plus Options API for mutable runtime state | Avoid competing code/admin sources of truth |
| Temporary derived work | Transients or object cache | Regenerate on a miss; never sole durable evidence |
| Form submissions | `forms`, private `agency_submission` CPT | Keep out of public search/REST; align retention |
| Orders, products, stock | WooCommerce CRUD/data stores | Use `wc_get_order`, object setters/save, supported queries |
| Delivery attempts | `crm-webhooks`, private delivery-log CPT | Retain enough to diagnose without retaining unnecessary PII |
| Presentation | Theme files plus Site Editor customizations | Database overrides can supersede shipped files |
| External CRM/ERP | Explicit integration contract | Document who owns each field and conflict handling |

CPTs provide an editorial/content lifecycle. Taxonomies classify and support reusable queries. Meta attaches structured fields to an object; repeated meta predicates can become expensive. Site-wide options should remain small, with deliberate autoload behavior and an authoritative writer. New custom tables need a measured query/scale need, indexes, a versioned migration, rollback/backup strategy, and scheduled cleanup.

## Boundary questions

Who can create/read/change/delete the object? Which statuses are public? Is the REST representation explicitly registered? Does personal data have an export/erasure path? Which cache keys and integration events change when it changes? Does deleting a module strand scheduled jobs or private records?

The privacy and forms modules can both influence submission lifetime. Preserve the intended business policy and test deletion/export with the actual schema. Neither cache eviction nor a webhook dispatch is a durable database transaction. See [[06-Integrations/WooCommerce and HPOS]] before touching order data.

## Official sources

- [post-types](https://developer.wordpress.org/plugins/post-types/registering-custom-post-types/) · [[90-Sources/post-types]]
- [taxonomies](https://developer.wordpress.org/plugins/taxonomies/working-with-custom-taxonomies/) · [[90-Sources/taxonomies]]
- [metadata](https://developer.wordpress.org/plugins/metadata/) · [[90-Sources/metadata]]
- [options](https://developer.wordpress.org/plugins/settings/options-api/) · [[90-Sources/options]]
- [db-tables](https://developer.wordpress.org/plugins/creating-tables-with-plugins/) · [[90-Sources/db-tables]]

## Repository evidence

- [modules/forms/forms.php](<../../modules/forms/forms.php>)
- [modules/privacy/privacy.php](<../../modules/privacy/privacy.php>)
- [modules/crm-webhooks/crm-webhooks.php](<../../modules/crm-webhooks/crm-webhooks.php>)
