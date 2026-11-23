---
title: "Consistency and gap register"
type: "repository"
updated: "2026-11-11"
status: "guidance"
summary: "Concrete observed mismatches, risks to verify, and implementation follow-ups."
sources: []
repo_paths: ["bin/agency.mjs", "modules/security/security.php", "modules/performance/performance.php", "modules/forms/forms.php", "modules/privacy/privacy.php", "modules/cdn/cdn.php", "modules/headless/headless.php", "modules/ai-abilities/ai-abilities.php", "infrastructure/scripts/install-plugins.sh", "infrastructure/scripts/apply-composer.sh", "infrastructure/scripts/backup.sh", "packages/design-tokens/bin/apply-theme.mjs"]
tags: ["wordpress", "01-repository"]
api_versions: []
---

# Consistency and gap register

These observations were made on 2026-11-08. “Open” means the documentation records the issue; this task does not change runtime behavior. Resolve with a linked code change and test evidence, then update dependent notes while preserving raw history.

| ID | Observation/evidence | Impact and next step | Status |
|---|---|---|---|
| WP-01 | No Typebot files/dependencies found; user identified sibling Shopify vault as inspiration | Match wiki conventions; do not invent a Typebot runtime | Clarified for this task |
| WP-02 | `cmdScaffold`'s `basePaths` omits `wordpress-vault` | Client agents do not inherit it automatically. Choose a future selected-service vault export/reconcile step; root instructions include a fallback | Open delivery gap |
| WP-03 | `security.remove_version` defaults true and strips asset `ver`; `performance.remove_query_strings` defaults false | Performance setting alone does not preserve versions. Coordinate one cache-busting policy and test stale assets after deploy | Resolved 2026-11-11: security now strips only core version values, preserving theme/plugin cache keys; storefront regression check added |
| WP-04 | `agency_config()` reads generated config; only `agency_setting()`/`agency_env()` read env | Do not promise universal env overrides. Inspect actual readers, especially non-string settings; helper only coerces boolean-like strings | Documented limitation |
| WP-05 | Woo policy uses `woocommerce_checkout_fields` | Classic checkout behavior is not Checkout Block parity. Implement/test the actual surface's supported field API when required | Resolved 2026-11-11 for built-in company/phone modes and optional order consent through native Woo options/additional-fields API; custom client fields remain extension work |
| WP-06 | Backup manifest declares policy; script only exports DB and uploads locally | Schedule/retention/off-host/encryption/alerts/restore need an external implementation. Do not mark active solely from selection | External operations required |
| WP-07 | CDN uses `post-type-*` tags; headless uses `type-*`, plus different surrounding tags | Provider/frontend cache invalidation requires explicit mapping; do not assume interoperable tags | Open integration contract |
| WP-08 | Headless revalidation uses `blocking: false` HTTP; no delivery queue/retry is established by that path | A saved post can leave a stale frontend. Implement receiver observability and recovery/durable retries if required | Known reliability limit |
| WP-09 | Forms and privacy both own submission cleanup policy | The effective lifecycle may be shorter than expected. Resolve retention ownership and test with representative records | Open policy reconciliation |
| WP-10 | Analytics consent gating depends on consent module being selected; custom snippets are not universally deferred | A composition change can start normal scripts. Test fresh-browser network behavior and custom markup | Composition-sensitive behavior |
| WP-11 | `agency_rate_limit()` increments a transient and resets its expiry after accepted requests despite a fixed-window comment | This is neither a strict fixed window nor atomic distributed limiting. Define intended semantics and test bursts/concurrency/expiry | Open comment/behavior mismatch |
| WP-12 | Headless `canReadBlocks` uses public post visibility / `edit_post`; AI reader also reasons about public visibility; inspect password handling | Public type/status does not by itself prove a post password has been satisfied. Before enabling, test password-protected payload exposure and choose an explicit rule | Unverified access-control concern |
| WP-13 | Plugin installer uses WordPress.org slugs, continues on install failures, and suppresses activation errors; Composer application is separate | Setup completion is not plugin activation/version evidence. Inspect actual plugin list/versions; align dependency install strategy | Required install/activation failures now stop setup (2026-11-11); Composer and version reconciliation remain separate |
| WP-14 | Theme has local theme.json settings; token generator does not automatically apply them; default apply command points at canonical output | Pass the desired client fragment explicitly and inspect computed styles/Site Editor overrides | Deliberate manual gate |
| WP-15 | Modern Interactivity/Bindings docs describe APIs absent from current custom blocks | Treat pages as implementation guidance, not installed features | Explicitly not implemented |
| WP-16 | PHP/module validation and health pass on baseline; Woo/MCP/headless not selected in tested runtime | Do not infer optional integration/cart/checkout/authenticated transport verification | Evidence scope |
| WP-17 | Older patterns guide is archived; old plugin-security page is a move notice; original post-editing URL returned 404 | Use current patterns/security/post-status records. Preserve old source evidence and requested/resolved URLs | Sources reconciled |

