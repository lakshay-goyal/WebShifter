# Marketing history implementation evidence

Synthetic local verification on 2026-11-22. Baseline: `fcacd78ca2cbe7cc501c42fff0e15aabd1e4cdf5`. No production customer data, mail, or Meta sends were used.

The browser used an isolated native WordPress installation and generated module loader with MariaDB persistence. Retention saved as 180 days and remained 180 after reload. Signed REST callbacks were tested with valid/invalid signatures. Native checks include replay deduplication, SQL aggregates, incoming query filters, verified contact linking, campaign approval/consent gates and staff access. Provider sends were mocked.

See [the setup and data guide](../../marketing-history.md) for activation, supported campaign templates, retention and tracking limits. Exact email reading duration is unavailable. Provider tracking, receiving domains, real scheduler/delivery, and client installation acceptance remain deployment requirements.

![Synthetic dashboard](wordpress-dashboard.jpg)
