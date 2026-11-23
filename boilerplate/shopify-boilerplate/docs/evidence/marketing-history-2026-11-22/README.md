# Marketing history implementation evidence

Synthetic local verification on 2026-11-22. Baseline: `6c874f8a9ad95ab8fddc7f2dcd378f4ae87e3815`. No production customer data, mail, or Meta sends were used.

The browser fixture uses the actual marketing route, SQL reports and form actions, with Shopify authentication/API mocked. Retention was saved as 180 days and remained 180 after reload. The fixture does not load the production Polaris component runtime; headings provided by web-component properties appear in the real app. Native customer metafield write/readback was exercised through mocked Admin API responses and officially validated GraphQL, not a live Shopify installation.

See [the setup and data guide](../../marketing-history.md) for activation, supported campaign templates, retention and tracking limits. Exact email reading duration is unavailable. Provider tracking, receiving domains, real scheduler/delivery, and client installation acceptance remain deployment requirements.

![Synthetic dashboard](shopify-dashboard.jpg)
