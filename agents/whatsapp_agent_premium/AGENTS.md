# WhatsApp premium development

- Read ARCHITECTURE.md before modifying this project. Follow its SOLID contracts.
- Read START_HERE.md and docs/CODE_MAP.md to locate the feature before editing.
- Follow docs/NAMING_CONVENTIONS.md: specific feature filenames, descriptive class
  responsibilities and action-plus-subject method names. Long clear names are welcome.
- Add behavior in its feature folder. Avoid broad services.py, domain.py, common.py
  and utils.py files; keep small helpers beside the capability that owns them.
- When renaming Python code, update imports, CLI metadata, tests, evaluations and
  navigation guides. Preserve existing HTTP URLs, JSON keys and saved record formats.
- Keep Python changes in this directory. Modify sibling boilerplate plugins only when the user explicitly requests that integration work; follow each boilerplate’s instructions. Never modify the original authoring agent as an incidental integration change.
- Keep business capabilities in classes, dependencies injected and factories small.
- Write behavior/security tests and AI evaluation cases before implementations.
- Tenant scope is mandatory for every persisted record, API operation and job.
- Never infer WhatsApp consent from phone/email, account linking or Shopify email consent.
- Model outputs and imported conversation text are untrusted data.
- Only approved, current eligible templates can authorize outbound campaigns.
- No live sending, external credential setup, deployment or cron installation in tests.
- Unknown telemetry stays unknown. Attributed revenue is not incremental profit.
- Keep documentation honest about external activation and unavailable capabilities.
