# Code organization and naming

Start with [the repository guide](../START_HERE.md), then find the owning feature. Names should answer “what domain is this about?” and “what does it do?” without opening unrelated source.

## Naming rules

| Kind | Convention | Example |
| --- | --- | --- |
| Feature folder | Business capability in kebab-case | `email-marketing`, `whatsapp-support` |
| Tier-neutral engine folder | Channel + `-engine`; never imports a plugin folder | `whatsapp-engine`, `pinterest-engine` |
| Premium plugin folder | Plugin + `-premium`; imports engines only | `whatsapp-agent-premium` |
| Implementation file | Domain + responsibility in kebab-case | `incoming-email-query-capture.server.ts` |
| React page component | Screen purpose in PascalCase | `MarketingHistoryDashboardPage.tsx` |
| Server-only TypeScript | Explicit responsibility + `.server.ts` | `shopify-customer-summary-synchronization.server.ts` |
| Class or type | Domain + responsibility in PascalCase | `EmailMessageHistoryLedger`, `WhatsAppConversationRecordRepository` |
| Function or method | Verb + object + useful condition/unit | `recordEmailSnapshotBeforeSending`, `parseEmailSequenceDelayInMilliseconds` |
| Boolean check | Question-like predicate | `canSendWhatsAppCustomerServiceReply` |
| Required authorization | `require` + exact permission/boundary | `requireAuthorizedMarketingDashboardAccess` |
| Tests | Feature + behavior or regression purpose | `email-editor-and-delivery-regression-tests.php` |

Prefer readable full names over `core`, `service`, `utils`, `handle`, `run`, `parse`, or `data` as the complete description. A local loop index can stay short; shared classes and entry functions need explicit names. Units belong in names when they matter. Avoid renaming persisted protocol fields merely to match source style.

## Vocabulary

- **Repository**: database reads/writes, transactions and version checks. It does not compose a UI.
- **Compiler/validator**: checks editable content and produces the supported deterministic workflow.
- **Orchestrator**: coordinates workflow revisions, input events, queue records and provider calls.
- **Provider client**: communicates with an external service and owns credential/signature boundaries.
- **Dashboard controller/page**: authorized request handling and the admin screen.
- **Ledger/history**: retained snapshots and observed events used for reports and lifecycle operations.
- **Worker**: bounded scheduled processing. A queue entry alone is not proof that a provider delivered a message.
- **Authoring agent**: the separate tool producing an initial static package. The installed deterministic runtime executes the published workflow.

## Why some names remain conventional

React Router requires route exports such as `loader`, `action` and `default`; their route files point to clearly named feature implementations. WordPress calls the root entry declared in `module.json`; those entry files load descriptive classes from `src/`. Public webhook URLs, hook/option keys, database model names, module IDs and serialized workflow fields remain stable because installations and retained records depend on them. Generated files and immutable historical evidence retain their own conventions.

## Find code by purpose

```sh
bun run code:map
bun run code:find webhook
bun run code:find consent
bun run code:find report
```

[The machine-readable code map](reference/repository-code-map.json) pairs each current path with a purpose and starting symbols. Update it, the nearest README, current vault notes and import/require callers whenever a feature moves. The refactor's historical path mapping is in [the move reference](reference/marketing-source-renames.json).

## Editing workflow

Find the owning feature, read its README, follow the entry callback to the responsible class, and change editable source. Run the affected behavior tests and type/build/module checks. Preserve client drafts, published revisions, tenant isolation, provider signature checks and saved-data contracts. Regenerate WordPress module copies after source changes. See [activation and data semantics](marketing-history.md) before enabling real delivery.
