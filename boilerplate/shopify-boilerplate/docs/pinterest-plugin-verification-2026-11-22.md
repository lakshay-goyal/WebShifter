# Pinterest plugin integration verification — 2026-11-22

Implemented two service integrations in each boilerplate: `pinterest_agent` and
`pinterest_agent_premium`. Shared factories and feature classes own authentication,
catalog exports, operations, persistence, dashboards and portable archives. Premium
adds review history, experiments and opted-in scheduling. Existing agent capabilities
and limitations remain authoritative; this integration does not activate advertising
spend, synthesize raster images or install merchant tracking/account setup.

## Completed checks

| Area | Result |
|---|---|
| Normal Python agent tests | 51 passed |
| Premium Python agent tests | 75 passed |
| Python Ruff lint and format | Both repositories passed |
| Python source distributions and wheels | Both built successfully |
| Shopify plugin tests | 12 passed, 46 assertions |
| Shopify admin typecheck / code generation | Passed |
| Shopify admin production client + SSR build | Passed |
| WordPress PHP boundary checks | 21 passed |
| WordPress PHP syntax | All 9 plugin/test PHP files passed on the installed PHP 8.3 runtime |
| WordPress module validation / lint | 35 modules valid; all module lint passed |
| WordPress optional composition | 21 modules resolve, including both Pinterest integrations |
| Standard ZIP reader interoperability | TypeScript and PHP exports passed CRC/content checks |
| Repository wiki strict lint | Shopify: 253 notes / 1370 links; WordPress: 211 notes / 1402 links; no errors or warnings |

Python emits dependency-level LangSmith/asyncio deprecation warnings. Shopify emits
existing React Router v8 migration and marketing module chunk warnings. Neither
prevented successful checks.

## Runtime evidence and scope

- Shopify browser checks used synthetic authenticated store data, real native feed
  builders, real route handlers, temporary Prisma persistence and the real Python
  HTTP application/facade. Normal launch preparation returned a draft and editable
  handoff. Premium daily/weekly reviews returned saved reports; the weekly review
  generated a Pin draft with its configured category board. No merchant data was used.
- Full service tests exercised report → pause → blocked operation → resume → selected
  approval → dry-run publication; premium also read a saved historical report.
- The browser test caught a live-feed timestamp race. Premium live reviews now
  evaluate evidence freshness after collection, while explicit test/CLI clocks stay
  deterministic. A regression test covers a source timestamp produced during fetch.
- The official WordPress composition generator produced a separate temporary
  four-module MU loader (core, WooCommerce and both Pinterest modules). Booting it
  in the existing local WordPress container returned health 200, loaded the Pinterest
  factory and registered `/agency/v1/pinterest/snapshot`. WP-Cron was disabled for
  that proof. The installed loader and default baseline were not changed.
- Both native WordPress dashboard renderings were inspected in the browser in their
  unconfigured state. This is not a live connected WordPress merchant installation.
- A premium synthetic browser screenshot and nonce-redacted WordPress HTML renderings
  are saved in the workspace integration report directory.

## Activation still requires environment configuration

Run each Python HTTP service using its own fixed tenant bindings, independently
configured role secrets and durable writable state paths. Configure the corresponding
Shopify installation / WordPress server-side connection; enable the desired profile
in its dashboard. Native setup verification, approved board IDs, media rights,
account credentials and exact Pin approval remain required. Premium automatic
reviews require explicit opt-in and the documented scheduler arrangement.

Use one scheduler owner per tenant. HTTP pause state governs HTTP-managed workers;
legacy standalone CLI workers do not consume that flag. An interrupted operation is
held for inspection rather than automatically replayed. Services use local SQLite
and should run as a single process per tenant; distributed execution is not certified.

No real Pinterest/OpenRouter API calls, live Pins, paid model requests, advertising
spend, external scheduler installation, production deployment or live activation
were performed. Merchant sandbox acceptance remains required before enabling live
publication. The two source distributions package the HTTP entry points.

Shopify remote component validation was rejected by automatic approval review because
it could transmit private source code to an external service. It was not retried;
local type/build/tests and the synthetic connected browser flow passed.