For each future resolution, record affected compositions, source/core/plugin versions, positive/negative tests, deployment/activation status, and any remaining limits. See [[00-Start/Maintenance]] and [[templates/Decision Record]].

## Repository evidence

- [bin/agency.mjs](<../../bin/agency.mjs>)
- [modules/security/security.php](<../../modules/security/security.php>)
- [modules/performance/performance.php](<../../modules/performance/performance.php>)
- [modules/forms/forms.php](<../../modules/forms/forms.php>)
- [modules/privacy/privacy.php](<../../modules/privacy/privacy.php>)
- [modules/cdn/cdn.php](<../../modules/cdn/cdn.php>)
- [modules/headless/headless.php](<../../modules/headless/headless.php>)
- [modules/ai-abilities/ai-abilities.php](<../../modules/ai-abilities/ai-abilities.php>)
- [infrastructure/scripts/install-plugins.sh](<../../infrastructure/scripts/install-plugins.sh>)
- [infrastructure/scripts/apply-composer.sh](<../../infrastructure/scripts/apply-composer.sh>)
- [infrastructure/scripts/backup.sh](<../../infrastructure/scripts/backup.sh>)
- [packages/design-tokens/bin/apply-theme.mjs](<../../packages/design-tokens/bin/apply-theme.mjs>)

## 2026-11-11 scope update

WP-16's marketing-only verification is historical. The current 19-module commerce baseline now has native cart/checkout/order evidence; see [[01-Repository/Storefront Parity]]. Historical note: the initial storefront pass left WP-05 open for custom Checkout Block field policy; using native checkout alone did not turn classic field filters into Block extensions. WP-02 remains open: scaffolding includes runtime/workspace/parity files but still omits the vault.


## Reusable commerce follow-up (2026-11-11)

WP-03 now preserves theme/plugin cache keys; core generator/version suppression
remains. WP-05 now has native company/phone policy plus optional order consent;
arbitrary third-party checkout fields still need their own integration. The
local pending HPOS synchronization was repaired with Woo's native CLI before
rechecking wp-admin. Review the current [[01-Repository/Storefront Parity]] and
verification record for the new section/class/component/purchase-path checks.

## Remediation reconciliation, 2026-11-11

WP-02 is an intentional export boundary: clients receive selected-source catalogs, copied docs and local manifests rather than the entire template vault. WP-12 is fixed in the headless permission method and AI inner reader: password/public/object-editing cases have positive/negative tests; no optional public endpoint activation is claimed. WP-14 now records the chosen local client token fragment and validates semantic contracts; template palette parity is an explicit reference check. WP-16 describes historical evidence only: the current default includes WooCommerce and isolated client/storefront/editing checks passed, while real gateways/providers/native remain unverified.

Generated default and marketing clients now validate and boot independently. All copy passes filter secrets/backups/symlinks, stage exports atomically and retain Bedrock bootstrap files. Client settings persist through native options/module readers; native navigation and Woo/site settings retain authority. Two clients were tested concurrently with independent runtime identity. Read [[01-Repository/Client Harness]] and current runbooks for scope; source catalogs do not certify complete client editability.

WP-06 now has bounded local recovery tooling (`bin/recovery.py`): checksummed DB/uploads backup, refusal of existing/unsafe targets and a fresh network-isolated recovery database. Offline safety tests and real disposable restore/readback passed. Production scheduling, encrypted off-host retention, alerting and host recovery objectives remain environment-specific acceptance. Persisted module switches are loaded before module boot; a separate-request enable/disable roundtrip was verified and reverted.

## Marketing history reconciliation — 2026-11-22

The audited missing engagement ledger and WhatsApp selection-history defect are addressed in [[01-Repository/Marketing History]]. Customer identity uses expiring account-link codes or explicit staff verification; general staff access is not implicit. Exact mailbox reading duration remains unavailable. Local fixtures do not certify live installations, scopes, approval or delivery.
