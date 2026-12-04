# Client-owned email content, design and sequences

The email agent generates the starting package. After import, the client owns a persisted draft in their application database. Editing and publishing require no agent run, code changes or redeployment. Regenerating an agent package never silently replaces the client's saved work.

## What the client can edit

| Data | Dashboard controls | Runtime consumer |
| --- | --- | --- |
| Email copy | Subject, headings, paragraphs, button labels; custom HTML and plain text | Published email renderer |
| Template design | Background/surface/text/accent colors, email-safe font, alignment, width, corners, logo and images; ordered content blocks | Compiled published HTML |
| Sequence | Add/delete workflows, enable/disable, choose a supported trigger (the twelve `email/2` triggers), add/remove/reorder email and wait steps, select each template, edit delays | Event enrollment and delayed worker |
| Business settings | Store name/URL, sender name/email, reply-to, postal address, preference URL, abandonment inactivity | Sender headers, personalization/footer and activity scheduling |

Provider credentials, authenticated identity, consent checks, suppression, purchase-stop rules and retry/deduplication policy stay server-controlled. Selecting a trigger does not install a missing event adapter. See the runtime profile and integration guide for actual event coverage.

Imported templates start in **HTML** mode, preserving their existing layout. Edit HTML/CSS directly for a custom layout, or use **Convert imported content to visual blocks** to rebuild it in the visual designer. Conversion extracts supported text, links and images; review the result because complex layouts/inline links do not map exactly. Original HTML remains in the saved document, and previously published versions can be restored. Visual mode supports heading, paragraph, button, image and divider blocks; it adds the required marketing footer. Image uploads use the client's normal media/CDN tools; paste a public HTTPS image URL here.

## Everyday workflow

1. Open the editor as the merchant owner/WordPress administrator. Import the exported `agency-email-bundle/v1` JSON or start with **Add workflow**. A new workflow includes a starter template; replace its example wording.
2. Edit copy and design, choose triggers/templates, arrange steps and set waits. Every workflow needs at least one email; use a wait between email steps. Sequences are linear, at most 30 steps including the terminal exit, with at most 30 days of total waits (an imported shorter maximum duration still applies). Use **Enable this workflow** to pause individual sequences in the next published version.
3. Complete the sender/business settings. Unknown values can remain blank while drafting, but prevent activation. Sender addresses must match the configured delivery provider/domain.
4. **Save draft** and reload the page to check persistence. **Preview email** uses synthetic recipient data and does not send. Saves are versioned: a stale tab cannot overwrite a newer draft. **Reload saved draft** discards local unsaved changes and retrieves the current database version.
5. **Publish saved draft** creates an immutable revision and pauses sending. Draft changes do not affect the current live package. Running enrollments stay pinned to the revision they started on and continue after you reactivate sending; disabling or removing a workflow in the new revision stops them. A provider submission already in progress may finish.
6. Review the new published version and explicitly activate it. Only new eligible events enter it. Publishing does not replay historical once-per-subject campaigns or migrate existing queues into a changed sequence.
7. Use **Restore to draft** under published history to recover an earlier version, preview, save/publish and activate separately. Restore alone never changes live sending. The UI lists the latest 20 published revisions; older revision records remain in storage until an operator applies the client's retention policy.

Agent imports always enter the draft. Replacing a nonempty saved draft requires the explicit replacement checkbox. Export/backup the client database before destructive retention or migrations. Publishing validates supported structure and safety; `status: validated` is a runtime status, not proof of the original email-agent release approval or a fresh legal/content review. The merchant still reviews every edited campaign before activation.

## Manual acceptance check

Use a development installation and synthetic opted-in account. Change a subject, body paragraph, accent color and wait duration; save, reload, preview and publish. Check that sending is paused and history exists. Restore the prior revision into draft and confirm the live revision stays unchanged. Reject a second tab's stale save; reject a non-owner/non-admin and a cross-origin/invalid-nonce write. Finally, activate in a configured development environment, trigger a verified event, advance/run the worker and inspect provider/test-mail capture for the edited subject/body/design/settings. Verify guest exclusion, withdrawn consent and a purchase stopping recovery. Local fixtures do not certify a real store or provider deployment.

## WordPress setup and storage

