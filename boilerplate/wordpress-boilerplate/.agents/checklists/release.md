# Checklist — release

- [ ] `bun run blocks:validate` passes.
- [ ] `bun run agency lint --all` passes.
- [ ] PHP syntax check passes for touched files.
- [ ] `bun run blocks:plan --config <client>` reviewed; no unexpected service modules.
- [ ] Generated loader synced and health endpoint 200.
- [ ] Forms/email tested.
- [ ] Consent gates analytics.
- [ ] Redirects and 404s tested.
- [ ] Woo checkout/order/refund tested if commerce is enabled.
- [ ] Webhooks signed and retried.
- [ ] Headless CORS/preview/revalidation tested if enabled.
- [ ] AI permissions tested for allowed and denied users.
- [ ] Backup restore drill current.
- [ ] Rollback artifact/tag available.
- [ ] Client handover notes updated.