Select/enable the `email-automation` service in the client composition and run `bun run agency sync`. In wp-admin open **Agency Agents → Email Marketing** (`admin.php?page=agency-email-marketing`; it falls back to **Tools** when the agency-agents module is not composed, and old `tools.php` links redirect). The page and every write require administrator access or explicitly granted `manage_agency_marketing`; writes require a valid WordPress nonce. This module uses WordPress script modules (WordPress 6.5+; current template target is newer).

Export the agent output to bundle JSON with the Shopify/email-agent compatible exporter, then import it here. Alternatively, the legacy private canonical `package_path` seeds an initial draft. The first save persists the editor state; later agent generation/file replacement does not overwrite it. The runtime prefers a database-published package over the legacy file source. The editor stores draft, live package/activation and history metadata in non-autoloaded `agency_email_editor_v1`, with full published documents in `agency_email_revision_<id>` options. No schema migration is required. Publishing pauses sending. Previously scheduled jobs keep their pinned revision (read from `agency_email_revision_<id>`) and resume after activation unless their workflow was disabled or removed. Jobs that wake more than six hours late are listed under **Expired email jobs** on the same page and can be re-queued. See [runtime profile v2](email-runtime-profile.md).

Draft saving uses a database option lock and version check. If a process crashes while holding `agency_email_editor_lock`, first stop concurrent editor writes and confirm no editor request is running, then an operator can recover using `wp option delete agency_email_editor_lock`. Do not clear a live lock just to bypass a conflicting save. Keep editor revisions/options in the client's backup, export and retention policy.

Configure SMTP/provider credentials through the existing Email Delivery module and run a reliable cron. Published sender/reply-to settings apply only to this module's marketing messages. WordPress retains its signed unsubscribe confirmation endpoint; the edited preferences URL should lead to the client's real account/consent settings. See [module setup](../modules/email-automation/README.md) and [runtime profile](email-runtime-profile.md).

## Local verification — 2026-11-22

`php modules/email-automation/tests/email-editor-and-delivery-regression-tests.php` runs existing runtime checks plus persisted editor, restore, queue revision, rendered content/design/settings, invalid-content, capability and nonce checks. Cached PHP 8.3 ran without network access. Native browser QA used a disposable WordPress database and synthetic administrator, the real module admin-post/nonce/options APIs, blocked outbound WordPress HTTP and captured mail: subject/body/design width/sequence timing survived page reload; preview and publish/history worked with sending paused. A generated three-module composition (core/email/email-automation) also booted in native WordPress, returned a healthy `/agency/v1/health`, and loaded the editor assets/nonce reload action. Desktop and 390px narrow layouts were inspected; the narrow document had no horizontal overflow. This fixture did not exercise a live WooCommerce store or SMTP delivery.

![Native WordPress editor fixture](evidence/email-editor-2026-11-22/wordpress-editor.jpg)


## Verification results and limits

- Shopify: 31 email tests passed (92 expectations); admin TypeScript/typegen and production build passed. Concurrent saves, tenant separation, saved edits reaching the actual worker payload, stale published versions, guest/consent and denied writes are covered.
- WordPress: 31 runtime/editor assertions passed with PHP 8.3; all email-module PHP syntax checks, all-module lint and composition validation passed. Native generated-loader health and dashboard persistence were checked separately.
- Both vault strict lints passed with zero warnings/errors. `repo-audit` still reports drift against an older immutable snapshot, including earlier harness, email and WhatsApp work. This task records its source hashes/scope separately and does not claim the old baseline is current or replace immutable evidence.
- Shopify's skill-specific Polaris validator was attempted three times but could not start because its own environment lacks `typescript`. The application's installed TypeScript and build checks passed. No live Shopify store authentication/install, real delivery, WooCommerce purchase acceptance or mailbox-client rendering was certified by these local checks.

Evidence is synthetic: [source hashes](evidence/email-editor-2026-11-22/source-hashes.json), [existing-file scope audit](evidence/email-editor-2026-11-22/scope-audit.json). Screenshot fixtures use no client/customer data. These changes apply to the two reusable boilerplates; existing client repositories need an explicit backport/migration.

## Marketing history update — 2026-11-22

See [marketing history and reporting](marketing-history.md) for engagement events, staff grants, verified customer linking, retention and approved-template campaigns. Earlier local verification records describe their original scope; they do not certify this update or live provider activation.
