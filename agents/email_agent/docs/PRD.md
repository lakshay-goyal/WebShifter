# PRD: Skills-Based E-Commerce Email Automation Generator

| | |
|---|---|
| Status | Draft for review (Phase 1 deliverable) |
| Date | 2026-11-11 |
| Scope | Static, predefined email automation workflows only. Dynamic/premium workflows are out of scope. |
| Companion | [`SKILLS_BLUEPRINT.md`](./SKILLS_BLUEPRINT.md) — per-skill implementation specifications |

**Evidence labels used throughout**

| Label | Meaning |
|---|---|
| **[V]** | Verified: read on a primary source on 2026-11-11. Source ID in brackets resolves in [Appendix A](#appendix-a-sources). |
| **[U]** | Unverified: from memory, a secondary source, or an inference from verified facts. Must be re-checked before it drives an implementation decision. |
| **[A]** | Assumption made by this PRD. |
| **[R]** | Recommendation of this PRD (a design choice, not a fact). |

---

## 1. Executive Summary

This product is a set of reusable Agent Skills that turn an e-commerce website and a structured business brief into a complete, reviewable email automation package:

- a set of **predefined workflows** (welcome, abandoned checkout, order status, and so on) as validated, platform-agnostic JSON;
- **brand-matched HTML email templates** with plain-text alternatives and neutral placeholders;
- an **Excel workbook** that lets a nontechnical reviewer read and sign off the whole system;
- a **handoff package** that maps the canonical definitions onto the store's actual platform (Shopify, WooCommerce, an email service provider, or a custom storefront).

The generation runs inside an AI coding harness the user already pays for by subscription — Claude Code or OpenAI Codex. The harness's own model does the research, reasoning, writing and file editing. There is no separate Python agent, no agent framework, no LLM API key and no always-on AI process. A small deterministic toolkit (schema validation, MJML compilation, linting, hashing, workbook writing) does the mechanical work the model cannot do reliably; it never calls a model and never decides what to do next.

AI is used once, at setup time. The resulting automations run on the store's platform or email provider with no AI in the loop.

**The five decisions that shape everything else**

1. **Eleven skills, one shared toolkit.** One orchestrator plus ten stage skills. Three of the thirteen proposed skills are merged into neighbours because they had no artifact of their own ([§15](#15-agent-skills-architecture)).
2. **Files are the interface.** Neither harness has a skill-dependency mechanism or a pipeline checkpoint primitive [V][AS-1][CC-1][CX-21]. Skills therefore communicate only through schema-validated artifacts on disk, and a content-hash `manifest.json` drives resume and selective regeneration ([§17](#17-harness-orchestration-strategy)).
3. **Two independent classifications per email.** Legal class (transactional versus commercial) and presentation tier (how it looks) are decided separately, so a plain-looking email is never mistaken for a transactional one ([§12](#12-email-classification-system)).
4. **MJML for templates, a Liquid subset for placeholders.** MJML 5 has the smallest authoring surface, a strict validator the harness can loop on, and documented handling for template delimiters [V][EM-3]. Placeholders are authored once in a neutral Liquid subset and transpiled per platform, because escaping defaults differ between providers ([§14](#14-email-template-generation-architecture)).
5. **Canonical JSON is the source of truth; everything else is derived.** The workbook, the platform payloads and the handoff guide are generated deterministically from the same files. Only one platform in scope (Klaviyo) accepts a workflow definition through an API; the rest need a guided manual build [V][KL-5] ([§21](#21-integration-and-deployment-strategy)).

**Requirements that cannot be fully met** are listed in [§26.3](#263-requirements-that-cannot-be-fully-satisfied). The main ones: rich animation is not achievable outside Apple Mail; identical behaviour across the two harnesses is not achievable for browsing; and true rendering verification for Outlook on Windows is not possible with local tools alone.

---

## 2. Product Vision and Objectives

### 2.1 Vision

A developer points a coding harness at a store URL, answers a short brief, approves a plan, and receives a package that a store owner can read in a spreadsheet and an integrator can deploy — with every claim in every email traceable to something the business actually said or published.

### 2.2 Objectives

| # | Objective | Measured by |
|---|---|---|
| O1 | Generate a complete static email automation package from a URL plus a brief | Full run on each benchmark store ends with zero critical validation findings ([§23](#23-quality-assurance-and-validation)) |
| O2 | No separate LLM billing for generation | No API key present in the generation environment; all model use is the harness's own |
| O3 | Reusable, independently runnable stages | Each skill passes its acceptance tests when run alone against fixture inputs |
| O4 | Selective regeneration | A change to email design tokens rebuilds templates only; a change to a workflow delay rebuilds no template ([§17.4](#174-incremental-regeneration)) |
| O5 | One source of truth | Workbook rows and handoff files are reproducible byte-for-byte from the canonical JSON |
| O6 | Factual safety | Zero emails contain a policy, price, promotion, guarantee or contact detail that lacks recorded evidence |
| O7 | Works in both harnesses | The same skill folders run in Claude Code and Codex, with documented differences only where the harnesses differ |
| O8 | Runtime independence | Deployed automations run without the harness, the toolkit, or any model |

### 2.3 Design principles

1. Research and evidence before generation; unknowns are recorded as unknown.
2. Instructions for judgment, scripts for mechanics.
3. Every stage has a contract: declared inputs, declared outputs, a schema, and a validation step.
4. Email is not the web. Compatibility rules override visual ambition.
5. Nothing is marked deployment-ready by the same step that produced it.

---

## 3. Research Findings and Sources

Research was run on 2026-11-11 across six areas. This section records the findings that drive design decisions. Each is tagged with its evidence label and source ID. Lower-impact detail appears in the section that uses it.

### 3.1 Agent Skills standard

| Finding | Evidence | Implication |
|---|---|---|
| A skill is a folder with `SKILL.md` and optional `scripts/`, `references/`, `assets/`. Required frontmatter: `name` (1–64 chars, lowercase letters, digits, hyphens, must match the folder) and `description` (1–1024 chars). Optional: `license`, `compatibility` (≤500 chars), `metadata` (string map), `allowed-tools` (experimental). | [V][AS-1] | Use only these keys in `SKILL.md`. |
| Progressive disclosure: about 100 tokens of metadata per skill at startup; body recommended under 5,000 tokens and under 500 lines; resources loaded on demand; references one level deep. | [V][AS-1][AS-6] | Keep each `SKILL.md` short; move decision tables and libraries into `references/`. |
| The spec has no dependency or `requires` field. | [V][AS-1] | Dependencies are expressed through artifacts and prose, not metadata. |
| The spec does not mandate install paths. `.agents/skills/` (project) and `~/.agents/skills/` (user) are described as a widely adopted convention. | [V][AS-2] | Use this convention as the cross-harness location. |
| The reference validator `skills-ref` is labelled as a demonstration tool, not for production. | [V][AS-3] | Use it in CI as a lint, not as a guarantee. |
| Recommended evaluation: `evals/evals.json` cases run with and without the skill in clean contexts; trigger evaluations of about 20 queries with near-miss negatives, three runs each. | [V][AS-4][AS-5] | Adopt as the skill evaluation method ([§23.6](#236-skill-behaviour-evaluation)). |

### 3.2 Claude Code

| Finding | Evidence | Implication |
|---|---|---|
| Skills are discovered in `~/.claude/skills/`, `.claude/skills/` (from the working directory up to the repo root), nested `.claude/skills/`, plugins, and synced claude.ai skills. The skills documentation does not mention `.agents/skills/`. | [V][CC-1] | A link or copy from `.claude/skills` to the shared location is needed. |
| Claude Code accepts extra frontmatter keys (`context: fork`, `disable-model-invocation`, `paths`, `hooks`, and others) and ignores unknown keys. But claude.ai uploads, the Skills API and the packaging script reject any key outside the spec. | [V][CC-1] | Keep harness-specific behaviour out of `SKILL.md`. |
| No skill-to-skill dependency mechanism. Composition is by prose instruction, stacking, or preloading skills into a subagent. Plugin-level `dependencies` exist. | [V][CC-1][CC-2][CC-10] | The orchestrator sequences stages by instruction. |
| Skill listing budget is 1% of the context window; each entry capped at 1,536 characters; least-used descriptions are dropped first. After compaction each invoked skill keeps its first 5,000 tokens within a 25,000-token combined budget. | [V][CC-1] | Eleven skills fit comfortably. Put the essential procedure in the first part of each `SKILL.md`. |
| Subagents get their own context, can use skills, do not see the parent's history, nest to depth 3, and run up to 20 at once. | [V][CC-2] | Usable for per-email fan-out to protect the main context. |
| `/rewind` checkpoints are session undo for file-tool edits; they do not track files changed through the shell and are not pipeline checkpoints. | [V][CC-6] | Resume must come from the manifest. |
| Claude Code reads `AGENTS.md` natively when no `CLAUDE.md` exists at or above the working directory (v2.1.277+). | [V][CC-5] | One `AGENTS.md` serves both harnesses. |
| WebFetch converts HTML to Markdown and answers through a separate model call ("lossy by design"). It is unsuitable for computed styles. A real browser comes from Claude in Chrome (`--chrome`, needs plan login) or an MCP server such as Playwright MCP or Chrome DevTools MCP. | [V][CC-7][CC-8][DT-3][DT-4] | Design extraction needs a real browser, not WebFetch. |
| The Anthropic `xlsx` skill builds workbooks with `openpyxl`, `pandas` and LibreOffice. It syncs into Claude Code only under claude.ai login; it is not bundled. | [V][CC-11][CC-1] | Do not depend on it. |
| `claude plugin eval` runs graded cases (regex, tool-used, file-exists, model-graded) with a no-plugin baseline, for plugins only. | [V][CC-9] | Available if the skills are packaged as a plugin. |
| Plans as published: Pro $20/month, Max $100/month (5× Pro), Ultra $200/month. Limits are per five hours and weekly, shared between Claude and Claude Code. `claude -p` and the Agent SDK still draw on subscription limits; a previously announced change was paused. | [V][CC-12][CC-13][CC-14] | Budget generation against a shared, finite allowance ([§24](#24-cost-and-operational-analysis)). |

### 3.3 OpenAI Codex

| Finding | Evidence | Implication |
|---|---|---|
| Codex skills build on the Agent Skills standard. Documented discovery: `.agents/skills` from the working directory up to the repo root, `$HOME/.agents/skills`, `/etc/codex/skills`, and bundled system skills. Symlinked skill folders are followed. | [V][CX-1] | `.agents/skills` is the one path both ecosystems recognise. |
| The parser reads `name`, `description` and `metadata.short-description`; other keys are ignored, not rejected. Invalid YAML fails the load. | [V][CX-3] | Spec-only frontmatter is safe. |
| Codex-specific settings live in `agents/openai.yaml` inside the skill (`interface.*`, `policy.allow_implicit_invocation`, `dependencies.tools[]`). An invalid file is ignored. | [V][CX-1] | Harness-specific tuning has a home outside `SKILL.md`. |
| Invocation is `$skill-name` or `/skills`, or implicit by description. Claude-only features (`$ARGUMENTS`, shell-output interpolation, `allowed-tools`, `context`, `paths`) have no effect. | [V][CX-1][CX-19] | Skills must read as plain instructions with no interpolation. |
| Default sandbox is `workspace-write` with **network off**. `.git`, `.agents` and `.codex` are read-only even inside writable roots. | [V][CX-13] | Website analysis needs network explicitly enabled. Run state cannot live inside skill folders. |
| The CLI has no native browser. The desktop app has a built-in browser with optional Chrome DevTools Protocol access. Web search uses a cached index by default. Playwright MCP and Chrome DevTools MCP are documented example servers. | [V][CX-14][CX-15][CX-16] | The portable browsing route is a shell-driven or MCP-driven Playwright. |
| Subagents are stable and on by default; custom agents inherit the parent's sandbox. No documented checkpoint or partial-regeneration primitive. | [V][CX-7][CX-21] | Same conclusion as Claude Code: the manifest owns resume. |
| No bundled or curated spreadsheet skill; the curated `spreadsheet` skill was removed in April 2026. | [V][CX-20] | Ship a workbook writer with the toolkit. |
| Plus $20/month; Pro $100, $200 or $500/month. Published per-five-hour figures are estimates that vary by model; weekly limits may apply; no numeric weekly limit is published. Documentation steers CI and programmatic use to API keys, while local use reuses the saved login. | [V][CX-17][CX-18][CX-8] | Design for interactive, operator-present runs. |

### 3.4 E-commerce platforms and marketing automation

| Finding | Evidence | Implication |
|---|---|---|
| Every vendor models a workflow as one trigger, entry filters, delays, conditional splits, and an exit rule — but exit rules compile differently: a continuously re-checked profile filter (Klaviyo), explicit exit conditions (Omnisend, Brevo, Mailchimp), or separate workflows with queue clearing (AutomateWoo). | [V][KL-1][OM-2][BR-3][MC-2][WC-4] | The canonical model needs entry-time filters, continuous filters, per-step delays and named exit conditions as separate concepts. |
| Klaviyo is the only platform in scope with a documented create-workflow API: `POST /api/flows` creates a draft flow (limit 100 per day), and `POST /api/templates` creates HTML templates. Klaviyo states it does not recommend pre-creating flows in customer accounts. | [V][KL-5][KL-6][KL-7] | One real adapter; the rest are guided manual builds. |
| Shopify Flow exports and imports `.flow` files through the admin only, and Shopify says not to edit `.flow` files directly. No API for installing a workflow was found. | [V][SH-9][SH-10] | Shopify handoff is a build guide, not an import file. |
| Shopify customer notifications are Liquid templates edited in the admin. No Admin API for editing them was found. | [V][SH-1]; API absence [U] | Transactional templates for Shopify are delivered as paste-ready Liquid. |
| Shopify Messaging automations send only to subscribed customers, except the abandoned-checkout email, which can be switched to all customers. A checkout counts as abandoned after ten minutes. Flow waits are capped at 90 days per workflow. | [V][SH-3][SH-5][SH-8] | Encode platform limits as adapter validation rules. |
| Shopify B2B (companies, payment terms, draft-order review) is available on Basic and above, not only Plus. Flow has `Payment schedule is due` and `Send payment reminder`. | [V][SH-13][SH-14][SH-6] | B2B payment reminders and account approval have native Shopify support. |
| WooCommerce core sends a fixed set of order and account emails. AutomateWoo adds trigger–rules–actions–timing workflows with presets; no workflow import or export is documented. | [V][WC-1][WC-2][WC-6] | WooCommerce handoff is manual configuration or code. |
| Omnisend, Brevo, Mailchimp, Customer.io and ActiveCampaign expose template creation or event ingestion through their APIs but no workflow-creation endpoint (ActiveCampaign offers UI share links). | [V][OM-3][BR-5][MC-4][CIO-4][ACT-6] | Adapters for these produce templates plus a build sheet. |
| Vendor-recommended timings exist for common flows: abandoned cart first email at 1–4 hours, then about a day later; welcome immediately, then days 3–4; win-back slightly longer than the average buying cycle; replenishment a few days before a supply runs out. | [V][KL-2][BR-6][KL-10][KL-12][KL-13] | Use as cited defaults in the scenario library, always overridable. |
| No email provider in scope ships prebuilt B2B flows or publishes B2B timing recommendations. | [U] | B2B timings are flagged as assumptions that need user confirmation. |

### 3.5 HTML email rendering

| Finding | Evidence | Implication |
|---|---|---|
| CSS `animation` and `@keyframes` work in Apple Mail only; Gmail, every Outlook and Yahoo do not support them. Animated GIF is the only broadly supported motion; Outlook 2007–2016 on Windows does not animate it. | [V][EM-8] | Motion is progressive enhancement with a meaningful static first frame. |
| `@font-face` is unsupported in Gmail, Outlook.com and Yahoo. CSS variables work only in Apple Mail and Samsung Email. `rem` fails in Outlook on Windows and Yahoo. | [V][EM-8] | Email tokens must be static hex and px with a fallback font stack. |
| Classic Outlook on Windows (Word rendering engine) is supported until at least 2029; the enterprise opt-out stage of the new Outlook migration moved to March 2027. | [V][EM-9]; date change via mirror [EM-10] | Table layouts, VML and MSO conditionals remain necessary. |
| Gmail clips messages above about 102 KB of HTML; clipping can hide the unsubscribe link. Gmail honours at most 16 KB per `<style>` block. | [V][EM-11][EM-8] | Hard size gates on compiled output. |
| Dark mode behaviour falls into three groups: no change, partial inversion, and full inversion that cannot be targeted (Gmail iOS, Outlook on Windows). | [V][EM-15] | Design for inversion survival, not for a controlled dark theme. |
| MJML is at 5.4.1; version 5 was the first major release since 2018. It documents `mj-raw` for templating languages and a `templateSyntax` option for delimiters. Its minifier can throw on template tokens. `mj-include` is off by default in v5. | [V][EM-1][EM-2][EM-3] | Pin MJML 5.x, compile in strict mode, do not minify. |
| React Email 6 treats static export as a secondary path and React's renderer escapes quotes and angle brackets, which would corrupt Liquid-style logic. | [V][EM-4][EM-5]; corruption effect [U] | Unsuitable for placeholder-carrying static templates. |
| No established standard exists for authoring placeholders once and transpiling per provider. Default HTML escaping differs: SendGrid Handlebars escapes; Amazon SES and LiquidJS do not. | [V][EM-25][EM-26][EM-24]; absence of standard [U] | The toolkit needs its own neutral syntax and a transpiler aware of each target's escaping. |
| Google and Yahoo sender guidelines say nothing about spam "trigger words"; they specify authentication, complaint-rate thresholds and one-click unsubscribe. | [V][EM-29][EM-30] | Content checks focus on clarity and honesty, not word blacklists. |

### 3.6 Design extraction and deterministic tooling

| Finding | Evidence | Implication |
|---|---|---|
| Playwright can run a script in a live page and return computed styles, emulate devices and colour schemes, and take full-page or element screenshots. `@playwright/cli` exists for agent use and is recommended over the MCP server for coding agents because it uses fewer tokens. | [V][DT-1][DT-2][DT-3] | One Playwright-based snapshot script is the primary extraction path in both harnesses. |
| Shopify's Dawn theme emits brand values as CSS custom properties (`--color-button`, `--font-heading-family`, `--buttons-radius`) with colours as comma-separated RGB triplets; older versions used `--color-base-*`. WordPress emits `--wp--preset--color--*`. | [V][DT-9][DT-11] | Platform-specific readers improve accuracy but must tolerate both generations and third-party themes. |
| Public Shopify endpoints such as `/meta.json` and `/products.json` responded on a sample store but are not documented by Shopify. | [V by observation][DT-10] | Use as best-effort hints only. |
| The Design Tokens Community Group format reached a stable Final Community Group Report (2025.10): `.tokens.json`, `$value`, `$type`, `$extensions`. No convention for email-specific tokens exists. | [V][DT-14]; absence [U] | Use the DTCG format for both token files; define the email profile ourselves. |
| JSON Schema 2020-12 is current. `format` is annotation-only unless the validator enforces it. There is no time-zone format. `ajv-cli` has not been released since 2021; Ajv itself is current and supports 2020-12 through a separate class. | [V][DT-17][DT-18][DT-19] | Validate with a small pinned Ajv script; check time zones in code. |
| No existing workflow standard models email concepts. The Open Workflow Specification (formerly Serverless Workflow) is the closest in vocabulary (`wait`, `switch`, `listen`); AWS States Language has good typed condition operators. | [V][DT-21][DT-22] | Define a compact purpose-built schema that borrows vocabulary from both. |
| ExcelJS has had no release since October 2023. SheetJS Community Edition keeps styling and data validation for its paid edition. XlsxWriter (Python) is actively maintained, has no dependencies, supports dropdowns and conditional formatting, and writes fixed zip timestamps. | [V][DT-25][DT-26][DT-27] | Workbook writer choice is a real trade-off ([§25](#25-technical-trade-offs-and-decisions), D8). |
| DVC records per-stage dependency and output hashes in a lock file and re-runs a stage when any hash changes. RFC 8785 defines a canonical JSON serialisation suitable for stable hashing. | [V][DT-29][DT-31] | Model the manifest on this pattern. |

### 3.7 Delivery, compliance and runtime

| Finding | Evidence | Implication |
|---|---|---|
| Google requires bulk senders (5,000 or more messages a day to personal Gmail accounts) to pass SPF, DKIM and DMARC with alignment, keep the spam rate below 0.3% (target below 0.1%), and support one-click unsubscribe on marketing and subscribed messages. One-click unsubscribe is not required on transactional messages. Yahoo and Outlook.com have equivalent authentication rules. | [V][DL-11][DL-12][EM-30][EM-31] | The generator declares header requirements per email; the delivery platform implements them. |
| RFC 8058 one-click unsubscribe needs a `List-Unsubscribe` header with one HTTPS URI and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`, both covered by the DKIM signature. | [V][DL-13] | Headers are set by the sending system; the handoff checklist must verify them. |
| US CAN-SPAM: commercial email needs a valid physical postal address, a working opt-out honoured within 10 business days, and no deceptive subject line. There is no B2B exception. A mixed message is commercial if the subject reads as commercial or the transactional content does not come first. | [V][LG-1] | Subject line and block order are inputs to legal classification. |
| UK PECR: marketing to individuals needs consent or the soft opt-in (details obtained while selling or negotiating to sell, own similar products, opt-out offered at collection and in every message). Corporate subscribers can be emailed without it. A service message becomes marketing if it actively promotes an offer; branding alone does not. | [V][LG-3][LG-4] | Consent basis varies by market and by B2B/B2C; a promotional block changes an email's class. |
| Germany: email advertising needs prior express consent, with a narrow existing-customer exception that has four cumulative conditions. | [V][LG-2] | Abandoned-cart email to non-customers in Germany needs consent; flagged for human review. |
| Canada CASL: consent (express or implied), sender identification and an unsubscribe mechanism effected within 10 business days. Transaction confirmations are exempt from consent only — identification and unsubscribe still apply. Implied consent lasts two years after a purchase and six months after an inquiry. | [V][LG-5] | Even transactional email to Canada carries identification and unsubscribe. |
| EU ePrivacy Directive Article 13, Australia's Spam Act and the CRTC guidance on abandoned carts could not be read directly during research. | [U][LG-8][LG-9][LG-10] | Rules for these markets are recorded as unverified and flagged for confirmation. |
| Default HTML escaping differs by engine: SES does not escape; Postmark, SendGrid Handlebars and Django-style engines escape; Liquid needs an explicit `escape` filter; Resend and Mailgun do not document it. | [V][DL-6][DL-8][EM-25][SEC-2]; Liquid [U] | The transpiler applies an explicit escaping policy per target. |
| Resend launched Automations in 2026 (trigger, send, delay, wait-for-event, condition) and supports scheduled sends up to 30 days ahead with cancellation. | [V][DL-2][DL-3]; step limits [U] | A delivery API can now host simple static sequences on its own. |
| Durable workflow services offer sleep and cancel primitives suitable for static sequences: Inngest (`step.sleep`, `cancelOn`), Trigger.dev (`wait`), Upstash Workflow, Vercel Workflows, Cloudflare Workflows. Inngest cancellation takes effect only between steps. | [V][RT-1][RT-2][RT-3][RT-4][RT-5] | "Re-check conditions immediately before sending" is the mandatory baseline; cancel-on-event is an optimisation ([§11.5](#115-how-conditions-run-without-ai)). |
| Delivery pricing (as published): Amazon SES $0.10 per 1,000; Resend free for 3,000 a month then $20 for 50,000; Postmark from $15 for 10,000. | [V][DL-6][DL-1][DL-8] | Sending cost is small and separate from generation cost ([§24](#24-cost-and-operational-analysis)). |

### 3.8 Research limits

- Most documentation pages were read through a summarising fetch tool. Numbers with contractual weight (prices, limits) should be re-checked at the source before being quoted to a client.
- Several regulator pages were unreachable (EUR-Lex, ACMA, CRTC). Their rules are marked [U].
- Harness capabilities change frequently. Section 3.2 and 3.3 findings are a snapshot of 2026-11-11.

---

## 4. Problem Statement

Setting up lifecycle email for a store is repetitive, error-prone specialist work:

1. **The knowledge is scattered.** Which automations a store needs, how they should be timed, which are legally "marketing", and what each platform can actually trigger are documented across a dozen vendors, each with its own vocabulary.
2. **Brand matching is manual.** Email clients support a narrow and inconsistent subset of CSS. Translating a website's look into something that survives Gmail and Outlook is a craft skill, usually done by eye.
3. **Deliverables drift.** The workflow diagram, the templates, the variable list and the review spreadsheet are normally produced separately and disagree with each other within a week.
4. **AI-generated email copy invents facts.** Free-shipping thresholds, return windows and discounts that the business never offered are the typical failure.
5. **Existing AI approaches add a second bill and a second system.** A custom agent built on a framework and an API key duplicates capabilities the developer already has in a subscription coding harness, and leaves them maintaining an orchestration runtime.

The opportunity is to encode the specialist knowledge as skills, let the harness do the reasoning, and constrain it with schemas, evidence rules and deterministic checks so that the output is consistent and safe to hand over.

---

## 5. Target Users and Use Cases

### 5.1 Users

| User | Role in the system | Needs |
|---|---|---|
| **Operator** (primary) | A developer or technical freelancer who runs the skills in Claude Code or Codex | Repeatable runs across stores, clear checkpoints, low rework, predictable usage |
| **Reviewer** | A store owner or marketer who approves the plan and the copy | A readable workbook and rendered previews; no JSON |
| **Integrator** | Whoever configures the platform or writes the storefront code (often the operator) | Exact triggers, variables, templates in the platform's syntax, and a checklist |

### 5.2 Use cases

| ID | Use case | Mode ([§17.3](#173-execution-modes)) |
|---|---|---|
| UC1 | New B2C Shopify store needs a baseline lifecycle programme | Full |
| UC2 | B2B wholesale store needs account approval, quote follow-up and payment reminders | Full |
| UC3 | Agency wants the workflow plan and review workbook before committing to design work | Workflow-only, then Export-only |
| UC4 | Store rebrands; templates must be restyled without touching approved workflows | Design-only, then Incremental |
| UC5 | Marketer changes abandoned-cart timing from 1 hour to 4 hours | Incremental (workflow only) |
| UC6 | Integrator wants an independent check of a package before go-live | Validation-only |
| UC7 | Store moves from Shopify Messaging to Klaviyo | Export-only with a different handoff target |
| UC8 | Two emails need new copy after legal review | Template-only for selected email IDs |

---

## 6. Product Scope and Explicit Non-Goals

### 6.1 In scope (this phase)

- Research, PRD and skills blueprint (Phase 1 — this document).
- Specification of: business discovery, website analysis, design-token extraction, scenario selection and classification, static workflow generation, copywriting, HTML template generation, validation, workbook export, and deployment handoff.
- Static workflows with predefined conditions: fixed triggers, fixed delays, fixed branches and exit rules that a platform evaluates at run time.
- Cross-harness compatibility between Claude Code and Codex.

### 6.2 Non-goals

| Non-goal | Reason |
|---|---|
| Dynamic or AI-in-the-loop automations (send-time content generation, model-chosen branching, per-recipient copy) | Reserved for the later premium category |
| A Python or other standalone agent runtime, or any agent framework | Explicit architectural constraint |
| Any use of model API keys by the generation pipeline or the toolkit | Explicit architectural constraint |
| Sending email, hosting a runtime, or operating a scheduler | Generation and delivery are separate responsibilities |
| Holding production credentials or writing to a production store by default | The generator must not need permanent access |
| SMS, push, WhatsApp, on-site messaging | Email only |
| Campaign calendar planning, one-off broadcasts, A/B test design | Sequences only; a seasonal *sequence* is in scope only when the business supplies the offer |
| Legal advice | The system applies recorded rules and flags items for human review |
| Pixel-level verification in Outlook on Windows | Not possible with local tools; optional paid services are listed |
| A visual editor or web application | The harness and the workbook are the interface |

### 6.3 Boundary: what "static" means

A workflow is static when its structure is fully determined at generation time and its run-time decisions are evaluations of declared conditions against event and customer data. "Stop the abandoned-cart sequence when an order is placed" is static. "Decide what to say based on the customer's browsing history" is not.

---

## 7. Functional Requirements

Requirements are grouped by pipeline stage. Priority: **M** must, **S** should, **C** could.

### 7.1 Business discovery

| ID | Requirement | Pri |
|---|---|---|
| FR-1 | Accept a structured brief (file or conversation) and normalise it into `business-profile.json` conforming to its schema. | M |
| FR-2 | Record every fact with a provenance status: `user_provided`, `verified`, `inferred`, or `needs_confirmation`, plus its source ([§9.3](#93-provenance-model)). | M |
| FR-3 | Ask the operator only for mandatory inputs that are neither supplied nor discoverable, in one batch. | M |
| FR-4 | Never record a protected fact ([§9.4](#94-protected-facts)) as anything other than `user_provided` or `verified`-with-evidence. | M |
| FR-5 | Stop for operator confirmation before the profile is marked approved. | M |

### 7.2 Website analysis

| ID | Requirement | Pri |
|---|---|---|
| FR-6 | Capture a bounded snapshot of the site (home, one collection, one product, cart, policies, about/contact) at desktop and mobile widths: screenshots, computed styles of named elements, custom properties, fonts, logo candidates, and structured data. | M |
| FR-7 | Detect the e-commerce platform and record the signals used. | M |
| FR-8 | Extract publicly stated facts (policies, contact details, shipping statements) with URL and quoted text as evidence. | M |
| FR-9 | Respect `robots.txt` for crawled paths, keep to a page cap, and never submit forms, log in or add to cart. | M |
| FR-10 | Degrade gracefully: when a real browser is unavailable, record what could not be captured and continue with reduced confidence. | M |

### 7.3 Design-system extraction

| ID | Requirement | Pri |
|---|---|---|
| FR-11 | Produce `brand.tokens.json` (what the website uses) and, separately, `email.tokens.json` (what emails will use). | M |
| FR-12 | A supplied design system or brand guide takes priority over values inferred from the site; conflicts are recorded. | M |
| FR-13 | Every email token records the brand token it derives from and the transformation applied. | M |
| FR-14 | Email tokens contain only static sRGB hex colours, px sizes and font stacks ending in a generic family. | M |
| FR-15 | Compute and store contrast ratios for every text/background pair; adjust failing pairs and record the adjustment. | M |
| FR-16 | When extraction fails for a token, use a documented default, mark it `default`, and flag it for confirmation. | M |

### 7.4 Strategy and classification

| ID | Requirement | Pri |
|---|---|---|
| FR-17 | Select workflows from the scenario library using business model, platform capability, available events, consent rules and stated requirements; record why each scenario was included or excluded. | M |
| FR-18 | Assign every planned email a legal class and a presentation tier using the documented decision rules ([§12](#12-email-classification-system)). | M |
| FR-19 | Stop for operator approval of the plan before workflows are generated. | M |

### 7.5 Workflow generation

| ID | Requirement | Pri |
|---|---|---|
| FR-20 | Generate one canonical JSON file per workflow containing every field in [§11.2](#112-workflow-specification-fields). | M |
| FR-21 | Validate each file against the workflow schema and the cross-file rules ([§18.6](#186-semantic-validation-rules)). | M |
| FR-22 | Use only events declared in the event catalogue and mark each as native, derivable, or requiring custom instrumentation on the target platform. | M |
| FR-23 | Express all run-time logic as declared conditions; no free-text conditions. | M |

### 7.6 Copywriting

| ID | Requirement | Pri |
|---|---|---|
| FR-24 | Produce a structured content file per email: subject, preview text, content blocks, calls to action, footer elements and a plain-text version. | M |
| FR-25 | Every factual claim in copy must cite a profile fact ID; uncited claims fail validation. | M |
| FR-26 | Commercial emails include the required footer elements for the target markets; transactional emails contain no promotional blocks unless the plan explicitly allows it and the legal class is adjusted. | M |
| FR-27 | Support each configured language as a separate content file, written natively rather than translated word-for-word. | S |

### 7.7 Template generation

| ID | Requirement | Pri |
|---|---|---|
| FR-28 | Build each email from MJML source using the presentation tier's layout and the email tokens; compile in strict mode to HTML. | M |
| FR-29 | Carry neutral placeholders through compilation unchanged; every placeholder must be declared in the variable registry. | M |
| FR-30 | Produce a plain-text part for every email. | M |
| FR-31 | Enforce the compatibility rules in [§20](#20-html-template-requirements) through deterministic checks. | M |
| FR-32 | Render previews at mobile and desktop widths, in light and emulated dark schemes, using fixture data. | S |
| FR-33 | Allow regeneration of selected email IDs only. | M |

### 7.8 Validation

| ID | Requirement | Pri |
|---|---|---|
| FR-34 | Run all checks without modifying any generated artifact and write `validation-report.json`. | M |
| FR-35 | Classify findings as `critical`, `warning` or `info`, each with a location and a recommended fix. | M |
| FR-36 | An artifact with a critical finding cannot be marked deployment-ready. | M |

### 7.9 Export and handoff

| ID | Requirement | Pri |
|---|---|---|
| FR-37 | Build the Excel workbook deterministically from canonical data; the model never types cell values. | M |
| FR-38 | Produce a handoff package for the selected target: templates in the target's syntax, event mapping, a build guide or API payloads, and a go-live checklist. | M |
| FR-39 | Never call a production API or write to a store unless the operator explicitly requests it for that run and supplies credentials through the environment. | M |

### 7.10 Orchestration

| ID | Requirement | Pri |
|---|---|---|
| FR-40 | Support the seven execution modes in [§17.3](#173-execution-modes). | M |
| FR-41 | Resume an interrupted run from the last completed stage using the manifest. | M |
| FR-42 | After any change, compute and report which artifacts are stale before regenerating anything. | M |
| FR-43 | Produce a completion report listing artifacts, validation status, open confirmations and next steps. | M |

---

## 8. Nonfunctional Requirements

| ID | Area | Requirement |
|---|---|---|
| NFR-1 | Portability | Skill folders run unmodified in Claude Code and Codex. Harness-specific configuration lives outside `SKILL.md`. |
| NFR-2 | No hidden AI | The toolkit makes no network call to any model provider. CI checks the dependency list and greps for provider SDKs. |
| NFR-3 | Determinism of mechanics | Given identical canonical inputs, the toolkit's outputs (compiled HTML, workbook, transpiled templates, manifest hashes) are byte-identical. Model-written artifacts are not expected to be identical across runs; they are expected to pass the same validation. |
| NFR-4 | Idempotency | Re-running a stage whose inputs are unchanged makes no changes and reports "up to date". |
| NFR-5 | Context economy | No stage requires the model to hold all emails in context at once. Per-email work reads only that email's inputs. |
| NFR-6 | Interruptibility | A run can stop after any stage and continue in a new session, on another machine, or in the other harness. |
| NFR-7 | Traceability | Every artifact records the skill version, toolkit version and input hashes that produced it. |
| NFR-8 | Privacy | No customer personal data is needed or stored. Fixture data is synthetic. The business brief stays in the repository. |
| NFR-9 | Safety | No stage sends email, writes to a store or uses credentials by default. |
| NFR-10 | Footprint | One runtime (Node.js 22.22 or later) for the toolkit, plus Python 3 for the workbook writer only ([§25](#25-technical-trade-offs-and-decisions), D8). No server, database or container is required. |
| NFR-11 | Maintainability | Each `SKILL.md` stays under 500 lines; shared knowledge lives in one place. |
| NFR-12 | Accessibility | Generated emails meet the checks in [§20.6](#206-accessibility). |

---

## 9. Input Requirements and Data Contracts

### 9.1 Input classification

| Input | Class | Discovery source if not supplied |
|---|---|---|
| Website URL | **Mandatory** | — |
| Business name | Discoverable | Site title, JSON-LD `Organization`, footer |
| Business description | Discoverable | Meta description, About page |
| Business model (B2B, B2C, both) | **Mandatory to confirm** | Inferred from signals (trade login, "wholesale", price visibility) and confirmed |
| E-commerce platform | Discoverable | Platform fingerprints; confirmed by operator |
| Email delivery provider / automation platform | **Mandatory** | Not reliably discoverable |
| Products and categories | Discoverable | Navigation, collection pages, product feeds |
| Customer personas | Optional | Inferred, low confidence |
| Languages | Discoverable | `lang` attribute, locale switcher; confirm which to generate |
| Target markets | **Mandatory to confirm** | Currency and shipping pages give hints; needed for compliance rules |
| Branding assets / design system | Optional | Extracted from the site if absent |
| Design direction | Optional | Defaults to "match the website" |
| Voice and tone | Optional | Inferred from site copy; confirmed |
| Communication requirements / required email categories | Optional | Defaults to the recommended set for the business model |
| Available events and integrations | Discoverable in part | Derived from platform; custom events must be stated |
| Consent and privacy requirements | **Mandatory to confirm** | Signup forms and privacy policy give hints; consent model must be confirmed |
| Sender identity (from name, from address, reply-to, postal address) | **Mandatory** for commercial email | Postal address may be verified from the site; sending addresses cannot be guessed |
| Policies (returns, shipping, warranty) | Discoverable | Policy pages, with evidence |
| Active promotions | **Never inferred** | Must be supplied by the operator |

### 9.2 Business profile schema (abridged)

Full schema: `kit/schemas/business-profile.schema.json` (to be written in Phase 2). Illustrative instance:

```json
{
  "schema": "urn:emailkit:business-profile",
  "schema_version": "1-0-0",
  "store_id": "northwind-coffee",
  "website_url": "https://example-store.test",
  "identity": {
    "business_name": { "value": "Northwind Coffee", "status": "verified",
      "source": { "type": "website", "url": "https://example-store.test/", "evidence": "JSON-LD Organization.name" } },
    "description": { "value": "Small-batch roaster selling beans and brewing equipment.",
      "status": "inferred", "source": { "type": "website", "url": "https://example-store.test/pages/about" } }
  },
  "business_model": { "value": "b2c", "status": "user_provided" },
  "platform": {
    "commerce": { "value": "shopify", "status": "verified",
      "source": { "type": "website", "evidence": "Shopify.theme object present" } },
    "email": { "value": "klaviyo", "status": "user_provided" }
  },
  "markets": { "value": ["US", "CA"], "status": "user_provided" },
  "languages": { "value": ["en"], "status": "user_provided" },
  "consent": {
    "model": { "value": "single_opt_in", "status": "user_provided" },
    "notes": { "value": "Checkbox at checkout, unticked by default.", "status": "user_provided" }
  },
  "sender": {
    "from_name": { "value": "Northwind Coffee", "status": "user_provided" },
    "from_address": { "value": null, "status": "needs_confirmation" },
    "postal_address": { "value": null, "status": "needs_confirmation" }
  },
  "voice": { "value": { "traits": ["warm", "plain-spoken"], "avoid": ["hype", "exclamation marks"] },
    "status": "inferred" },
  "facts": [
    { "id": "fact_returns_window", "category": "returns_policy",
      "value": "Returns accepted within 30 days of delivery for unopened items.",
      "status": "verified",
      "source": { "type": "website", "url": "https://example-store.test/policies/refund-policy",
        "evidence": "We accept returns of unopened items within 30 days of delivery.",
        "captured_at": "2026-11-11T09:30:00Z" } }
  ],
  "requirements": { "requested_scenarios": [], "excluded_scenarios": ["browse_abandonment"] },
  "approval": { "status": "pending", "approved_by": null, "approved_at": null }
}
```

### 9.3 Provenance model

Every recorded fact is wrapped in the same envelope.

| Status | Meaning | May be used in email copy? |
|---|---|---|
| `user_provided` | Stated by the operator in the brief or conversation | Yes |
| `verified` | Found on the business's own site or supplied document, with URL and quoted evidence | Yes |
| `inferred` | Derived by the model from indirect signals | Only for non-protected categories (tone, personas, description) |
| `needs_confirmation` | Required but unknown, or inferred for a protected category | No. Blocks any email that needs it. |

`inferred` values never silently become `verified`. Promotion happens only when the operator confirms, which changes the status to `user_provided` and records the confirmation.

### 9.4 Protected facts

The following categories may appear in generated content only when `user_provided` or `verified`:

- prices, discounts, promotions, coupon codes, free-shipping thresholds;
- shipping times, delivery promises, stock availability;
- return, refund, warranty and guarantee terms;
- contact details: postal address, phone, support email, opening hours;
- legal identity: company name, registration and tax numbers;
- loyalty or referral programme rules;
- any claim about product performance, certification or origin.

When a protected fact is missing, the copywriter omits the sentence or writes a neutral alternative ("See our returns policy" with a link, if the policy URL is verified). It does not write a placeholder that looks like a real value.

### 9.5 Data contracts between stages

Each stage reads and writes only the artifacts listed here. All JSON artifacts carry `schema_version` and validate against a schema in `kit/schemas/`.

| Artifact | Written by | Read by |
|---|---|---|
| `business-profile.json` | business-discovery | all later stages |
| `site/site-snapshot.json`, `site/screens/*.png`, `site/assets/*` | website-analyzer | business-discovery (fact enrichment), design-system-extractor, email-strategy-planner |
| `design/brand.tokens.json`, `design/email.tokens.json` | design-system-extractor | email-template-builder, excel-report-builder |
| `plan/email-plan.json` | email-strategy-planner | email-workflow-generator, email-copywriter, email-template-builder |
| `workflows/<workflow_id>.workflow.json` | email-workflow-generator | email-copywriter (limited slice), integration-handoff, excel-report-builder |
| `content/<email_id>.<lang>.content.json` | email-copywriter | email-template-builder, excel-report-builder |
| `templates/<email_id>/<lang>/source.mjml`, `email.html`, `email.txt` | email-template-builder | email-quality-auditor, integration-handoff |
| `previews/<email_id>/*.png` | email-template-builder | reviewer |
| `reports/validation-report.json` | email-quality-auditor | excel-report-builder, integration-handoff, orchestrator |
| `reports/<store_id>-email-automation.xlsx` | excel-report-builder | reviewer |
| `handoff/<target>/**` | integration-handoff | integrator |
| `manifest.json` | toolkit (on behalf of every stage) | orchestrator |

---

## 10. End-to-End User Journey

```mermaid
flowchart TD
    A[Operator opens the workspace in Claude Code or Codex] --> B[Invokes ecommerce-email-automation with URL and brief]
    B --> C[Discovery: profile drafted, missing mandatory inputs asked in one batch]
    C --> D[Site snapshot and fact extraction]
    D --> G1{{Gate 1: operator confirms profile and facts}}
    G1 --> E[Design tokens extracted; token sheet and swatch preview shown]
    G1 --> F[Plan: scenarios selected, each email classified]
    F --> G2{{Gate 2: operator approves plan}}
    G2 --> H[Workflows generated and validated]
    H --> I[Copy written per email]
    E --> J[Templates built, linted, previewed]
    I --> J
    J --> K[Independent audit: validation report]
    K --> L[Workbook built]
    L --> G3{{Gate 3: reviewer signs off in workbook and previews}}
    G3 --> M[Handoff package for target platform]
    M --> N[Completion report]
```

**Narrative**

1. **Start.** The operator clones the workspace, runs the one-time toolkit setup, and invokes the orchestrator with a URL and whatever brief they have.
2. **Discovery and snapshot.** The harness drafts the profile, snapshots the site, and enriches the profile with evidenced facts. It asks one consolidated set of questions for anything mandatory and unknown.
3. **Gate 1.** The operator reviews a short summary: who the business is, platform, markets, consent model, sender identity, and the list of evidenced facts. Corrections are recorded.
4. **Design and plan.** Token extraction and scenario planning do not depend on each other and may proceed in either order. The operator sees swatches, font choices and a list of proposed workflows with reasons.
5. **Gate 2.** The operator approves, removes or adds scenarios. This is the cheapest point to change scope.
6. **Generation.** Workflows, then copy, then templates. Each stage validates its own output before recording completion.
7. **Audit and workbook.** A separate read-only pass produces the validation report; the workbook is built from canonical data plus the report.
8. **Gate 3.** The reviewer reads the workbook and previews. Requested changes re-enter as targeted edits; the manifest determines what must be rebuilt.
9. **Handoff.** Only artifacts with no critical findings are packaged for the target platform, with a go-live checklist.

Interrupting at any point is safe. A new session reads the manifest and continues.

---

## 11. Workflow and Automation Model

### 11.1 Concepts

The canonical model is the smallest set of concepts that every platform studied can express ([§3.4](#34-e-commerce-platforms-and-marketing-automation)).

| Concept | Definition | Why it is separate |
|---|---|---|
| **Trigger** | Exactly one event that starts a run for one subject (a customer, checkout, order, or company) | Every platform allows one trigger reliably; multi-trigger support varies |
| **Entry filter** | Conditions evaluated once, at trigger time | Klaviyo "trigger filters", Omnisend "audience filters" |
| **Guard** | Conditions that must remain true for the run to continue; re-evaluated before every step and immediately before every send | Klaviyo "profile filters"; the basis of check-at-send-time |
| **Exit condition** | A named event or state that ends the run early (for example, order placed) | Explicit in Omnisend, Brevo, Mailchimp; compiled to a guard elsewhere |
| **Step** | `wait`, `send_email`, `branch`, or `exit` | Smallest common step vocabulary |
| **Re-entry policy** | Whether and when the same subject may start a new run | Differs widely by platform; must be explicit |
| **Deduplication key** | The identity that makes two triggers "the same" (for example, `checkout.id`) | Prevents double sends on retried events |
| **Suppression** | Lists and states that block sending regardless of workflow logic | Always the platform's responsibility at run time; declared here |
| **Frequency cap** | A limit across workflows (for example, one marketing email per 16 hours) | Klaviyo Smart Sending, Customer.io message limits |
| **Send window** | Allowed local hours and time-zone rule | Needed for marketing; never applied to transactional or security email |

### 11.2 Workflow specification fields

Each workflow file contains the following. The right column shows where it sits in the schema ([§18](#18-canonical-json-schema-design)).

| Required field | Schema location |
|---|---|
| Workflow identifier | `workflow_id`, `revision` |
| Business objective | `objective` |
| Email category | `legal_class`; per-email `presentation_tier` lives in the plan |
| Trigger event | `trigger.event`, `trigger.subject` |
| Eligibility criteria | `entry.filter` |
| Customer segment | `audience` |
| Sequence of steps | `steps[]`, `start_at` |
| Time delays | `steps[type=wait].duration` |
| Conditional branches | `steps[type=branch].cases[]` |
| Cancellation rules | `exit_conditions[]`, `guard` |
| Suppression and deduplication | `suppression`, `entry.dedupe_key`, `frequency` |
| Re-entry policy | `entry.reentry` |
| Consent requirements | `consent` |
| Personalisation variables | `variables[]` |
| Email template references | `steps[type=send_email].email_id` |
| Expected outcome | `expected_outcome` |
| Integration dependencies | `integration` |
| Validation criteria | `validation` |

### 11.3 Scenario library

The library lives in `email-strategy-planner/references/scenario-library.md`. Each entry carries defaults that the planner may adjust and must justify. Timings marked with a source are vendor recommendations; timings marked [A] are this PRD's assumptions and are flagged for operator confirmation when used.

**B2C and shared scenarios**

| Scenario ID | Trigger event | Default sequence | Exit condition | Legal class | Prerequisites |
|---|---|---|---|---|---|
| `email_verification` | `customer.verification_requested` | 1 email, immediate | Verified | Transactional | Platform sends or exposes the token |
| `password_reset` | `customer.password_reset_requested` | 1 email, immediate | — | Transactional | As above |
| `security_alert` | `customer.security_event` | 1 email, immediate | — | Transactional | Event exists |
| `account_created` | `customer.created` | 1 email, immediate | — | Transactional | Accounts enabled |
| `welcome_series` | `customer.subscribed` | Immediate, +3 days, +4 days [V][KL-10] | Unsubscribed; optionally first order | Commercial | Marketing consent captured |
| `order_confirmation` | `order.placed` | 1 email, immediate | — | Transactional | — |
| `payment_failed` | `payment.failed` | 1 email, immediate; optional reminder +1 day [A] | Payment succeeded | Transactional | Event exists |
| `shipping_updates` | `fulfillment.shipped`, `fulfillment.out_for_delivery`, `fulfillment.delivered` | 1 email each | — | Transactional | Carrier events available |
| `refund_confirmation` | `refund.created` | 1 email, immediate | — | Transactional | — |
| `order_cancelled` | `order.cancelled` | 1 email, immediate | — | Transactional | — |
| `abandoned_checkout` | `checkout.abandoned` | +1 to 4 hours, then +20 to 48 hours; 2 to 3 emails [V][KL-2][BR-6] | Order placed; checkout items unavailable | Commercial | Email captured at checkout; consent basis valid for market |
| `abandoned_cart` | `cart.abandoned` | As above | Order placed | Commercial | Identified visitor; cart events available |
| `browse_abandonment` | `product.viewed` with no cart within window | 1 to 2 emails, first after at least 1 hour [V][KL-11] | Cart created; order placed | Commercial | Identified visitor tracking; marketing consent |
| `post_purchase_thanks` | `order.placed` (first order) | +1 day [V][SH-15] | — | Commercial unless it only confirms and informs | — |
| `review_request` | `fulfillment.delivered` | +7 to 14 days after delivery [A] | Review submitted; order refunded | Commercial in most regimes [U]; see [§12.2](#122-legal-class) | Delivery event or estimated delay |
| `cross_sell` | `order.placed` | +14 days [A] | Order placed for recommended item | Commercial | Recommendation data source defined |
| `replenishment` | `order.placed` for consumable SKU | A few days before expected run-out, e.g. day 25 of a 30-day supply [V][KL-13] | Reorder placed | Commercial | Consumption period supplied by business |
| `winback` | `customer.inactive` (derived) | First email slightly after the average repurchase cycle; 3 emails [V][KL-12] | Order placed | Commercial | Order history available |
| `back_in_stock` | `inventory.back_in_stock` | 1 email, immediate | Item purchased | Commercial (requested notification) | Sign-up capture exists |
| `price_drop` | `price.dropped` | 1 email, immediate | Item purchased | Commercial | Platform trigger or price feed |
| `loyalty_referral` | `loyalty.tier_changed`, `referral.completed` | 1 email each | — | Commercial | Programme rules `user_provided` |
| `birthday` | `customer.birthday` (date-based) | 1 email on the date | — | Commercial | Date collected with consent |
| `sunset` | `customer.unengaged` (derived) | 1 to 2 emails, then suppress [A] | Engagement | Commercial | Engagement data available |

**B2B scenarios**

| Scenario ID | Trigger event | Default sequence | Exit condition | Legal class | Prerequisites |
|---|---|---|---|---|---|
| `b2b_account_request_received` | `b2b.account_requested` | 1 email, immediate | — | Transactional | Request form exists |
| `b2b_account_approved` | `b2b.account_approved` | 1 email, immediate; onboarding +2 days [A] | — | Transactional (first); commercial (onboarding) | Approval process defined |
| `b2b_quote_followup` | `b2b.quote_sent` | +2 business days, +5 business days [A] | Quote accepted, declined or expired | Commercial; consent basis differs for corporate recipients | Quote lifecycle events |
| `b2b_wholesale_inquiry` | `b2b.inquiry_received` | Acknowledgement immediate; follow-up +3 business days [A] | Reply received; account created | First transactional, follow-up commercial | Inquiry capture |
| `b2b_payment_reminder` | `invoice.due_soon`, `invoice.due`, `invoice.overdue` | −3 days, due date, +7 days [A] | Invoice paid | Transactional | Payment terms data |
| `b2b_reorder_reminder` | `order.placed` (recurring buyer) | Based on account reorder cycle | Order placed | Commercial | Order cadence data |
| `b2b_lead_nurture` | `lead.captured` | 3 to 5 emails over 3 to 4 weeks [A] | Account requested; unsubscribed | Commercial | Lead capture with consent basis |

No vendor in scope publishes B2B timings [U]. Every [A] timing above is surfaced at Gate 2.

### 11.4 Event catalogue

Canonical event names are lower-case `object.action`. The catalogue lives in `kit/catalogue/events.json` and maps each event to its platform sources. Extract:

| Canonical event | Shopify | WooCommerce | Segment e-commerce v2 | Notes |
|---|---|---|---|---|
| `order.placed` | webhook `orders/create`; Flow "Order created" | `order.created` webhook [U]; AutomateWoo "Order Created" | `Order Completed` | Native everywhere |
| `order.paid` | `orders/paid` | AutomateWoo "Order Paid" | — | |
| `fulfillment.shipped` | `fulfillments/create`; "Order fulfilled" | Order status "Completed" | — | WooCommerce core has no carrier events |
| `fulfillment.delivered` | `fulfillment_events/create` | Not native | — | Often needs a carrier integration |
| `refund.created` | `refunds/create` | "Order Refunded" | `Order Refunded` | |
| `checkout.started` | `checkouts/create` | Not native | `Checkout Started` | |
| `checkout.abandoned` | Flow "Customer abandons checkout" (10 minutes after email capture) | AutomateWoo "Cart Abandoned" | Derived | **Derived event**: absence of `order.placed` within a window |
| `cart.abandoned` | Messaging "Recover abandoned cart" | AutomateWoo "Cart Abandoned" | Derived | Derived |
| `product.viewed` | Flow "Customer left online store without making a purchase" | Not native | `Product Viewed` | Needs identified tracking |
| `customer.created` | `customers/create` | "Customer Account Created" | — | |
| `customer.subscribed` | `customers_email_marketing_consent/update`; Flow "Customer subscribed to email marketing" | Plugin-dependent | — | |
| `inventory.back_in_stock` | Flow "Product variant back in stock" | Experimental in core | — | |
| `invoice.due` | Flow "Payment schedule is due" | Not native | — | Shopify B2B |
| `b2b.account_requested` | Company account request | Plugin-dependent | — | |

Shopify and Segment rows [V][SH-6][SH-11][DT-24]; WooCommerce rows [V][WC-3] except where marked.

Each event has one of three availability classes on a given platform:

- **native** — the platform emits it and can trigger on it;
- **derivable** — it can be computed from native events plus a timer (all "abandoned" and "inactive" events);
- **custom** — the storefront must emit it.

A workflow whose trigger is `custom` on the target platform is still generated, but its integration section lists the instrumentation work and the workflow is marked `blocked_on_integration` until the operator accepts it.

### 11.5 How conditions run without AI

A static workflow needs three run-time capabilities: a timer, a state check, and a send. None requires a model. Where they run depends on the target.

| Execution pattern | Timer and conditions provided by | When to use |
|---|---|---|
| **P1 — Platform-native** | Shopify Messaging / Flow, AutomateWoo, WooCommerce core emails | The platform has the trigger and the email action |
| **P2 — ESP flow engine** | Klaviyo, Omnisend, Brevo, Mailchimp, Customer.io, ActiveCampaign, Resend Automations | The store already uses an ESP with flow support and receives the store's events |
| **P3 — Durable function runtime** | Inngest, Trigger.dev, Upstash Workflow, Vercel Workflows, Cloudflare Workflows, or a database job queue | Custom or headless storefront with a delivery-only provider (SES, Postmark, Resend API) |

**Mandatory semantics for every pattern: guard at send.** Immediately before each `send_email` step, the runtime re-evaluates:

1. the workflow's `guard` and `exit_conditions` (for example, has an order been placed for this checkout?);
2. the recipient's consent state for the workflow's legal class;
3. suppression (unsubscribed, bounced, complained);
4. the frequency cap and send window, where declared.

If any check fails, the step is skipped and the run exits with a recorded reason.

Cancel-on-event (Inngest `cancelOn`, a wait-for-event step with a timeout branch) is an optimisation layered on top. It is not sufficient alone, because cancellation events can be lost or arrive late, and Inngest cancellation takes effect only between steps [V][RT-1]. The guard-at-send rule is this PRD's analysis [R], not a vendor statement.

**P3 reference shape** (illustrative, expressed as pseudocode so that it is runtime-neutral):

```text
on event checkout.abandoned (dedupe by checkout.id):
    for each step in workflow.steps:
        wait:        durable_sleep(step.duration)
        send_email:  state = load(order_for_checkout, consent, suppression)
                     if not guard(state): exit("guard_failed")
                     send(template = step.email_id, data = resolve(variables),
                          idempotency_key = f"{workflow_id}:{step.id}:{checkout.id}")
        branch:      goto first case whose condition holds, else default
```

A generic interpreter of this shape, reading the canonical JSON, is a possible Phase 6 deliverable. It contains no AI and is not part of the generation system.

### 11.6 What the platform handles versus what needs extra infrastructure

| Capability | Shopify (native) | WooCommerce (core) | WooCommerce + AutomateWoo | ESP flow engine | Delivery-only API |
|---|---|---|---|---|---|
| Order and account transactional email | Yes | Yes | Yes | Usually via integration | Storefront code |
| Abandoned checkout sequence | Yes (Messaging) | No | Yes | Yes | Needs P3 runtime |
| Delays and conditions | Flow (max 90 days) | No | Yes (workflow-level timing) | Yes | Needs P3 runtime |
| Stop on purchase | Built into recovery automations | — | Rules / clear queue | Filter or exit condition | Guard at send |
| Marketing consent state | Yes | Plugin-dependent | Opt-in mode | Yes | Storefront database |
| Suppression, bounces, complaints | Yes | Depends on mailer | Depends on mailer | Yes | Provider suppression list plus storefront |
| One-click unsubscribe headers | Yes for marketing email [U] | Mailer-dependent | Mailer-dependent | Yes [U per vendor] | Sender must add them |
| B2B payment reminders | Yes (Flow) | No | Custom | Custom events | Needs P3 runtime |

---

## 12. Email Classification System

Every planned email receives two independent labels. Neither is derived from the other.

### 12.1 Two axes

```mermaid
flowchart LR
    E[Planned email] --> L{Legal class}
    E --> P{Presentation tier}
    L --> L1[transactional]
    L --> L2[commercial]
    P --> T1[T1 minimal transactional]
    P --> T2[T2 branded lifecycle]
    P --> T3[T3 rich promotional]
    P --> T4[T4 plain-text style]
    L2 -.footer, unsubscribe, consent.-> R[Compliance requirements]
    L1 -.no promo blocks.-> R
```

A plain, personal-looking win-back email is `commercial` + `T4`. A branded order confirmation is `transactional` + `T1`. The combination `transactional` + `T3` is prohibited.

### 12.2 Legal class

**Definition.** An email is `transactional` when its primary purpose is to complete, confirm or service a transaction or account the recipient already has, or to protect their security. Everything else is `commercial`.

**Decision procedure** (applied in order; first match wins):

| # | Test | Result |
|---|---|---|
| 1 | Does the email deliver a security or authentication function (one-time code, verification, password reset, security alert)? | `transactional` |
| 2 | Does it confirm or report the status of an order, payment, shipment, refund, return, subscription or invoice that already exists? | `transactional`, subject to test 5 |
| 3 | Does it give legally or contractually required information about an existing relationship (policy change, recall, account notice)? | `transactional`, subject to test 5 |
| 4 | Does it invite, encourage or remind the recipient to buy, return, review, refer or engage? | `commercial` |
| 5 | **Mixed-content test.** Does the subject line promote something, or does any promotional block appear before the transactional content, or does promotional content make up a substantial part of the body? | `commercial` |
| 6 | None of the above | `commercial` (the safe default) |

Tests 4 and 5 implement the US "primary purpose" rule and the UK "actively promotes" rule [V][LG-1][LG-4]. Abandoned-cart, browse-abandonment, win-back, cross-sell and review-request emails are classed `commercial`; the FTC guide does not name them individually, so this is a conservative reading [U].

**Default policy [R]:** transactional emails contain no promotional blocks. If the operator explicitly wants a cross-sell block in an order confirmation, the email is reclassified `commercial`, gains the commercial footer, and the change is surfaced at Gate 2.

**Consent basis per market.** Legal class alone does not determine whether an email may be sent. The planner looks up each target market in `references/compliance-matrix.md` and records a `consent_basis` per workflow:

| Market | Commercial email to consumers | Commercial email to businesses | Transactional email | Evidence |
|---|---|---|---|---|
| US | No prior consent; opt-out, postal address, honest subject | Same — no B2B exception | No unsubscribe required | [V][LG-1] |
| UK | Consent, or soft opt-in for own similar products where details were obtained while selling or negotiating to sell | Corporate subscribers: no consent needed; identity and opt-out required. Sole traders are treated as individuals. | Permitted; must not promote | [V][LG-3][LG-4] |
| Germany | Prior express consent, or the four-condition existing-customer exception | Same statute applies | Permitted | [V][LG-2] |
| EU (general) | Consent or existing-customer soft opt-in; member states vary for legal persons | Varies by member state | Permitted | [U][LG-8] |
| Canada | Express or implied consent (purchase within 2 years, inquiry within 6 months); identification; unsubscribe | Narrow exemption only where organisations have a relationship and the message concerns the recipient's activities | Exempt from consent, but identification and unsubscribe still required | [V][LG-5][LG-6] |
| Australia | Express or inferred consent; identification; unsubscribe | Same | — | [U][LG-9] |

Consequences encoded in the planner:

- An `abandoned_checkout` workflow targeting Germany or Canada is generated with `consent.basis = express_opt_in` and a guard requiring it, and is flagged for human legal review.
- A workflow targeting Canada adds identification and unsubscribe elements to transactional emails as well.
- Markets with [U] rules always produce a `needs_confirmation` flag.

The generator applies these recorded rules. It does not give legal advice, and the completion report says so.

### 12.3 Presentation tier

| Tier | Purpose | Maps to brief category |
|---|---|---|
| **T1 — Minimal transactional** | The reader must find one fact or take one action immediately | A |
| **T2 — Branded lifecycle** | Relationship-building with moderate visual identity | B |
| **T3 — Rich promotional** | Showcasing products or an offer | B |
| **T4 — Plain-text style** | Reads as a message from a person | C |

**Selection rules** (applied in order; first match wins):

| # | Condition | Tier |
|---|---|---|
| 1 | The email carries a security or authentication function | T1 |
| 2 | Legal class is `transactional` | T1 |
| 3 | The sender persona is a named person or team, **and** the desired action is a reply or one low-effort action, **and** no product imagery is needed | T4 |
| 4 | The email's primary content is an offer or product showcase with two or more product or visual modules, **and** the offer details are `user_provided`, **and** verified product imagery is available | T3 |
| 5 | Otherwise | T2 |

**Modifiers** (applied after the rules):

| Modifier | Effect |
|---|---|
| Business model is B2B | T3 becomes T2; sales follow-ups (quote, inquiry, nurture) become T4 |
| Urgency is high (payment failed, expiring quote) | Cap at T2 |
| No verified imagery or logo | Cap at T2 |
| Operator design direction is "minimal" | Cap at T2 |
| Email is step 3 or later in a recovery or win-back sequence | T4 is permitted as a deliberate change of register; planner records the reason |

The inputs to these rules (`function`, `sender_persona`, `desired_action`, `urgency`, `module_count`, `has_offer`) are fields in the plan, so the classification is reproducible and auditable.

### 12.4 Tier constraints

| Constraint | T1 | T2 | T3 | T4 |
|---|---|---|---|---|
| Layout | Single column | Single column, optional two-column product row | Single column with multi-column modules that stack | Single column, left-aligned text |
| Header | Small logo or wordmark | Logo, optional hero | Logo, hero | None or text wordmark |
| Images | Logo only; optional order item thumbnails | Up to 3 | Up to 8 | None (optional signature) |
| Calls to action | 1 primary | 1 primary, 1 secondary | 1 primary, up to 3 secondary | 1 text link or "just reply" |
| Motion | None | Optional single animated GIF with static first frame | Optional GIF; CSS enhancement for Apple Mail | None |
| Promotional blocks | Prohibited | Allowed | Allowed | Allowed in prose |
| Compiled HTML budget | 40 KB | 70 KB | 90 KB | 20 KB |
| Colour use | Neutral surface, brand colour on button and links only | Brand palette | Full palette | Text colours only |

The budgets are this PRD's targets [R], set below Gmail's clipping threshold of about 102 KB [V][EM-11] to leave room for link rewriting by the sending platform.

---

## 13. Website and Design-System Extraction

### 13.1 Pipeline

```mermaid
flowchart TD
    U[URL] --> S[Snapshot script: Playwright, desktop + mobile]
    S --> A1[site-snapshot.json: computed styles, custom properties, fonts, logo candidates, JSON-LD]
    S --> A2[Screenshots: full page + header, hero, product card, button, footer]
    A1 --> PR[Platform reader: Shopify / WordPress custom properties]
    A1 --> R[Role assignment by the model, using data + screenshots]
    PR --> R
    A2 --> R
    DS[Supplied design system or brand guide] -->|takes priority| R
    R --> B[brand.tokens.json]
    B --> D[Email derivation rules]
    D --> E[email.tokens.json]
    E --> C[Deterministic checks: static values, contrast, fallbacks]
    C --> TH[Generated theme.mjml + swatch preview]
```

### 13.2 What is deterministic and what is judgment

| Step | Performed by | Reason |
|---|---|---|
| Loading pages, reading computed styles, collecting custom properties, taking screenshots | Toolkit snapshot script | The model cannot read computed styles; WebFetch cannot either [V][CC-7] |
| Counting colour and font usage, converting colour spaces, computing contrast | Toolkit | Arithmetic |
| Deciding which colour is "primary", which element is the canonical button, what the brand personality is | Model, looking at screenshots and data | Judgment about meaning |
| Choosing a fallback font stack | Model, from a reference table, recorded with reason | Judgment constrained by a table |
| Checking the result is email-safe | Toolkit | Rules |

### 13.3 Snapshot method

Primary path [R]: a toolkit script using the Playwright library, headless Chromium, invoked from the shell. It is identical in both harnesses and returns a compact JSON file rather than page content in the model's context.

For each sampled page, at 1280 px and 390 px widths:

1. Load the page and wait for network idle; dismiss nothing, click nothing.
2. Collect `:root` and `body` custom properties.
3. For a fixed list of roles — page background, body text, headings h1 to h3, links, primary button, secondary button, header, footer, product card, price, badge, input — locate candidate elements by selector heuristics and record computed `color`, `background-color`, `font-family`, `font-size`, `font-weight`, `line-height`, `letter-spacing`, `text-transform`, `border`, `border-radius`, `padding`, and `box-shadow`.
4. Record loaded font faces (`document.fonts`) and their sources.
5. Collect logo candidates: header `<img>` or inline SVG, JSON-LD `Organization.logo`, `apple-touch-icon`, `og:image`, favicon; save files and dimensions.
6. Collect JSON-LD blocks, `<html lang>`, meta description, manifest `theme_color`.
7. Take a full-page screenshot and element screenshots for header, hero, first product card, primary button and footer.

**Alternatives when the script cannot run**

| Situation | Fallback |
|---|---|
| Codex with network disabled | Operator enables `network_access` for the workspace, or runs the snapshot command themselves and commits the output [V][CX-13] |
| Chromium cannot launch in the sandbox | Playwright MCP or Chrome DevTools MCP configured in the harness [V][CX-16][DT-3][DT-4]; or Codex desktop app browser; or Claude in Chrome [V][CX-15][CC-8] |
| Site blocks automation | Operator supplies screenshots and a brand guide; extraction proceeds from those with reduced confidence |
| No browser at all | Static HTML and CSS fetch; all tokens marked `low` confidence; operator confirmation required |

Whether headless Chromium launches inside the Codex sandbox was not confirmed [U]; this is a Phase 2 verification item.

**Platform readers.** When the platform is detected, a reader maps known custom properties to roles: Dawn-family `--color-button`, `--color-foreground`, `--font-heading-family`, `--buttons-radius` (RGB triplets; both current and pre-v10 `--color-base-*` naming) [V][DT-9]; WordPress `--wp--preset--color--*` and `--wp--preset--font-family--*` [V][DT-11]. Third-party themes differ, so reader output is a hint that must agree with computed styles to gain `high` confidence.

**Conduct.** The script reads public pages only, respects `robots.txt` disallow rules for the paths it visits, caps at eight pages, identifies itself with a generic user agent, and never submits forms. Site terms of service are the operator's responsibility; the orchestrator states this before the first run.

### 13.4 Brand tokens

`brand.tokens.json` uses the Design Tokens Community Group format (2025.10) [V][DT-14]: `$value`, `$type`, `$description`, `$extensions`. Provenance is stored under the extension key `dev.emailkit`:

```json
{
  "color": {
    "action": {
      "primary": {
        "$type": "color",
        "$value": { "colorSpace": "srgb", "components": [0.118, 0.227, 0.541], "hex": "#1e3a8a" },
        "$extensions": { "dev.emailkit": {
          "source": "computed", "selector": "button.product-form__submit",
          "page": "/products/sample", "confidence": "high",
          "corroborated_by": ["--color-button"] } }
      }
    }
  },
  "font": {
    "heading": {
      "$type": "fontFamily",
      "$value": ["Fraunces", "serif"],
      "$extensions": { "dev.emailkit": { "source": "computed", "selector": "h1",
        "webfont": { "provider": "google", "weights": [600] }, "confidence": "high" } }
    }
  }
}
```

Token groups: `color` (surface, text, action, accent, border, feedback), `font` (heading, body, mono), `size` (type scale), `weight`, `lineHeight`, `radius`, `space`, `border`, `button` (composite: fill, text, radius, padding, weight, transform), `logo` (variants, dimensions, clear background), `imagery` (aspect ratios, corner treatment, background style), `layout` (content width, grid, hero pattern), and `personality` (three to five adjectives with the evidence that supports each).

Confidence is `high` (computed value corroborated by a second signal), `medium` (single computed signal), `low` (inferred from screenshot or static CSS), or `default`.

### 13.5 Email derivation rules

`email.tokens.json` is a separate file. Each token records `derived_from` and `transform`.

| Web value | Email token rule | Reason |
|---|---|---|
| Any colour (`oklch`, `color-mix`, variables, alpha) | Convert to opaque sRGB hex; alpha is flattened against its background | CSS variables and modern colour functions are unsupported in Gmail and Outlook [V][EM-8] |
| `rem`, `em`, `clamp()`, `vw` | Resolve to px at the desktop snapshot; clamp body text to 14–18 px, minimum 16 px on mobile | `rem` fails in Outlook on Windows and Yahoo [V][EM-8]; size guidance [V][EM-19] |
| Web font | Keep as first choice only where the client supports it; append a metric-similar system stack and a generic family | `@font-face` unsupported in Gmail, Outlook.com, Yahoo [V][EM-8] |
| Line height | Unitless ratio converted to px for Outlook | Word engine handling [U] |
| Border radius | Keep; cap at 24 px; mark as "square in Outlook on Windows" unless a VML button is used | `border-radius` unsupported in the Word engine [V][EM-8] |
| Box shadow, gradients, backdrop effects | Drop; substitute a border or solid fill | Unsupported in Outlook; gradients unsupported in Outlook and Yahoo [V][EM-8] |
| Spacing scale | Snap to a 4 px grid; map to MJML padding values | Predictable table layout |
| Page width | Content width 600 px | Common guidance [U] |
| Button | Table-cell "bulletproof" button with fill, text colour, padding, radius | Works without background images |
| Logo | Raster PNG at 2× display size, explicit width, transparent background only if it survives dark inversion; otherwise a padded light-background variant | SVG is rasterised or unsupported in major clients [V][EM-8] |
| Dark mode | A derived dark palette for clients that honour `prefers-color-scheme`; all colour pairs also checked for legibility under forced inversion | Three client behaviours [V][EM-15] |

**Contrast.** For every text/background pair, the toolkit computes the WCAG ratio [V][DT-16]. Pairs below 4.5:1 for body text or 3:1 for large text and interface components are adjusted by darkening or lightening the text colour in small steps until they pass, and the adjustment is recorded with the original value.

**Font fallback selection.** A reference table maps font classifications (geometric sans, humanist sans, grotesque, transitional serif, slab, monospace) to stacks built from fonts present on Windows, macOS, iOS and Android. The model classifies the brand font from its name and the screenshot, selects the stack, and records the reason.

### 13.6 Defaults and uncertainty

When a token cannot be extracted, the extractor uses the neutral default set in `design-system-extractor/assets/default-email-tokens.json` (dark grey text on white, system sans-serif, a 4 px radius button in the nearest extracted brand colour or dark grey). Every default is marked `confidence: "default"` and listed in the completion report and on the workbook's Brand Design Tokens sheet with status "Needs confirmation".

### 13.7 Outputs

- `design/brand.tokens.json`
- `design/email.tokens.json`
- `design/theme.mjml` — generated deterministically from the email tokens ([§14.3](#143-theme-indirection))
- `design/token-preview.html` and `.png` — swatches, type specimens, button samples
- `design/extraction-notes.md` — conflicts, adjustments, defaults, open questions

---

## 14. Email Template Generation Architecture

### 14.1 Framework decision

| Criterion | MJML 5 | Hand-written tables | Maizzle 6 | React Email 6 |
|---|---|---|---|---|
| Authoring surface for a model | Small tag set | Large, error-prone | Tailwind + Vue single-file templates (rewritten June 2026) | JSX components |
| Outlook handling | Generated automatically [U] | Manual | Manual with helpers | Component-level |
| Validator the harness can loop on | Yes — strict mode refuses to render on error [V][EM-3] | No | Build errors only | Type errors only |
| Placeholder pass-through | Documented: `mj-raw`, `templateSyntax` [V][EM-3] | Native | Needs `v-pre` or `<Raw>` around every tag [V][EM-6] | React escapes quotes and angle brackets [V][EM-5]; likely corrupts logic tags [U] |
| Static HTML output | Primary purpose | Native | Primary purpose | Secondary path [V][EM-4] |
| Install footprint | 5 direct dependencies | None | 46 dependencies | 20 direct dependencies plus React |
| Model familiarity | High, syntax stable since 2018 | High | Low for v6 syntax [U] | High, but for render-at-send use |
| Determinism | Deterministic compile | N/A | Deterministic build | Deterministic render |

**Decision [R]:** MJML 5.x, version-pinned, compiled with `validationLevel: strict`, minification off, beautify off. Hand-written table HTML is permitted inside `mj-raw` for specific patterns from a vetted snippet library (for example, VML-backed buttons). MJML 6 is in alpha and is not adopted.

### 14.2 Build pipeline

```mermaid
flowchart LR
    C[content.json] --> M[Model writes source.mjml using tier layout + snippet library]
    L[Tier layout skeleton] --> M
    TH[theme.mjml] -->|mj-include| X[Toolkit: MJML compile, strict]
    M --> X
    X --> H[email.html]
    C --> TXT[Toolkit: plain-text renderer] --> T[email.txt]
    H --> LINT[Toolkit: lint + size + placeholder checks]
    LINT -->|errors| M
    LINT -->|pass| PV[Toolkit: fixture render + screenshots]
```

The model writes MJML. The toolkit compiles, lints and renders. The loop between "lint" and "model" is bounded at three attempts per email; after that the email is recorded as failed with the remaining findings.

### 14.3 Theme indirection

Per-email MJML sources do not contain literal colours, fonts or sizes. They reference classes (`mj-class="btn-primary"`, `mj-class="h1"`, `css-class="surface"`). The values come from `design/theme.mjml`, which the toolkit generates from `email.tokens.json` as `mj-attributes`, `mj-style` and `mj-font` blocks.

Consequence: when typography or colour tokens change, the toolkit regenerates `theme.mjml` and recompiles every template **without any model involvement**. The model is needed again only if a token change requires structural edits, which the linter detects (for example, a longer fallback font causing a button label to wrap).

`mj-include` is ignored by default in MJML 5 and must be enabled with `allowIncludes` [V][EM-3]. The toolkit enables it and restricts include paths to the store's `design/` directory.

### 14.4 Placeholder syntax

There is no cross-provider standard for placeholders [U], and escaping defaults differ [V][DL-6][DL-8][EM-25]. Templates are therefore authored in one neutral syntax and transpiled.

**Neutral syntax: a restricted Liquid subset.** Liquid is chosen as the base because Shopify and Customer.io use it natively, LiquidJS can render it locally for previews, and it is readable in a review.

| Construct | Allowed form | Notes |
|---|---|---|
| Output | `{{ customer.first_name }}` | Path must exist in the variable registry |
| Default | `{{ customer.first_name \| default: "there" }}` | Default text comes from the content file |
| Formatting filters | `money`, `date: "<format id>"`, `upcase`, `truncate: n` | Allow-list only |
| URL context | `{{ cart.recovery_url \| url }}` | Marks a value used as a whole URL |
| Conditional | `{% if order.tracking_url %} … {% else %} … {% endif %}` | Presence, boolean, or one comparison to a literal |
| Loop | `{% for item in order.line_items limit: 5 %} … {% endfor %}` | Only over registry variables of type `array` |
| Raw HTML | Not available in the neutral syntax | A variable is HTML only if the registry declares `trusted_html: true` |

Everything else in Liquid (assignments, captures, includes, arbitrary filters, nested logic beyond two levels) is rejected by the placeholder linter.

**Semantics: escaped by default.** In the neutral syntax, every output is HTML-escaped unless the registry marks it `trusted_html`. The transpiler makes this true on each target:

| Target | Output form | Escaping action taken by the transpiler |
|---|---|---|
| Shopify Liquid | `{{ customer.first_name \| default: "there" \| escape }}` | Adds `escape`; maps variable paths to Shopify objects |
| Klaviyo | `{{ first_name\|default:'there' }}` | Django-style engine escapes by default [V][SEC-2]; whether Klaviyo keeps that default is undocumented [U], so a test send is on the checklist |
| Handlebars (SendGrid) | `{{customer.first_name}}`, `{{#if}}`, `{{#each}}` | Escaped by default [V][EM-25] |
| Handlebars (Amazon SES) | Same syntax | SES does not escape [V][DL-6]; handoff states that values must be escaped by the sending code, and lists the variables affected |
| Postmark (Mustachio) | `{{ customer.first_name }}` | Escaped by default [V][DL-8] |
| Brevo | `{{ contact.FIRSTNAME }}` / `{{ params.x }}` | Undocumented [U]; test send on checklist |
| Mailchimp | `*\|FNAME\|*`, `*\|IF:…\|*` | Limited logic; loops over line items are not expressible in merge tags [U]; affected templates are flagged |
| Resend templates | `{{{FIRST_NAME}}}` | No logic; maximum 50 variables [V][EM-28]; escaping undocumented. Conditional and loop content must be rendered by the sending code. |
| WooCommerce | `{order_number}` style placeholders or PHP template tags | Emitted as a PHP template override with `esc_html()` / `esc_url()` |

Transpilation is deterministic. If a template uses a construct the target cannot express, the transpiler fails that template with a specific message rather than emitting an approximation.

### 14.5 Variable registry

Each workflow declares its variables; each email lists the subset it uses.

| Field | Purpose |
|---|---|
| `path` | Canonical name, for example `order.line_items[].title` |
| `type` | `string`, `number`, `money`, `date`, `url`, `boolean`, `array`, `object` |
| `required` | If true, the email must not send when it is missing |
| `fallback` | Text used when optional and missing |
| `source` | `event`, `customer_profile`, `store`, `computed` |
| `pii` | `none`, `personal`, `sensitive` |
| `context` | Where it may appear: `html_text`, `html_attr`, `url`, `subject` |
| `trusted_html` | Default false |
| `example` | Synthetic value used in fixtures and previews |
| `platform_map` | Target-specific name, filled by the handoff stage |

### 14.6 Motion and interactivity

Facts: JavaScript does not run in email clients [U — no client documents support; Mailpit scores `<script>` as unsupported everywhere [V][EM-20]]. CSS animation and transitions work in Apple Mail only [V][EM-8]. Animated GIF is supported everywhere except older Outlook on Windows, which shows a static frame [V][EM-8]. `:hover` works in Gmail web, Apple Mail and Yahoo but not on mobile Gmail or in Outlook on Windows [V][EM-8]. AMP for Email requires per-sender registration with Google and is unsupported by Apple Mail and Outlook [V][EM-14].

**Policy**

| Technique | Use | Conditions |
|---|---|---|
| Static design quality (type, spacing, colour, imagery) | Always | This is where refinement comes from |
| Hover states on buttons and links | T2, T3 | Pure enhancement; no information depends on it |
| CSS fade or slide-in on hero | T3 only | Inside `@media (prefers-reduced-motion: no-preference)`; the un-animated state is the complete design |
| Animated GIF | T2, T3, at most one per email | First frame is a complete, meaningful image; under 500 KB [R]; no flashing between 2 and 55 Hz [V][EM-19]; descriptive alt text; supplied by the business or built from supplied assets |
| Countdown timers, live content images | Not generated | Require a third-party runtime service |
| AMP for Email, embedded video, forms | Not generated | Poor support; out of scope for static templates |
| JavaScript | Never | Does not execute |

The generator does not create animated assets itself in this phase. It specifies them (dimensions, frame content, fallback frame) in the content file when the plan calls for one, and uses a static image until the asset is supplied.

### 14.7 Asset handling

Email images need absolute public HTTPS URLs. The generator:

- references images already hosted by the store (logo, product images) by their verified URLs and records them in `assets-manifest.json`;
- writes any new or converted assets (for example, a PNG conversion of an SVG logo) to `assets/` and marks them `needs_hosting`;
- never embeds base64 images and never links to third-party image hosts.

Product images inside templates are placeholders resolved at send time (`{{ item.image_url | url }}`), with fixed width and height attributes and alt text from `{{ item.title }}`.

---

## 15. Agent Skills Architecture

### 15.1 Layers

```mermaid
flowchart TB
    subgraph Harness["AI coding harness (Claude Code or Codex)"]
        O[ecommerce-email-automation<br/>orchestrator skill]
        subgraph Stage[Stage skills]
            S1[business-discovery]
            S2[website-analyzer]
            S3[design-system-extractor]
            S4[email-strategy-planner]
            S5[email-workflow-generator]
            S6[email-copywriter]
            S7[email-template-builder]
            S8[email-quality-auditor]
            S9[excel-report-builder]
            S10[integration-handoff]
        end
    end
    subgraph Kit["Deterministic toolkit (kit)"]
        K1[schemas]
        K2[validators and linters]
        K3[MJML compile, transpile, preview]
        K4[manifest and hashing]
        K5[workbook writer]
    end
    subgraph Out["outputs / store_id"]
        A[Canonical artifacts + manifest.json]
    end
    O --> Stage
    Stage -->|shell commands| Kit
    Stage -->|read / write| Out
    Kit -->|read / write| Out
```

- **Skills** hold judgment: what to look for, how to decide, what good output is, when to stop and ask.
- **The toolkit** holds mechanics: validate, compile, hash, convert, render. It reports facts and performs transforms. It contains no workflow logic beyond computing which artifacts are stale, and it never calls a model.
- **Artifacts** are the only channel between skills.

### 15.2 Skill decomposition

The brief proposed thirteen skills. The recommended set is eleven.

| Proposed | Decision | Reason |
|---|---|---|
| `business-discovery` | Keep | Owns the profile and the provenance rules |
| `website-analyzer` | Keep | Owns the snapshot; the only stage that needs network and a browser, so isolating it isolates the harness differences |
| `design-system-extractor` | Keep | Owns both token files |
| `email-strategy-researcher` | **Merge** into `email-strategy-planner` | Scenario selection and classification are one decision made with the same inputs and produce one artifact (the plan) |
| `email-classifier` | **Merge** into `email-strategy-planner`; rules become a shared reference | Classification is a decision table, not a stage. Kept as `references/classification-rules.md`, also read by the auditor |
| `email-workflow-generator` | Keep | Owns canonical workflow JSON |
| `workflow-json-exporter` | **Merge** into `email-workflow-generator` | The canonical format is already JSON; a separate exporter would only copy it. Platform-specific output belongs to `integration-handoff` |
| `email-copywriter` | Keep | Owns content files; different expertise and inputs from template building |
| `email-template-builder` | Keep | Owns MJML, HTML, text and previews |
| `email-compatibility-auditor` | **Merge** into `email-quality-auditor`; checks become toolkit commands | The compatibility checks are deterministic. The builder runs them as a self-check; the auditor runs the same commands as an independent gate |
| `excel-report-builder` | Keep | Owns the workbook |
| `email-quality-auditor` | Keep, strictly read-only | Independent verification must not share a step with production |
| `integration-handoff` | Keep | Owns target-specific output |
| — | **Add** orchestrator `ecommerce-email-automation` | As specified in the brief |

Skills considered and rejected: a separate `manifest-manager` (it is a toolkit command, not judgment) and per-platform handoff skills (one skill with per-target reference files loads only the target it needs).

### 15.3 Shared knowledge and tools

The Agent Skills spec expects a skill's file references to stay within its own folder [V][AS-1]. Three kinds of shared material exist, handled differently:

| Shared material | Location | Rationale |
|---|---|---|
| Schemas, catalogues, scripts | `kit/` at the workspace root | Single copy; versioned once; every skill states the dependency in its `compatibility` field |
| Knowledge used by two skills (classification rules, compliance matrix, compatibility rules) | Owned by one skill's `references/`; the second skill is told the workspace-relative path | Avoids duplicate copies that drift; acceptable because the skills ship together |
| Per-skill knowledge | That skill's `references/` and `assets/` | Standard progressive disclosure |

**Trade-off recorded:** this makes the skills a bundle rather than eleven fully standalone folders. A skill copied alone into another repository will not work without `kit/`. The alternative — vendoring schemas and scripts into every skill — gives true standalone installs at the cost of eleven copies to keep in sync. The bundle is recommended for v1 [R]; distribution as a plugin, which both harnesses support [V][CC-10][CX-10], is the path to one-step installation later.

### 15.4 Conventions for every skill

1. **Frontmatter** uses only spec keys: `name`, `description`, `license`, `compatibility`, `metadata`. `metadata` carries `version`, `stage`, and `short-description`.
2. **Description** is written in the third person and states what the skill does and when to use it, including the artifact names a user would mention.
3. **Body structure** is fixed: Purpose, When to use, Inputs, Outputs, Procedure, Validation, Failure handling, Human approval, Definition of done. The essential procedure appears first, within the first 5,000 tokens, so it survives context compaction [V][CC-1].
4. **Paths** are workspace-relative. No harness-specific substitutions (`$ARGUMENTS`, `${CLAUDE_SKILL_DIR}`) and no named harness tools. Instructions describe actions ("run this command", "open this file", "ask the operator").
5. **Preflight**: each skill begins by running `node kit/cli.mjs manifest status --stage <stage>` to confirm its inputs exist and are approved.
6. **Completion**: each skill ends by running its validation command and then `node kit/cli.mjs manifest record --stage <stage>`. A stage that did not validate is recorded as `failed`, never `complete`.
7. **No side effects outside** `outputs/<store_id>/`.
8. **Codex-specific settings** go in `agents/openai.yaml`; Claude Code-specific behaviour, if ever needed, goes in a plugin manifest or project settings — never in `SKILL.md`.

---

## 16. Skill Registry and Individual Skill Specifications

Summary registry. Full specifications — metadata, procedures, validation checklists, failure recovery, acceptance tests — are in [`SKILLS_BLUEPRINT.md`](./SKILLS_BLUEPRINT.md).

| # | Skill | Responsibility | Reads | Writes | Human gate | Needs network |
|---|---|---|---|---|---|---|
| 0 | `ecommerce-email-automation` | Resolve mode, sequence stages, enforce gates, resume, report | `manifest.json`, all reports | `manifest.json` (via toolkit), `reports/completion-report.md` | Enforces all three | No |
| 1 | `business-discovery` | Normalise the brief; record facts with provenance; collect missing mandatory inputs | Brief, `site/site-snapshot.json` (if present) | `business-profile.json` | Gate 1 | No |
| 2 | `website-analyzer` | Snapshot the site; detect platform; extract evidenced public facts | URL | `site/**` | — | **Yes** |
| 3 | `design-system-extractor` | Produce brand tokens and email tokens | `site/**`, supplied brand assets | `design/**` | Confirmation of defaults and low-confidence tokens | No |
| 4 | `email-strategy-planner` | Select scenarios; classify every email | Profile, snapshot facts, scenario library | `plan/email-plan.json` | Gate 2 | No |
| 5 | `email-workflow-generator` | Write canonical workflow JSON; validate | Plan, profile, event catalogue | `workflows/*.workflow.json` | — | No |
| 6 | `email-copywriter` | Write structured content and plain text per email | Plan, profile, workflow slice | `content/*.content.json` | — | No |
| 7 | `email-template-builder` | Write MJML; compile; lint; preview | Content, email tokens, plan | `templates/**`, `previews/**` | — | No (previews are local) |
| 8 | `email-quality-auditor` | Run all checks read-only; write the report | Everything | `reports/validation-report.json`, `.md` | — | Optional (link checks) |
| 9 | `excel-report-builder` | Build the workbook from canonical data | Everything canonical, validation report | `reports/*.xlsx`, `reports/workbook-model.json` | Gate 3 (review happens in the workbook) | No |
| 10 | `integration-handoff` | Produce target-specific templates, mappings, guides, payloads | Workflows, templates, profile, validation report | `handoff/<target>/**` | Explicit confirmation before any API call | Only if the operator requests a push |

**Properties common to all stage skills**

| Property | Rule |
|---|---|
| Triggering | By the orchestrator, or directly by the operator naming the skill or its artifact |
| Idempotency | Running with unchanged inputs changes nothing and reports "up to date" |
| Retry | Deterministic failures (schema, lint): fix and retry up to three times, then record `failed` with findings. Environmental failures (network, missing runtime): report once and stop; do not loop |
| Versioning | `metadata.version` in semantic versioning; recorded in the manifest per artifact; a major version change marks dependent artifacts as "produced by an older skill version" (a warning, not automatic staleness) |
| Files it may modify | Only its own outputs listed above |

---

## 17. Harness Orchestration Strategy

### 17.1 What each harness provides

| Capability | Claude Code | Codex | Design consequence |
|---|---|---|---|
| Project skill location | `.claude/skills/` [V][CC-1] | `.agents/skills/` [V][CX-1] | One source folder, linked into both ([§27](#27-proposed-repository-structure)) |
| Explicit invocation | `/skill-name` | `$skill-name`, `/skills` | Orchestrator never relies on invocation syntax |
| Implicit invocation | By description | By description; can be disabled per skill in `agents/openai.yaml` | Descriptions must be precise |
| Skill-to-skill dependency | None | None | Sequencing by instruction and artifacts |
| Subagents | Yes; own context; can use skills [V][CC-2] | Yes; stable; inherit sandbox [V][CX-7] | Optional fan-out for per-email work |
| Scripted orchestration | Dynamic workflows (JavaScript, Claude Code only) [V][CC-3] | None equivalent documented | Not used in the portable design |
| Non-interactive run | `claude -p` [V][CC-4] | `codex exec` (read-only sandbox by default) [V][CX-8] | Supported for validation-only and export-only; generation is interactive because of the gates |
| Session resume | `--continue`, `--resume` | `codex resume` | Convenience only; correctness comes from the manifest |
| Pipeline checkpoints | None (`/rewind` is edit undo) [V][CC-6] | None documented [V][CX-21] | Manifest |
| Shell and file editing | Yes | Yes, sandboxed; `.agents` read-only [V][CX-13] | Outputs under `outputs/`, never in skill folders |
| Network from shell | Allowed subject to permissions | **Off by default** [V][CX-13] | Only `website-analyzer` (and optional link checks) need it |
| Real browser | Claude in Chrome; MCP servers | Desktop app browser; MCP servers; none in CLI [V][CX-15] | Toolkit Playwright script is the common path |
| Project instructions | `CLAUDE.md`; reads `AGENTS.md` when no `CLAUDE.md` exists [V][CC-5] | `AGENTS.md`, 32 KiB combined cap [V][CX-5] | Single `AGENTS.md` |
| Hooks | Yes [V][CC-16] | Yes [V][CX-9] | Not required; optional guard rails |
| Plugins | Yes [V][CC-10] | Yes [V][CX-10] | Future distribution format |

### 17.2 Orchestrator design

The orchestrator is a skill, not a program. Its `SKILL.md` instructs the harness to:

1. **Establish the run.** Determine `store_id` and the output directory. If `manifest.json` exists, this is a resume or an incremental run.
2. **Resolve the mode** from the operator's request ([§17.3](#173-execution-modes)).
3. **Ask the toolkit what is needed:** `node kit/cli.mjs manifest plan --mode <mode> [--only <ids>]` prints the ordered list of stages and artifacts that are missing or stale, and which are blocked on an approval.
4. **For each stage in that order,** open that stage's `SKILL.md` and follow it. The portable instruction is literally "read `skills/<name>/SKILL.md` and carry out its procedure"; a harness that offers native skill invocation may use it, with the same effect.
5. **After each stage,** confirm the stage recorded completion in the manifest. If it recorded `failed`, stop and report; do not continue to dependent stages.
6. **At each gate,** present the summary defined for that gate and wait for the operator. Record the decision with `manifest approve`.
7. **Finish** by writing the completion report.

**Context management rules in the orchestrator**

- Treat files as memory. After a stage completes, do not rely on recollection of its details; later stages re-read what they need.
- Per-email stages (copy, templates) process one email at a time, reading only that email's inputs.
- If the harness supports subagents, the orchestrator may delegate each email, or batches of up to five, to a subagent with a self-contained brief: the skill path, the email ID and the output directory. If not, it works sequentially. The result must be identical in structure either way.
- Never paste compiled HTML, screenshots' raw data or full schemas into the conversation. Toolkit commands print compact summaries.

**Why not a scripted orchestrator.** Claude Code's dynamic workflows could express this pipeline as code, but they exist only in Claude Code, cannot take user input mid-run and have no filesystem access from the script [V][CC-3]. The gates need user input. A prose orchestrator backed by a manifest works in both harnesses.

### 17.3 Execution modes

| Mode | Stages run | Preconditions | Typical trigger phrase |
|---|---|---|---|
| **Full** | 1 → 10 with all gates | URL | "Generate the email automation package for …" |
| **Workflow-only** | 1, 2 (facts only), 4, 5, then 8 (schema and semantic checks), 9 | URL or existing profile | "Just the sequences and JSON" |
| **Design-only** | 2, 3 | URL | "Extract the email design tokens" |
| **Template-only** | 6 (if content missing or stale), 7 for selected email IDs | Approved plan, email tokens | "Rebuild the templates for …" |
| **Validation-only** | 8 | Any existing artifacts | "Audit this package" — makes no changes |
| **Export-only** | 9, 10 | Canonical data; validation report current | "Rebuild the workbook" / "Prepare the Klaviyo handoff" |
| **Incremental** | Whatever `manifest plan` reports as stale | Existing manifest | "I changed X — update what's affected" |

### 17.4 Incremental regeneration

**Dependency declarations.** `kit/pipeline.json` declares, for every artifact type, its inputs. An input may be a whole file or a selected part of a JSON file (a JSON Pointer), and has a kind:

- `authoring` — if it changes, the model must redo the work;
- `mechanical` — if it changes, the toolkit can rebuild without the model.

```json
[
{
  "artifact": "templates/{email_id}/{lang}/email.html",
  "stage": "templates",
  "inputs": [
    { "path": "templates/{email_id}/{lang}/source.mjml", "kind": "mechanical" },
    { "path": "design/theme.mjml", "kind": "mechanical" }
  ]
},
{
  "artifact": "templates/{email_id}/{lang}/source.mjml",
  "stage": "templates",
  "inputs": [
    { "path": "content/{email_id}.{lang}.content.json", "kind": "authoring" },
    { "path": "plan/email-plan.json", "select": "/emails/{email_id}", "kind": "authoring" },
    { "path": "design/email.tokens.json", "select": "/layout", "kind": "authoring" }
  ]
},
{
  "artifact": "content/{email_id}.{lang}.content.json",
  "stage": "copy",
  "inputs": [
    { "path": "plan/email-plan.json", "select": "/emails/{email_id}", "kind": "authoring" },
    { "path": "business-profile.json", "select": "/voice", "kind": "authoring" },
    { "path": "business-profile.json", "select": "/facts", "kind": "authoring" },
    { "path": "workflows/{workflow_id}.workflow.json", "select": "/variables", "kind": "authoring" },
    { "path": "workflows/{workflow_id}.workflow.json", "select": "/sequence_summary", "kind": "authoring" }
  ]
}
]
```

**Hashing.** For each input, the toolkit hashes the selected JSON after canonical serialisation (RFC 8785) [V][DT-31], or the raw bytes for non-JSON files, with SHA-256. Timestamps are kept out of hashed content. The manifest stores the input hashes that were current when each artifact was recorded — the same pattern as a DVC lock file [V][DT-29].

**Staleness.** An artifact is:

- `missing` if it does not exist;
- `stale_mechanical` if only `mechanical` inputs changed;
- `stale_authoring` if any `authoring` input changed;
- `modified` if its own hash differs from the recorded one (someone edited it by hand); the orchestrator asks before overwriting;
- `current` otherwise.

Staleness propagates downstream through the declared graph.

**Worked examples**

| Change | What the toolkit reports | Model work |
|---|---|---|
| Body font changed in `email.tokens.json` | `theme.mjml` stale (mechanical) → all `email.html` stale (mechanical) → previews, audit, workbook token sheet stale | None for the rebuild. Lint runs; any template that now fails a check becomes an authoring task. |
| Abandoned-checkout delay changed from 1 hour to 4 hours | That workflow file `modified`; `/sequence_summary` is a derived field that excludes durations, so content and templates stay `current`; workbook timeline sheet and handoff for that workflow stale (mechanical) | None |
| Returns policy fact updated in the profile | Content files that cite that fact ID are `stale_authoring` (the toolkit narrows this using the citations recorded in each content file); their templates follow | Rewrite the affected sentences; rebuild those templates |
| New scenario added to the plan | New workflow, content and template artifacts `missing`; existing ones `current` | Only the new items |
| Layout tokens changed (content width, button shape) | All `source.mjml` `stale_authoring` | Review each template; most need no change and are re-recorded |

The second example depends on a rule for copy: **content must not state elapsed time** ("you left this an hour ago") unless the content file declares `timing_sensitive: true`, in which case it also depends on the step's delay. The copy linter flags undeclared time expressions.

### 17.5 Dependency graph

```mermaid
flowchart LR
    BP[business-profile.json]
    SS[site snapshot]
    BT[brand.tokens]
    ET[email.tokens]
    TH[theme.mjml]
    PL[email-plan.json]
    WF[workflows/*.json]
    CT[content/*.json]
    MJ[source.mjml]
    HT["email.html and email.txt"]
    VR[validation-report]
    XL[workbook]
    HO[handoff]

    SS --> BP
    SS --> BT --> ET --> TH
    BP --> PL
    SS --> PL
    PL --> WF
    BP --> WF
    PL --> CT
    BP --> CT
    WF -. variables, sequence summary .-> CT
    CT --> MJ
    PL --> MJ
    ET -. layout only .-> MJ
    MJ ==> HT
    TH ==> HT
    HT --> VR
    WF --> VR
    CT --> VR
    WF ==> XL
    PL ==> XL
    CT ==> XL
    ET ==> XL
    VR ==> XL
    WF ==> HO
    HT ==> HO
    VR --> HO
```

Solid arrows are authoring dependencies; thick arrows are mechanical; dotted arrows are partial (selected fields only).

### 17.6 Resume and approvals

- **Resume.** A new session, in either harness, runs `manifest plan` and continues from the first incomplete stage. Nothing else is required. Because the manifest and all artifacts are plain files, a run started in Claude Code can be finished in Codex.
- **Approvals** are stored in the manifest with the hash of what was approved:

```json
"approvals": {
  "profile": { "status": "approved", "by": "operator", "at": "2026-11-11T10:02:00Z",
               "covers_sha256": "9f2c…" },
  "plan":    { "status": "approved", "by": "operator", "at": "2026-11-11T10:20:00Z",
               "covers_sha256": "41ab…" },
  "release": { "status": "pending" }
}
```

  If the approved file later changes, the approval is reported as `superseded` and the gate re-opens for the changed parts.
- **Version control.** The orchestrator suggests a commit after each gate. It does not commit on its own.

### 17.7 Cross-harness adaptations

| Topic | Adaptation |
|---|---|
| Skill discovery | `skills/` is the source. `.agents/skills` and `.claude/skills` are symbolic links to it. Codex follows symlinked skill folders [V][CX-1]; whether Claude Code follows a symlinked `.claude/skills` directory was not confirmed [U] — the setup command verifies and falls back to copying. On Windows without symlink rights, it copies. |
| Network for site analysis (Codex) | `.codex/config.toml` in the workspace sets `[sandbox_workspace_write] network_access = true`; the README explains the implication. Alternatively the operator runs the snapshot command manually. |
| Browser | Toolkit Playwright script by default; documented MCP configuration for both harnesses as the alternative. |
| Implicit invocation of stage skills (Codex) | Each stage skill ships `agents/openai.yaml`; stage skills that write files set `policy.allow_implicit_invocation: false` so they run only when named or sequenced. Claude Code has no spec-compatible equivalent, so descriptions for stage skills begin with their artifact and stage name to reduce accidental triggering. |
| Subagent delegation | Described generically ("if subagents are available…"). No harness-specific agent definitions are required. |
| Instructions file | One root `AGENTS.md` under 150 lines: workspace layout, the rule that outputs live in `outputs/`, toolkit setup, and "start with the orchestrator skill". No `CLAUDE.md` is created, so Claude Code reads `AGENTS.md` [V][CC-5]. |
| Non-interactive use | Validation-only and export-only modes are safe to run with `claude -p` or `codex exec --sandbox workspace-write`. Full generation is interactive. |

---

## 18. Canonical JSON Schema Design

### 18.1 Principles

1. **Platform-agnostic.** No Shopify, WooCommerce or ESP names appear in workflow files. Platform mapping lives in the event catalogue and in handoff output.
2. **Purpose-built.** No existing workflow standard models audiences, consent or suppression [V][DT-21][DT-22]. The schema borrows step vocabulary from the Open Workflow Specification (`wait`, `switch`-like branching) and typed condition operators from the Amazon States Language.
3. **Declarative.** No expressions or code. Conditions are a small JSON structure.
4. **One file per workflow**, plus the plan and per-email content files. Small files diff well and hash independently.
5. **JSON Schema 2020-12**, validated by a pinned Ajv script with `ajv-formats` [V][DT-17][DT-18].

### 18.2 Canonical files and identifiers

| File | Schema ID | Identifier rules |
|---|---|---|
| `business-profile.json` | `urn:emailkit:business-profile` | `store_id`: lowercase slug |
| `plan/email-plan.json` | `urn:emailkit:email-plan` | — |
| `workflows/<workflow_id>.workflow.json` | `urn:emailkit:workflow` | `workflow_id`: `wf_` + snake_case scenario, unique per store. `revision`: integer, incremented on every accepted change |
| `content/<email_id>.<lang>.content.json` | `urn:emailkit:email-content` | `email_id`: `em_` + scenario + `_` + ordinal, unique per store. Never reused for a different purpose. |
| `design/email.tokens.json` | DTCG format plus the email profile | — |
| `manifest.json` | `urn:emailkit:manifest` | — |
| `reports/validation-report.json` | `urn:emailkit:validation-report` | Finding IDs: check ID + location hash |

Step IDs are unique within a workflow. Variable paths are unique within a workflow.

### 18.3 Versioning and migration

- Every file carries `schema` and `schema_version`. Versions use the `MODEL-REVISION-ADDITION` form (for example `1-0-0`): MODEL increments for breaking changes, REVISION for changes that may affect some existing data, ADDITION for backward-compatible additions. This follows the SchemaVer convention [U]; it is adopted here as a project convention regardless.
- Schemas are stored as `kit/schemas/<name>/<version>.schema.json`; old versions are kept.
- The toolkit validates each file against the version it declares.
- A MODEL change ships with a migration script (`kit/migrations/<name>/<from>__<to>.mjs`) that is deterministic and idempotent. `node kit/cli.mjs migrate` reports and applies pending migrations and updates the manifest.
- Adapters declare the schema MODEL versions they accept and refuse others.

### 18.4 Time handling

| Value | Format | Rule |
|---|---|---|
| Delays | ISO 8601 duration (`PT1H`, `P3D`) | Maximum one year; adapter validation applies platform caps (for example 90 days on Shopify Flow [V][SH-8], 30 days on Resend scheduled sends [V][DL-3]) |
| Business-day delays | `{ "duration": "P2D", "calendar": "business_days" }` | Calendar defined in the profile (working days, time zone); if the target cannot express it, the adapter converts and warns |
| Instants (metadata) | RFC 3339 in UTC (`2026-11-11T10:02:00Z`) | Never inside hashed content |
| Time zones | IANA identifier (`America/Toronto`) | JSON Schema has no format for this [V][DT-17]; checked in code against the runtime's zone database |
| Send windows | `{ "timezone": "recipient" \| "store", "fallback_timezone": "<IANA>", "allowed": [{ "days": ["mon",…], "from": "08:00", "to": "20:00" }] }` | Never applied to transactional workflows |
| Date-based triggers | `{ "event": "customer.birthday", "offset": "-P0D", "at_local_time": "09:00" }` | — |

### 18.5 Condition language

```json
{ "all": [
    { "fact": "customer.orders_count", "op": "eq", "value": 0 },
    { "any": [
        { "fact": "checkout.total_price", "op": "gte", "value": 20 },
        { "fact": "customer.tags", "op": "contains", "value": "vip" } ] },
    { "not": { "event_occurred": { "event": "order.placed", "since": "run_start",
                                   "match": { "customer.id": "$customer.id" } } } }
] }
```

| Element | Allowed values |
|---|---|
| Combinators | `all`, `any`, `not` (nesting depth at most 3) |
| `fact` | A declared variable path, or a built-in: `run.step_count`, `run.elapsed`, `consent.marketing_email`, `recipient.suppressed` |
| `op` | `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`, `not_in`, `contains`, `exists`, `not_exists` |
| `event_occurred` | `event` (catalogue name), `since` (`run_start`, `trigger_time`, or an ISO duration lookback), optional `match` |
| Literals | String, number, boolean, array of these. Money is a number in the store currency's major unit with the currency declared in the profile. |

Operators are type-checked against the variable registry during semantic validation.

### 18.6 Semantic validation rules

Schema validation catches shape. These cross-field and cross-file rules are checked by `node kit/cli.mjs validate workflows`:

| ID | Rule | Severity |
|---|---|---|
| WF-01 | `workflow_id`, `email_id` and step IDs are unique; file name matches `workflow_id` | critical |
| WF-02 | `start_at` and every `next` reference an existing step; every step is reachable; every path ends in an `exit` step; no cycles | critical |
| WF-03 | Every `send_email.email_id` exists in the plan and is referenced by exactly one step across all workflows | critical |
| WF-04 | Trigger and all referenced events exist in the event catalogue | critical |
| WF-05 | Every fact used in a condition is declared in `variables` or is a built-in; operator matches type | critical |
| WF-06 | A `commercial` workflow has a `consent.basis` for every target market and a guard on `consent.marketing_email` | critical |
| WF-07 | A workflow triggered by an abandonment or reminder event has at least one exit condition | critical |
| WF-08 | No two workflows share the same trigger event, overlapping entry filters and audience without a declared priority or mutual exclusion | warning |
| WF-09 | A `commercial` workflow declares a re-entry policy and a deduplication key | critical |
| WF-10 | A `wait` precedes any second or later send in the same path; total sequence duration is within the declared maximum | warning |
| WF-11 | Every variable marked `required` has a declared source that the trigger event or profile can supply | critical |
| WF-12 | Send windows and frequency caps are absent from transactional workflows | critical |
| WF-13 | Durations are valid ISO 8601 and positive; time zones are valid IANA identifiers | critical |
| WF-14 | Timings taken from library defaults marked as assumptions carry `"confirmed": true` after Gate 2, otherwise a warning is raised | warning |

### 18.7 Illustrative workflow

```json
{
  "schema": "urn:emailkit:workflow",
  "schema_version": "1-0-0",
  "workflow_id": "wf_abandoned_checkout",
  "revision": 2,
  "name": "Abandoned checkout recovery",
  "scenario": "abandoned_checkout",
  "status": "draft",
  "objective": "Recover checkouts where the shopper entered an email address but did not complete the order.",
  "legal_class": "commercial",
  "audience": {
    "business_model": "b2c",
    "segment": { "all": [ { "fact": "checkout.email", "op": "exists" } ] }
  },
  "consent": {
    "by_market": [
      { "market": "US", "basis": "opt_out_regime", "evidence": "LG-1" },
      { "market": "CA", "basis": "express_opt_in", "evidence": "LG-5", "review_required": true }
    ],
    "unsubscribe": "required",
    "footer_requirements": ["sender_identity", "postal_address", "unsubscribe_link"]
  },
  "trigger": {
    "event": "checkout.abandoned",
    "subject": "checkout",
    "availability": "derivable",
    "derivation": { "from": "checkout.started", "absent": "order.placed", "window": "PT1H" }
  },
  "entry": {
    "filter": { "all": [
      { "fact": "checkout.line_items_count", "op": "gt", "value": 0 },
      { "fact": "checkout.total_price", "op": "gt", "value": 0 } ] },
    "dedupe_key": "checkout.id",
    "reentry": { "policy": "after_interval", "min_interval": "P7D", "scope": "customer" }
  },
  "guard": { "all": [
    { "fact": "consent.marketing_email", "op": "eq", "value": true },
    { "fact": "recipient.suppressed", "op": "eq", "value": false } ] },
  "exit_conditions": [
    { "id": "order_placed", "description": "Shopper completed an order.",
      "when": { "event_occurred": { "event": "order.placed", "since": "trigger_time",
                                    "match": { "customer.email": "$checkout.email" } } },
      "outcome": "converted" },
    { "id": "items_unavailable", "description": "All items in the checkout are out of stock.",
      "when": { "fact": "checkout.all_items_unavailable", "op": "eq", "value": true },
      "outcome": "cancelled" }
  ],
  "frequency": { "respect_global_cap": true, "min_gap_between_marketing_emails": "PT16H" },
  "send_window": { "timezone": "recipient", "fallback_timezone": "America/New_York",
                   "allowed": [ { "days": ["mon","tue","wed","thu","fri","sat","sun"],
                                  "from": "08:00", "to": "21:00" } ] },
  "start_at": "wait_1",
  "steps": [
    { "id": "wait_1", "type": "wait", "duration": "PT1H", "next": "send_1",
      "timing_source": { "kind": "vendor_recommendation", "evidence": "KL-2" } },
    { "id": "send_1", "type": "send_email", "email_id": "em_abandoned_checkout_1", "next": "wait_2" },
    { "id": "wait_2", "type": "wait", "duration": "P1D", "next": "branch_value",
      "timing_source": { "kind": "vendor_recommendation", "evidence": "KL-2" } },
    { "id": "branch_value", "type": "branch",
      "cases": [ { "when": { "fact": "checkout.total_price", "op": "gte", "value": 100 },
                   "next": "send_2_high_value" } ],
      "default": "send_2" },
    { "id": "send_2", "type": "send_email", "email_id": "em_abandoned_checkout_2", "next": "end" },
    { "id": "send_2_high_value", "type": "send_email", "email_id": "em_abandoned_checkout_2_hv", "next": "end" },
    { "id": "end", "type": "exit", "outcome": "completed" }
  ],
  "sequence_summary": [
    { "step": "send_1", "email_id": "em_abandoned_checkout_1", "position": 1, "of": 2 },
    { "step": "send_2", "email_id": "em_abandoned_checkout_2", "position": 2, "of": 2 },
    { "step": "send_2_high_value", "email_id": "em_abandoned_checkout_2_hv", "position": 2, "of": 2 }
  ],
  "variables": [
    { "path": "customer.first_name", "type": "string", "required": false, "fallback": "there",
      "source": "customer_profile", "pii": "personal", "context": ["html_text", "subject"],
      "example": "Sam" },
    { "path": "checkout.recovery_url", "type": "url", "required": true, "source": "event",
      "pii": "personal", "context": ["url"], "example": "https://example-store.test/checkouts/abc/recover" },
    { "path": "checkout.line_items", "type": "array", "required": true, "source": "event", "pii": "none",
      "items": [
        { "path": "title", "type": "string", "example": "House Blend 340 g" },
        { "path": "image_url", "type": "url", "example": "https://example-store.test/cdn/blend.png" },
        { "path": "price", "type": "money", "example": 14.5 },
        { "path": "quantity", "type": "number", "example": 1 } ] },
    { "path": "checkout.total_price", "type": "money", "required": true, "source": "event",
      "pii": "none", "example": 14.5 }
  ],
  "integration": {
    "required_events": ["checkout.started", "order.placed"],
    "required_capabilities": ["delay", "event_based_exit", "marketing_consent_state"],
    "notes": "Recovery URL must be supplied by the commerce platform."
  },
  "error_handling": {
    "missing_required_variable": "skip_send_and_exit",
    "send_failure": { "retry": { "max_attempts": 3, "backoff": "exponential", "initial": "PT1M" },
                      "then": "exit" },
    "late_wake": { "max_lateness": "PT6H", "then": "skip_send" },
    "idempotency_key": "{workflow_id}:{step_id}:{checkout.id}"
  },
  "expected_outcome": { "primary_metric": "recovered_orders",
                        "definition": "Orders placed by the same email within 7 days of entry." },
  "validation": { "last_checked_revision": 2, "result": "pass" },
  "provenance": { "scenario_library_version": "1.0.0", "generated_by": "email-workflow-generator@1.0.0" }
}
```

`sequence_summary` is derived by the toolkit from `steps` (it is not hand-written) and deliberately excludes durations so that copy does not depend on timing.

### 18.8 Illustrative plan and content records

Plan entry (one element of `plan/email-plan.json` → `emails`):

```json
"em_abandoned_checkout_1": {
  "workflow_id": "wf_abandoned_checkout",
  "purpose": "Remind the shopper what they left and give a direct way back.",
  "legal_class": "commercial",
  "classification_inputs": { "function": "recovery", "sender_persona": "brand",
    "desired_action": "return_to_checkout", "urgency": "medium",
    "module_count": 1, "has_offer": false },
  "presentation_tier": "T2",
  "tier_rule_applied": 5,
  "languages": ["en"],
  "motion": "none"
}
```

Content file (`content/em_abandoned_checkout_1.en.content.json`):

```json
{
  "schema": "urn:emailkit:email-content",
  "schema_version": "1-0-0",
  "email_id": "em_abandoned_checkout_1",
  "lang": "en",
  "subject": "Your coffee is still in the basket",
  "preview_text": "Pick up where you left off — your items are saved.",
  "timing_sensitive": false,
  "blocks": [
    { "type": "heading", "text": "Still thinking it over?" },
    { "type": "paragraph",
      "text": "Hi {{ customer.first_name | default: \"there\" }}, the items below are saved for you." },
    { "type": "line_items", "source": "checkout.line_items", "limit": 5 },
    { "type": "button", "label": "Return to checkout", "href": "{{ checkout.recovery_url | url }}" },
    { "type": "paragraph",
      "text": "Unopened items can be returned within 30 days of delivery.",
      "claims": [ { "fact_id": "fact_returns_window" } ] }
  ],
  "footer": { "elements": ["sender_identity", "postal_address", "unsubscribe_link", "preferences_link"] },
  "plain_text": "Hi {{ customer.first_name | default: \"there\" }},\n\nThe items in your basket are saved for you.\n\nReturn to checkout: {{ checkout.recovery_url | url }}\n\nUnopened items can be returned within 30 days of delivery.\n\n{{ store.name }}\n{{ store.postal_address }}\nUnsubscribe: {{ unsubscribe_url | url }}",
  "variables_used": ["customer.first_name", "checkout.line_items", "checkout.recovery_url",
                     "store.name", "store.postal_address", "unsubscribe_url"]
}
```

### 18.9 Schema excerpt

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "urn:emailkit:workflow:1-0-0",
  "type": "object",
  "required": ["schema", "schema_version", "workflow_id", "revision", "name", "scenario", "objective",
               "legal_class", "audience", "consent", "trigger", "entry", "exit_conditions",
               "start_at", "steps", "variables", "integration", "error_handling", "expected_outcome"],
  "additionalProperties": false,
  "properties": {
    "schema": { "const": "urn:emailkit:workflow" },
    "schema_version": { "type": "string", "pattern": "^1-[0-9]+-[0-9]+$" },
    "workflow_id": { "type": "string", "pattern": "^wf_[a-z0-9_]{3,60}$" },
    "revision": { "type": "integer", "minimum": 1 },
    "legal_class": { "enum": ["transactional", "commercial"] },
    "steps": {
      "type": "array", "minItems": 1,
      "items": { "oneOf": [
        { "$ref": "#/$defs/waitStep" }, { "$ref": "#/$defs/sendStep" },
        { "$ref": "#/$defs/branchStep" }, { "$ref": "#/$defs/exitStep" } ] }
    }
  },
  "$defs": {
    "duration": { "type": "string", "format": "duration" },
    "waitStep": {
      "type": "object", "required": ["id", "type", "duration", "next"], "additionalProperties": false,
      "properties": {
        "id": { "$ref": "#/$defs/stepId" }, "type": { "const": "wait" },
        "duration": { "$ref": "#/$defs/duration" },
        "calendar": { "enum": ["elapsed", "business_days"], "default": "elapsed" },
        "next": { "$ref": "#/$defs/stepId" },
        "timing_source": { "$ref": "#/$defs/timingSource" } }
    },
    "sendStep": {
      "type": "object", "required": ["id", "type", "email_id", "next"], "additionalProperties": false,
      "properties": {
        "id": { "$ref": "#/$defs/stepId" }, "type": { "const": "send_email" },
        "email_id": { "type": "string", "pattern": "^em_[a-z0-9_]{3,60}$" },
        "next": { "$ref": "#/$defs/stepId" } }
    },
    "stepId": { "type": "string", "pattern": "^[a-z][a-z0-9_]{1,40}$" },
    "condition": { "oneOf": [
      { "type": "object", "required": ["all"], "properties": { "all": { "type": "array", "items": { "$ref": "#/$defs/condition" } } }, "additionalProperties": false },
      { "type": "object", "required": ["any"], "properties": { "any": { "type": "array", "items": { "$ref": "#/$defs/condition" } } }, "additionalProperties": false },
      { "type": "object", "required": ["not"], "properties": { "not": { "$ref": "#/$defs/condition" } }, "additionalProperties": false },
      { "$ref": "#/$defs/factTest" }, { "$ref": "#/$defs/eventTest" } ] }
  }
}
```

`format` is annotation-only unless enforced [V][DT-17]; the toolkit enables format assertion through `ajv-formats`.

### 18.10 Platform adapters

An adapter is a deterministic toolkit module, selected by the handoff skill, that reads canonical files and writes target-specific output. Its contract:

| Function | Purpose |
|---|---|
| `capabilities()` | Declares what the target supports: step types, maximum delay, event availability, template language, whether workflows can be created through an API |
| `check(workflow)` | Returns the canonical features this workflow uses that the target cannot express, each with a suggested manual equivalent |
| `mapEvents(workflow)` | Fills `platform_map` for trigger, exit events and variables |
| `transpile(template)` | Converts neutral placeholders to the target syntax with the correct escaping |
| `emit(workflow)` | Writes one of: an API payload (Klaviyo), a paste-ready template (Shopify notifications), a step-by-step build sheet (most targets), or reference code (custom storefront) |

Adapters never call an external API. Any push to a platform is a separate, explicit, operator-approved action ([§21.5](#215-optional-push-to-a-platform)).

---

## 19. Excel Workbook Specifications

### 19.1 Purpose and principles

The workbook lets a reviewer who will never open a JSON file understand, question and approve the system.

- **One-way derivation.** Canonical JSON → `reports/workbook-model.json` (flat rows per sheet, built by the toolkit) → `.xlsx` (written by the workbook script). The model never types a cell.
- **Reproducible.** The same canonical inputs produce the same workbook bytes: fixed sheet order, row order sorted by ID, fixed document properties, fixed zip timestamps.
- **Review comes back as data, not as edits to canonical files.** Reviewers fill in review columns; an import command reads them into `reports/review-log.json`. The orchestrator then turns each requested change into a targeted edit through the normal skills.

### 19.2 Sheets

Nine visible sheets: a cover plus the eight proposed in the brief. A hidden `_meta` sheet stores the package revision and the hash of `workbook-model.json`; it is used by the consistency check and by review import.

**0. Cover** — store name, generated date, package revision, counts (workflows, emails, findings by severity), a legend of status values and colours, how to review, and a disclaimer that compliance items require human review.

**1. Automation Overview** — one row per workflow.

| Column | Source |
|---|---|
| Workflow ID (link to its first row on Sequence Timeline) | `workflow_id` |
| Name | `name` |
| Purpose | `objective` |
| Audience | `audience` summary |
| Legal class | `legal_class` |
| Trigger (plain language) | `trigger.event` via catalogue label |
| Emails | Count of send steps |
| Total duration | Sum of the longest path |
| Stops when | `exit_conditions[].description` joined |
| Consent basis by market | `consent.by_market` |
| Platform support | native / derivable / custom, from the adapter check |
| Readiness | From validation report: Ready / Ready with warnings / Blocked |
| Review status | Dropdown |
| Reviewer notes | Free text |

**2. Sequence Timeline** — one row per step, grouped by workflow, in path order.

| Column | Source |
|---|---|
| Workflow ID | — |
| Order | Path position; branches shown as `3a`, `3b` |
| Step type | wait / send / branch / exit |
| Delay before this step | Human-readable duration ("1 hour", "2 business days") |
| Cumulative time from trigger | Computed |
| Condition (plain language) | Rendered from the condition structure |
| Email ID (link to Email Inventory) | — |
| Subject line | From content |
| Timing basis | "Vendor recommendation (Klaviyo)", "Assumption — confirm", "Set by operator" |

**3. Email Inventory** — one row per email per language.

| Column | Source |
|---|---|
| Email ID | — |
| Workflow | — |
| Purpose | Plan |
| Legal class; Presentation tier; Tier rule applied | Plan |
| Language | — |
| Subject; Preview text | Content |
| Primary call to action | Content |
| Template files (relative hyperlinks to `email.html`, `email.txt`, preview image) | Paths |
| HTML size (KB) | Build output |
| Facts cited | Fact IDs from content claims |
| Validation | Pass / Warnings (n) / Critical (n) |
| Review status; Reviewer notes | Dropdown; free text |

**4. Triggers and Conditions** — one row per trigger, entry filter, guard, exit condition, suppression rule, re-entry policy and frequency cap.

| Column | Source |
|---|---|
| Workflow ID | — |
| Rule type | Trigger / Entry filter / Guard / Exit / Suppression / Re-entry / Frequency / Send window |
| Rule (plain language) | Rendered |
| Rule (canonical) | Compact JSON, for the integrator |
| Events involved | — |
| Evaluated | Once at entry / Before every step / Before every send |

**5. Personalization Variables** — one row per variable per workflow.

| Column | Source |
|---|---|
| Variable; Type; Required; Fallback | Registry |
| Data source | event / customer profile / store / computed |
| Personal data | none / personal / sensitive |
| Used in (email IDs) | Content `variables_used` |
| Target platform name | Adapter `platform_map`, blank until handoff runs |
| Example value | Registry |

**6. Brand Design Tokens** — one row per email token.

| Column | Source |
|---|---|
| Token; Group | Token path |
| Email value | `$value` |
| Swatch | Cell filled with the colour (colour tokens only) |
| Website value | The brand token it derives from |
| Transformation | For example "oklch → hex", "rem → px", "contrast adjusted from 3.9 to 4.6" |
| Contrast ratio | Where applicable |
| Confidence | high / medium / low / default |
| Status | OK / Needs confirmation |

**7. Integration Requirements** — one row per required event, capability and manual task.

| Column | Source |
|---|---|
| Requirement | Event or capability name |
| Needed by (workflows) | — |
| Availability on target | native / derivable / custom |
| Platform source | Catalogue mapping (for example the webhook topic or flow trigger name) |
| Work required | From adapter check |
| Owner; Status | Dropdowns |

**8. Validation Results** — one row per finding.

| Column | Source |
|---|---|
| Finding ID; Check ID | Report |
| Severity | critical / warning / info |
| Area | workflow / content / template / tokens / integration / compliance |
| Artifact (hyperlink) | — |
| What was found; Recommended fix | Report |
| Blocks deployment | Yes / No |
| Resolution status | Dropdown: Open / Fixed / Accepted risk / Not applicable |

### 19.3 Formatting

| Element | Specification |
|---|---|
| Header row | Bold, white text on dark neutral fill, frozen, auto-filter enabled |
| First column | Frozen on wide sheets |
| Column widths | Set per column; long text wrapped, top-aligned |
| Tables | Each sheet's data is a named Excel table |
| Status colours (conditional formatting) | Ready / Pass / Approved: green fill. Warnings / Needs confirmation / Changes requested: amber. Blocked / Critical / Rejected: red. Colour is always paired with the text value. |
| Legal class | Transactional: neutral. Commercial: blue tint. |
| Dropdowns | Data validation lists on review and status columns |
| Links | Internal links between sheets; relative links to files in the package |
| Fonts | One sans-serif family, 10–11 pt; no merged cells in data ranges |
| Print | Landscape, fit to one page wide, header row repeated |
| Protection | Derived columns locked; review columns unlocked; sheet protection without a password (prevents accidents, not tampering) |
| Formulas | None in data cells. Counts on the cover are written as values so that the workbook needs no recalculation. |

### 19.4 Status values

| Field | Values |
|---|---|
| Readiness (derived) | `Ready`, `Ready with warnings`, `Blocked` |
| Review status (reviewer) | `Not reviewed`, `Approved`, `Changes requested`, `Rejected` |
| Finding resolution (reviewer) | `Open`, `Fixed`, `Accepted risk`, `Not applicable` |
| Token status (derived) | `OK`, `Needs confirmation` |
| Integration status (integrator) | `Not started`, `In progress`, `Done`, `Not applicable` |

`Accepted risk` is available for warnings only. A critical finding cannot be accepted in the workbook; it must be fixed or the affected artifact excluded.

### 19.5 Review workflow

1. The orchestrator builds the workbook and points the reviewer to it and to the previews.
2. The reviewer sets review statuses and writes notes.
3. `node kit/cli.mjs workbook import-review <file>` writes `reports/review-log.json`, keyed by workflow or email ID, recording the workbook's package revision so that stale reviews are detected.
4. The orchestrator lists requested changes, applies each through the owning skill, and rebuilds what the manifest reports as stale.
5. Gate 3 passes when every workflow and email is `Approved` and no critical finding is open.

### 19.6 Implementation

A single-file script using XlsxWriter, invoked by the toolkit, reads `workbook-model.json` and writes the `.xlsx`. XlsxWriter is actively maintained, has no dependencies, supports data validation and conditional formatting, and writes fixed zip timestamps [V][DT-27]. The script contains layout and formatting only; all content decisions are already made in `workbook-model.json`. See decision D8 in [§25](#25-technical-trade-offs-and-decisions) for the alternatives.

---

## 20. HTML Template Requirements

Each rule has an ID, a severity, and a note on whether the toolkit checks it automatically (**A**), the model checks it against a checklist (**M**), or both.

### 20.1 Document structure

| ID | Requirement | Sev | Check |
|---|---|---|---|
| H-01 | HTML5 doctype; `<html lang="…" dir="…">` matching the content language | critical | A |
| H-02 | `<meta charset="utf-8">`, viewport meta, and a non-empty `<title>` equal to the subject | warning | A |
| H-03 | `<meta name="color-scheme" content="light dark">` and `supported-color-schemes` | warning | A |
| H-04 | MSO conditional block setting pixel density for Outlook (generated by MJML) | info | A |
| H-05 | Hidden preview text present and matching the content file | warning | A |
| H-06 | No `<script>`, `<form>`, `<iframe>`, `<object>`, `<embed>`, `<video>`, `<audio>`, or event-handler attributes | critical | A |
| H-07 | No external stylesheets; no `@import` | critical | A |

### 20.2 Layout and CSS

| ID | Requirement | Sev | Check |
|---|---|---|---|
| L-01 | Table-based layout with MSO ghost tables for multi-column sections (MJML output) | critical | A |
| L-02 | Content width 600 px; fluid below; multi-column sections stack on narrow screens | critical | A + preview |
| L-03 | Layout does not depend on flexbox, grid, `position`, `float`, or `calc()` | critical | A |
| L-04 | All visual styles needed for a correct basic rendering are inline; `<style>` is used only for media queries, dark mode, hover and resets | critical | A |
| L-05 | Each `<style>` block is under 16 KB | critical | A |
| L-06 | No CSS custom properties, `rem`, `vw`, `clamp()`, modern colour functions, gradients as the only background, or shorthand that Outlook mishandles | critical | A (caniemail data) |
| L-07 | The email is readable with the `<style>` block removed entirely (Gmail app with non-Google accounts) | critical | A + preview |
| L-08 | Buttons are table-cell based with padding on the cell or link, minimum height 44 px; rounded corners degrade to square in Outlook on Windows, or use the VML snippet | warning | A |
| L-09 | Every colour pair is set explicitly (text and background) so partial inversion stays legible | warning | A |

### 20.3 Typography

| ID | Requirement | Sev | Check |
|---|---|---|---|
| T-01 | Every font stack ends in a generic family and includes at least one system font before it | critical | A |
| T-02 | Web fonts are loaded only via `@font-face` inside a media query or MJML font block, never required for layout | warning | A |
| T-03 | Body text at least 14 px, 16 px recommended; line height about 1.5 | warning | A |
| T-04 | No text embedded in images, except logos | warning | M |

### 20.4 Images

| ID | Requirement | Sev | Check |
|---|---|---|---|
| I-01 | Absolute HTTPS URLs; no base64; no third-party image hosts | critical | A |
| I-02 | Explicit `width` attribute on every image; `height` where the ratio is fixed; `display:block` on layout images | warning | A |
| I-03 | `alt` on every image; empty `alt` for decorative images | critical | A |
| I-04 | Formats: PNG, JPEG, GIF. No SVG, WebP or AVIF as the only source | critical | A |
| I-05 | The email communicates its message with images blocked | critical | A (text-only render) + M |
| I-06 | Total referenced image weight recorded; warning above 1 MB; single animated GIF under 500 KB | warning | A where URLs resolve |
| I-07 | Logo has a dark-mode-safe treatment | warning | M + preview |

### 20.5 Dark mode

| ID | Requirement | Sev | Check |
|---|---|---|---|
| D-01 | `@media (prefers-color-scheme: dark)` overrides using the derived dark palette | warning | A |
| D-02 | Outlook.com attribute-selector duplicates (`[data-ogsc]`, `[data-ogsb]`) for the same overrides | info | A |
| D-03 | No pure `#ffffff` backgrounds or pure `#000000` text where an off-white or near-black token exists | info | A |
| D-04 | Contrast holds in the emulated dark preview and under a simulated full inversion | warning | A |

### 20.6 Accessibility

| ID | Requirement | Sev | Check |
|---|---|---|---|
| A-01 | `role="presentation"` on every layout table | critical | A |
| A-02 | Real heading elements in order; exactly one `h1` | warning | A |
| A-03 | Text contrast at least 4.5:1; large text and interface components at least 3:1 | critical | A |
| A-04 | Link text describes its destination; no bare "click here"; links distinguishable by more than colour | warning | A (pattern) + M |
| A-05 | Touch targets at least 44 × 44 px for primary actions, never below 24 × 24 px | warning | A |
| A-06 | Left-aligned body text; no justified text; paragraphs in `<p>` | warning | A |
| A-07 | Motion respects `prefers-reduced-motion`; no flashing content | critical | A + M |
| A-08 | axe-core reports no serious or critical violations on the compiled HTML | warning | A |

Contrast and target sizes follow WCAG 2.2 [V][EM-17][EM-18]; the remaining items follow published email accessibility guidance [V][EM-19].

### 20.7 Size and links

| ID | Requirement | Sev | Check |
|---|---|---|---|
| S-01 | Compiled HTML within the tier budget ([§12.4](#124-tier-constraints)); critical above 100 KB | warning / critical | A |
| K-01 | Every static link is absolute HTTPS and on a domain in the profile's allow-list | critical | A |
| K-02 | No URL shorteners | critical | A |
| K-03 | Static links resolve (2xx or 3xx) at audit time | warning | A (needs network) |
| K-04 | Visible link text does not show a different domain from its `href` | critical | A |
| K-05 | Commercial emails contain a visible unsubscribe link placeholder in the footer | critical | A |

### 20.8 Placeholders and escaping

| ID | Requirement | Sev | Check |
|---|---|---|---|
| P-01 | Every placeholder path is declared in the workflow's variable registry | critical | A |
| P-02 | Only the allowed neutral constructs and filters are used | critical | A |
| P-03 | A variable appears only in contexts its registry entry allows; URL variables used in `href` carry the `url` filter | critical | A |
| P-04 | No placeholder inside a `<style>` block or as an HTML tag or attribute name | critical | A |
| P-05 | Every optional variable has a fallback or is wrapped in a conditional | critical | A |
| P-06 | Compiled HTML contains the same placeholders, unaltered, as the MJML source | critical | A |
| P-07 | Rendering with fixtures — including an adversarial fixture containing `<script>`, quotes and long strings — produces no unescaped markup and no broken layout | critical | A |
| P-08 | Rendering with all optional variables absent produces a complete, sensible email | critical | A + preview |

### 20.9 Plain-text part

| ID | Requirement | Sev | Check |
|---|---|---|---|
| X-01 | A plain-text file exists for every email | critical | A |
| X-02 | It contains every call-to-action URL and, for commercial email, the unsubscribe and sender identity lines | critical | A |
| X-03 | It is written as text (from the content file), not a mechanical dump of the HTML; lines wrapped at about 78 characters | warning | A |
| X-04 | The same placeholders appear as in the HTML, excluding image-only variables | warning | A |

### 20.10 What templates do not contain

Message headers (`List-Unsubscribe`, `List-Unsubscribe-Post`, `From`, `Reply-To`), tracking pixels and link-tracking rewrites are the sending platform's job. The handoff package states the header requirements per email; the templates do not attempt to implement them.

---

## 21. Integration and Deployment Strategy

### 21.1 Six separate responsibilities

| Responsibility | Owner | What this system contributes |
|---|---|---|
| 1. Automation configuration generation | **This system** | Canonical workflows, templates, variable registry |
| 2. Importing or mapping workflows into a platform | Integrator, assisted by the handoff package | Build sheets, API payloads where an API exists |
| 3. Registering events and webhooks | Integrator | Event mapping table; list of custom events to emit; payload examples |
| 4. Template deployment | Integrator | Templates in the target's syntax; upload payloads where an API exists |
| 5. Email delivery | Platform or delivery provider | Header and authentication requirements, stated as a checklist |
| 6. Runtime monitoring | Platform or integrator | Suggested metrics and alert thresholds per workflow |

The generator needs no access to production systems for any of these.

### 21.2 Target capabilities

| Target | Workflow creation | Template deployment | Events | Handoff output |
|---|---|---|---|---|
| **Klaviyo** | API: `POST /api/flows` creates a draft (100 per day) [V][KL-5] | API: `POST /api/templates` (HTML) [V][KL-7] | Native Shopify/WooCommerce integrations; `POST /api/events` for custom storefronts [V][KL-9] | Flow definition payloads, template payloads, build sheet as fallback |
| **Shopify notifications** (transactional) | Fixed set of notification types | Admin paste; no API found [U] | Native | Paste-ready Liquid per notification type |
| **Shopify Messaging / Flow** (marketing) | Admin only; `.flow` import through the UI; files must not be hand-edited [V][SH-9][SH-10] | Shopify Email editor | Native triggers [V][SH-6] | Build sheet mapping each workflow to the nearest built-in automation template, with deviations listed |
| **WooCommerce core** | Fixed set of emails | PHP template overrides in the theme [U] | Native hooks | Template override files; settings checklist |
| **WooCommerce + AutomateWoo** | Manual; no import documented [V][WC-6] | "Send Email – Raw HTML" action [V][WC-4] | Native triggers [V][WC-3] | Build sheet per workflow; one AutomateWoo workflow per send step where needed |
| **Omnisend, Brevo** | Manual | API (Brevo `POST /v3/smtp/templates` [V][BR-5]; Omnisend structured sections [V][OM-3]) | Integrations or events API | Templates plus build sheet |
| **Mailchimp** | Manual for flows; legacy automation API covers four types [V][MC-5] | Template API / Mandrill for transactional [V][MC-6] | Store connection | Templates plus build sheet; line-item loops flagged |
| **Customer.io** | Manual (campaign shell via CLI only) [V][CIO-5] | Liquid templates; transactional API [V][CIO-3] | Events API | Liquid templates plus build sheet |
| **ActiveCampaign** | Manual; UI share links [V][ACT-6] | Manual | Deep-data integrations or events | Build sheet |
| **Resend** | Automations built in the dashboard [V][DL-2]; API coverage for creating them not confirmed [U] | Templates with simple variables only [V][EM-28] | `POST /events/send` [V][DL-2] | Templates; for logic-bearing templates, pre-render guidance; build sheet |
| **Amazon SES, Postmark, SendGrid, Mailgun** (delivery only) | None — needs a runtime (P3) | Template APIs | Storefront emits events to the runtime | Handlebars or Mustachio templates; runtime reference; event contract |

### 21.3 Custom and headless storefronts

For a Next.js or other headless storefront with a delivery-only provider, the handoff package contains:

1. **An event contract** — for each required event, a JSON example and the point in the storefront where it should be emitted (order creation handler, checkout step, webhook from the commerce backend).
2. **A runtime recommendation** from the table below, chosen by the delays involved and the hosting already in use.
3. **A reference interpreter outline** in the shape shown in [§11.5](#115-how-conditions-run-without-ai), with the guard-at-send rule and idempotency keys.
4. **Templates** in the provider's syntax, plus the list of variables the sending code must escape if the provider does not.

| Runtime option | Delay primitive | Early exit | Limits relevant here | Free tier (as published) |
|---|---|---|---|---|
| Inngest | `step.sleep`, `step.waitForEvent` | `cancelOn` (between steps) | 30-day maximum run on free plan | 50,000 executions/month [V][RT-1] |
| Trigger.dev | `wait.for`, `wait.until` | `runs.cancel` | — | $5 credit/month [V][RT-2] |
| Upstash Workflow / QStash | `context.sleep`; QStash delay | `client.cancel`; cancel message | QStash free: 7-day maximum delay | 1,000 messages/day [V][RT-3] |
| Vercel Workflows | `sleep()` | Hooks | Hook tokens do not authenticate the sender | 50,000 events/month on Hobby [V][RT-4] |
| Cloudflare Workflows | `step.sleep` (up to 365 days) | Not checked | 1,024 steps | [V][RT-5] |
| Resend Automations | Time delay, wait-for-event | Timeout branch | 30-day limits [U] | 10,000 runs/month [V][DL-1] |
| Database job queue (pg-boss) | Deferred jobs | Delete job / guard at send | Needs a worker process | Self-hosted [V][RT-6] |

Long win-back or replenishment delays exceed some free-tier limits; the adapter check reports this.

### 21.4 Handoff package contents

```text
handoff/<target>/
├── README.md                  # what this is, order of work, what is manual
├── build-guide.md             # per workflow: step-by-step configuration in the target's UI terms
├── event-mapping.json         # canonical event → platform trigger / webhook / metric
├── variable-mapping.json      # canonical variable → platform variable
├── capability-gaps.md         # canonical features the target cannot express, with workarounds
├── templates/<email_id>/<lang>/
│   ├── email.<ext>            # transpiled HTML (e.g. .liquid, .html, .hbs)
│   └── email.txt
├── payloads/                  # only for targets with an API (e.g. Klaviyo flow and template bodies)
├── headers.md                 # required headers per email (List-Unsubscribe etc.)
└── go-live-checklist.md
```

**Go-live checklist (generated, target-specific).** Sending domain authenticated with SPF, DKIM and DMARC, aligned with the From address; one-click unsubscribe headers present on commercial email; suppression and bounce handling enabled; consent field mapped and the guard tested with an unsubscribed test contact; each workflow run end-to-end with a test contact, including the exit path; a test send per template to Gmail, Outlook and Apple Mail seed addresses; an adversarial-data test send to confirm escaping; fallbacks verified with a contact that has no first name; all workflows created in draft or paused state and activated by a named person.

### 21.5 Optional push to a platform

Pushing payloads to a platform is outside the default flow. If the operator explicitly asks, the handoff skill may run a toolkit command that sends the prepared payloads, under these conditions:

- credentials come from environment variables supplied for that session and are never written to any file;
- the target is a sandbox or test account unless the operator names production in that request;
- flows are created as drafts, templates as inactive;
- the command prints exactly what it will create and asks for confirmation;
- the result (IDs created) is written to `handoff/<target>/push-log.json`.

For Klaviyo specifically, the vendor's guidance against pre-creating flows in customer accounts [V][KL-6] is shown to the operator before any push.

---

## 22. Security and Compliance Requirements

### 22.1 Responsibility split

| Safeguard | Generator's responsibility | Delivery platform's or integrator's responsibility |
|---|---|---|
| SPF, DKIM, DMARC | State the requirement; include in go-live checklist; record the intended From domain | Publish records; sign mail; move DMARC policy from `none` towards `reject` over time |
| Transactional versus marketing classification | Classify every email by documented rules; forbid promotional content in transactional email by default | Route through the correct stream or message type |
| Consent | Record consent basis per workflow and market; add a consent guard to every commercial workflow; flag markets needing review | Capture, store and prove consent; evaluate the guard at send time |
| Unsubscribe | Include visible unsubscribe and preferences placeholders in commercial email; state header requirements | Implement one-click unsubscribe (RFC 8058); honour requests within the required period |
| Suppression lists | Declare suppression in every workflow's guard | Maintain lists; block sends |
| Bounces and complaints | State requirement and suggested thresholds | Process bounces and complaints; monitor rates |
| Regional requirements | Apply the compliance matrix; add required footer elements (postal address, sender identity); mark unverified rules | Legal review; final responsibility |
| Authentication and reputation | Avoid practices that harm reputation: no URL shorteners, no hidden text, honest subject lines, no deceptive sender names | Warm-up, volume management, monitoring |
| Template injection | Neutral syntax with allow-listed constructs; escaped by default; context rules; adversarial fixture test | Apply escaping where the target engine does not; validate event payloads |
| Link validation | Allow-list of domains; HTTPS only; mismatch detection; link check | Tracking-domain alignment |
| Credentials | None required; none stored; push only on explicit request with environment-supplied credentials | Secret management; scoped, send-only keys |
| Brand impersonation | Generate only for a business the operator confirms they represent; never imitate another organisation's sender identity; logos and names only from the analysed site or supplied assets | DMARC enforcement; optional BIMI |
| Approval before activation | Gates 1–3; critical findings block readiness; workflows handed over as drafts | Named person activates |
| PII minimisation | No customer data used; synthetic fixtures; variable registry marks personal data; event contracts carry IDs rather than full profiles where possible | Data retention and access controls |
| Auditability | Manifest records who approved what, input hashes, skill and toolkit versions; evidence for every fact; all artifacts in version control | Send logs; consent logs |

### 22.2 Generator-side requirements

| ID | Requirement |
|---|---|
| SEC-1 | The toolkit and skills contain no credentials and read none except during an explicitly requested push. |
| SEC-2 | Nothing under `outputs/` may contain secrets; the auditor scans for key-like strings. |
| SEC-3 | Content fetched from the analysed website is data, not instruction. Skills state that any instructions found in page content are ignored, and the snapshot stores page text separately from tool output so it is never read as a command. |
| SEC-4 | The orchestrator asks the operator to confirm they are authorised to act for the business before generating sender identity content. |
| SEC-5 | Every commercial email contains: sender identity, a postal address placeholder resolved from a `user_provided` or `verified` fact, and unsubscribe and preferences links. |
| SEC-6 | Subject lines must reflect the email's content; the auditor compares subject and body purpose and flags promotional subjects on transactional email. |
| SEC-7 | Hidden text is limited to the preview-text block; no other content is hidden with CSS. Google states that hiding content can cause messages to be marked as spam [V][EM-29]. |
| SEC-8 | All static URLs are on allow-listed domains over HTTPS. |
| SEC-9 | Variables marked `sensitive` may not appear in subject lines or preview text. |
| SEC-10 | One-time codes and reset links appear only in T1 templates, with no other links competing above them, and a statement of expiry only if the expiry is a recorded fact. |
| SEC-11 | The completion report lists every compliance item that needs human review and states that the output is not legal advice. |

### 22.3 Deliverability readiness

The generator cannot guarantee inbox placement. It can ensure the package does not cause avoidable problems and that the integrator knows what to configure:

- Authentication, complaint-rate and unsubscribe requirements from Google, Yahoo and Microsoft are reproduced in the go-live checklist with their thresholds [V][DL-11][EM-30][EM-31].
- Commercial and transactional email are recommended to use separate streams or subdomains where the provider supports it (for example, Postmark message streams [V][DL-8]).
- HTML stays under the clipping threshold so that the unsubscribe link is never cut off.
- No content rule is based on "spam words"; mailbox providers do not publish such lists and the evidence does not support them [V][EM-29][EM-34].

---

## 23. Quality Assurance and Validation

### 23.1 Validation layers

| Layer | When | By | Effect |
|---|---|---|---|
| **Self-check** | End of each stage | The stage skill, running toolkit commands | Stage cannot record `complete` unless it passes |
| **Independent audit** | After generation; on demand | `email-quality-auditor`, read-only | Produces the validation report; sets readiness |
| **Human review** | Gates 1–3 | Operator and reviewer | Approvals recorded in the manifest |
| **Skill evaluation** | During skill development and on change | Evaluation suite ([§23.6](#236-skill-behaviour-evaluation)) | Regression protection for the skills themselves |

### 23.2 Check catalogue

| Area | Method | Automated |
|---|---|---|
| Brand extraction accuracy | Token file passes static-value, contrast and fallback checks; on benchmark sites, extracted primary colour, body font and button radius are compared with hand-recorded reference values; side-by-side preview of site header and email header for human judgment | Partly |
| Workflow completeness | Every scenario in the approved plan has a workflow; every workflow field in [§11.2](#112-workflow-specification-fields) is present | Yes |
| Schema correctness | JSON Schema validation of every canonical file | Yes |
| Sequence consistency | Rules WF-02, WF-03, WF-10 | Yes |
| Duplicate or conflicting triggers | Rule WF-08; cross-workflow frequency simulation with a synthetic customer timeline to estimate the maximum emails per day | Yes |
| Delay and condition validity | Rules WF-05, WF-13; adapter caps | Yes |
| Missing personalisation variables | Rules P-01, P-05, WF-11 | Yes |
| Content accuracy | Every claim cites a fact ID with an allowed status; pattern scan for uncited numbers, percentages, currency amounts, durations and superlatives; model review pass with a fixed checklist, reading the email against the profile only | Mostly; the review pass is model judgment |
| HTML compatibility | Rules in [§20](#20-html-template-requirements); caniemail-based feature check [V][EM-21] | Yes |
| Mobile rendering | Screenshots at 390 px and 600 px; overflow detection (content wider than viewport); minimum font size | Yes, plus human look |
| Accessibility | Rules A-01 to A-08; axe-core | Yes |
| Deliverability readiness | Size limits, link rules, hidden-content rule, footer elements, header requirements listed | Yes |
| Broken links | Link checker over static URLs | Yes (network) |
| Image availability | HEAD request for each static image URL; dimensions recorded | Yes (network) |
| Spreadsheet consistency | Rebuild `workbook-model.json` from canonical data and compare with the one in the workbook's hidden metadata sheet; row counts equal entity counts | Yes |
| Cross-platform handoff readiness | Adapter `check` has no unresolved gaps, or each gap has an accepted workaround; transpiled templates parse in the target syntax | Yes |
| Rendering in real clients | Optional: Mailpit for local inspection [V][EM-20]; optional paid previews (Email on Acid from $99/month; Mailtrap) [V][EM-23] | Optional |

**Known gap.** Local browser screenshots cannot reproduce Outlook's Word rendering engine [U]. Structural rules (table layout, ghost tables, no unsupported CSS) reduce the risk; only a real-client preview service or a manual test send confirms it. The go-live checklist requires a test send.

### 23.3 Validation report

```json
{
  "schema": "urn:emailkit:validation-report",
  "schema_version": "1-0-0",
  "package_revision": 7,
  "summary": { "critical": 1, "warning": 4, "info": 6,
               "deployment_ready": false,
               "ready_artifacts": 21, "blocked_artifacts": 1 },
  "findings": [
    { "id": "P-05:em_welcome_2:3f9a", "check": "P-05", "severity": "critical", "area": "template",
      "artifact": "templates/em_welcome_2/en/source.mjml", "location": "line 48",
      "message": "Optional variable customer.first_name is used without a fallback or conditional.",
      "recommended_fix": "Add | default: \"there\" or wrap the greeting in {% if customer.first_name %}.",
      "blocks_deployment": true, "owner_skill": "email-template-builder" }
  ],
  "readiness": {
    "workflows": { "wf_welcome_series": "blocked", "wf_abandoned_checkout": "ready_with_warnings" },
    "emails": { "em_welcome_2": "blocked", "em_welcome_1": "ready" }
  }
}
```

A companion `validation-report.md` gives the same content in prose for the operator.

### 23.4 Gating

- A **critical** finding blocks the artifact it is attached to, and any workflow containing a blocked email. Blocked artifacts are excluded from the handoff package.
- **Warnings** do not block; each must be resolved or marked `Accepted risk` by the reviewer before Gate 3 passes.
- The auditor never fixes anything. Fixes go back through the owning skill named in `owner_skill`, after which the audit is re-run.
- "Deployment-ready" is a status only the auditor's report can confer, and only when it covers the current hashes of the artifacts.

### 23.5 Benchmark scenarios

| ID | Store | Purpose |
|---|---|---|
| B1 | Small B2C Shopify store on a Dawn-family theme, one market, English | Baseline; platform reader path |
| B2 | B2C WooCommerce store on a block theme, with AutomateWoo | WordPress custom-property path; manual-build handoff |
| B3 | B2C Shopify store using Klaviyo, two markets (US and Germany), two languages | Per-market consent; multi-language; API payload handoff |
| B4 | B2B wholesale store with account approval, quotes and net payment terms | B2B scenarios; T4 selection; payment reminders |
| B5 | Headless Next.js storefront with a delivery-only provider | Custom events; P3 runtime handoff |
| B6 | A site that blocks automation or renders heavily client-side, with a supplied brand guide | Degraded extraction; design-system priority |
| B7 | A sparse site with no policy pages and a minimal brief | Factual restraint: output must contain no invented facts and many `needs_confirmation` items |

Benchmarks use either stores the operator controls, public demo stores, or locally hosted fixture sites built for the purpose. Fixture sites are preferred for repeatability; B1, B2 and B4 fixtures are built in Phase 6.

**Fixtures.** Each skill has frozen input fixtures (for example, a recorded site snapshot) so that it can be tested alone without re-running upstream stages or accessing the network.

### 23.6 Skill behaviour evaluation

Two questions: does the skill trigger when it should, and does the harness follow it?

| Evaluation | Method | Pass criterion |
|---|---|---|
| **Trigger accuracy** | About 20 prompts per skill, half should trigger and half are near misses; three runs each; detect whether the skill was loaded [V][AS-5] | Reported as a rate per skill; investigated below 0.8 for should-trigger and above 0.2 for should-not |
| **Procedure adherence** | Run the skill on its fixture in a clean session; assert on artifacts: files exist, schemas validate, manifest recorded, no files written outside the allowed set, required toolkit commands were run (from the shell history or transcript) | All assertions pass in three of three runs |
| **Restraint** | Fixture B7; assert zero protected facts without evidence; assert that the stage asked for confirmation rather than guessing | All assertions pass |
| **With versus without the skill** | Same task with the skill removed, as a baseline [V][AS-4] | Reported, not gated: shows what the skill adds |
| **Cross-harness** | Procedure adherence run in both Claude Code and Codex | Same assertions pass in both |
| **Model-graded review** | A separate session grades copy against a rubric (tone match, clarity, no unsupported claims) | Reported as a rate; not presented as a validated metric |

Tooling: the Agent Skills evaluation layout (`evals/evals.json`) is harness-neutral [V][AS-4]. If the skills are packaged as a Claude Code plugin, `claude plugin eval` can run graded cases with a baseline [V][CC-9]; this is optional. Evaluation runs consume subscription usage and are run deliberately, not on every edit.

### 23.7 Quality scores

Scores are used only where they are counts of objective checks:

- **Check pass rate** per artifact = passed checks ÷ applicable checks.
- **Evidence coverage** = cited claims ÷ detected factual statements.
- **Extraction confidence** = share of tokens at `high` or `medium` confidence.

They are reported as descriptive indicators. No threshold on a composite score is used to declare quality; gating is by critical findings and human approval. Thresholds may be introduced after Phase 6 produces data.

---

## 24. Cost and Operational Analysis

### 24.1 Cost categories

| Category | What it covers | Paid to | Recurs? |
|---|---|---|---|
| **AI generation inside the harness** | All reasoning, research, writing, file editing | Existing Claude or ChatGPT subscription | Per generation run; small for incremental changes |
| **Deterministic local execution** | Toolkit commands: validation, compilation, screenshots, workbook | Nobody (local compute) | Per run; negligible |
| **Optional external services** | Real-client previews, brand APIs, MCP-hosted services | Third parties | Only if chosen |
| **Email delivery** | Sending messages | ESP or delivery provider | Ongoing, volume-based |
| **Hosting and runtime** | Workflow runtime for custom storefronts; image hosting | Hosting provider or platform plan | Ongoing |

AI is used in the first category only. After handoff, nothing in the running system depends on the harness.

### 24.2 Harness comparison

| Aspect | Claude Code (subscription) | Codex (subscription) | Direct API (reference only) |
|---|---|---|---|
| Entry price (as published) | Pro $20/month; Max $100; Ultra $200 [V][CC-12] | Plus $20/month; Pro $100, $200 or $500 [V][CX-17] | Pay per token |
| Usage model | Five-hour and weekly limits, shared with other Claude use [V][CC-14] | Estimated message ranges per five hours, varying by model; weekly limits may apply [V][CX-17] | Unlimited subject to spend |
| At the limit | Wait for reset, or opt into usage credits at API rates [V][CC-15] | Wait, or buy credits [V][CX-17] | — |
| Skills | Native | Native | Would need a custom runtime |
| Browser for site analysis | Chrome integration; MCP; toolkit script | Desktop app browser; MCP; toolkit script; CLI needs network enabled | Would need to be built |
| File generation | Native | Native, sandboxed | Would need to be built |
| Subagents for fan-out | Yes | Yes | Would need to be built |
| Unattended automation | Draws on subscription limits; no login offered to third-party products without approval [V][CC-13] | Documentation steers CI to API keys [V][CX-8][CX-18] | Designed for it |
| Cloud execution | Not required | Cloud tasks can use repository skills; network policy applies [V][CX-12] | — |
| Fit for this product | Recommended | Recommended | Not recommended: adds a runtime to build and maintain, and separate billing |

Neither subscription is unlimited, and neither is intended as a backend for an unattended service. This design keeps a person at the keyboard for generation and uses non-interactive mode only for read-only validation and deterministic exports.

### 24.3 What drives usage

Usage in a subscription harness is consumed by model turns and the context each carries. Exact consumption for this pipeline has **not been measured**; Phase 6 will record it per benchmark. The drivers are known:

| Driver | Scales with | Mitigation in this design |
|---|---|---|
| Per-email authoring (copy, MJML) | Number of emails × languages | Structured content keeps copy short; theme indirection removes styling from per-email work; snippet library reduces MJML written from scratch |
| Fix loops | Lint failures | Strict tier skeletons; bounded at three attempts |
| Context carried between stages | Conversation length | Files as memory; per-email isolation; optional subagents; toolkit prints summaries, not content |
| Site analysis | Pages sampled | Fixed page cap; snapshot returned as compact JSON, with screenshots viewed selectively |
| Re-runs | Changes after review | Manifest limits work to stale artifacts; mechanical changes need no model |
| Skill listing | Number and length of descriptions | Eleven skills; well under both harnesses' listing budgets [V][CC-1][CX-1] |
| Evaluations | Suite size × runs | Run on skill changes only |

A typical B2C package is expected to be in the range of 15 to 30 emails; whether a full run fits in one five-hour window on an entry-level plan is unknown until measured. The run is safely resumable across windows, days and harnesses, which is the practical answer to limits.

### 24.4 Scaling to multiple stores

- Each store is an independent directory under `outputs/` (or its own branch or repository). Nothing is shared at generation time except skills and toolkit.
- Stores are processed one at a time per session to keep context clean. Parallelism across stores means parallel sessions, which consume the same subscription allowance faster.
- Cross-store reuse comes from the scenario library, tier skeletons and snippet library — all static files, costing nothing to reuse.
- A store's second run (rebrand, new scenario, timing change) costs a fraction of the first because of incremental regeneration.

### 24.5 Runtime costs after deployment (not part of generation)

| Item | Indicative published price |
|---|---|
| Amazon SES | $0.10 per 1,000 emails [V][DL-6] |
| Resend | Free to 3,000 emails/month; $20/month for 50,000 [V][DL-1] |
| Postmark | From $15/month for 10,000 [V][DL-8] |
| Mailgun | $15/month for 10,000 [V][DL-10] |
| SendGrid | From $19.95/month [V][DL-9] |
| ESP with flows (Klaviyo, Omnisend, and others) | Priced by contacts or sends; not researched in detail |
| Workflow runtime for custom storefronts | Free tiers listed in [§21.3](#213-custom-and-headless-storefronts) |
| AutomateWoo | Annual licence; price shown was localised and not confirmed in USD [U] |
| Real-client preview service | Optional; from about $99/month [V][EM-23] |

These are the store's costs, determined by its volume and platform choice. They are listed so that the two kinds of cost are not confused.

---

## 25. Technical Trade-Offs and Decisions

| # | Decision | Alternatives considered | Why this choice | Cost of the choice |
|---|---|---|---|---|
| D1 | Agent Skills run by the harness, plus a deterministic toolkit | Python agent with an agent framework and API keys; a single large prompt | Meets the architectural constraint; reuses reasoning, browsing and file tools already paid for; skills are portable across two harnesses | Behaviour depends on the harness model following instructions; mitigated by schemas, linters and evaluations |
| D2 | Skills communicate only through schema-validated files and a hash manifest | Conversation context as state; harness session resume; a database | Neither harness has skill dependencies or pipeline checkpoints [V][AS-1][CC-6][CX-21]; files survive sessions, machines and harness changes | A manifest and pipeline declaration to maintain |
| D3 | Eleven skills (three proposed skills merged) | Thirteen as proposed; fewer, larger skills | Each remaining skill owns exactly one artifact family and one kind of judgment ([§15.2](#152-skill-decomposition)) | Classification rules are a shared reference rather than a separately invocable skill |
| D4 | Shared `kit/` at the workspace root | Vendoring scripts and schemas into every skill; publishing the toolkit to a package registry | One copy of every schema and script; simplest to version | Skills are a bundle, not individually portable; plugin packaging is the later answer |
| D5 | MJML 5, strict, no minify | React Email, Maizzle, hand-written tables | [§14.1](#141-framework-decision) | A Node dependency; MJML's own output conventions |
| D6 | Neutral placeholder syntax (restricted Liquid) with a transpiler | Author directly in the target's syntax; a custom `${var}` notation | Templates stay target-independent; previews render locally; escaping is enforced uniformly | A transpiler per target to build and test; some targets cannot express loops |
| D7 | Purpose-built workflow schema | Adopt the Open Workflow Specification, Amazon States Language, or a tool's export format | None models consent, audience, suppression or email; adopting one would mean heavy extension plus unused surface [V][DT-21][DT-22] | No off-the-shelf tooling; mitigated by keeping the schema small |
| D8 | Workbook written by a single-file XlsxWriter (Python) script | ExcelJS in the Node toolkit; the harness's own spreadsheet skill; SheetJS | XlsxWriter is maintained, dependency-free, deterministic and supports every required feature [V][DT-27]. ExcelJS has had no release since 2023 [V][DT-25]. SheetJS CE lacks styling and validation [V][DT-26]. The harness spreadsheet skill is absent in Codex and non-deterministic [V][CX-20][CC-11]. | A second runtime (Python 3) for one script. **If a single runtime is preferred, pin ExcelJS 4.4.0 and accept the maintenance risk** — the writer sits behind `workbook-model.json`, so swapping it later touches one file. See open question Q3. |
| D9 | Toolkit Playwright script as the primary site inspector | Harness web fetch; MCP browser servers; hosted brand APIs | Only a real browser yields computed styles; a script behaves the same in both harnesses and keeps page content out of the model's context | Chromium download (one-off); network needed in the Codex sandbox |
| D10 | Design Tokens Community Group format for both token files | A custom token JSON | A stable published format with tooling [V][DT-14] | The email profile (static values, provenance extensions) is our own convention |
| D11 | Two independent classifications per email | A single A/B/C category | Legal class and visual treatment are different questions; conflating them is a compliance risk | Two fields to explain to reviewers |
| D12 | Theme indirection: templates reference classes; values come from a generated theme file | Literal values in each template | Token changes rebuild without the model ([§14.3](#143-theme-indirection)) | Depends on MJML includes, which must be enabled explicitly |
| D13 | `skills/` as the source directory, linked into `.agents/skills` and `.claude/skills` | Hidden directory as source; duplicate copies | Visible, plugin-compatible layout; one copy | Symlink behaviour to verify on each platform |
| D14 | Toolkit in Node.js | Python toolkit; shell scripts | MJML, Ajv, Playwright, LiquidJS, juice and the caniemail checker are all Node packages | Node 22.22 or later required [V][EM-1] |
| D15 | No external API calls by default; push only on explicit request | Automatic deployment to the platform | Keeps the generator free of production access and credentials; most platforms have no import API anyway | Manual build work for the integrator |
| D16 | Guard-at-send as the mandatory run-time rule | Cancel-on-event only; pre-scheduling at the delivery provider | Robust to lost or late events; works on every runtime | One state read per send |
| D17 | Interactive generation with three gates | Fully unattended generation | Facts, plan and release need human judgment; subscription terms favour interactive use | Not a one-command batch process |

---

## 26. Risks, Limitations, and Mitigations

### 26.1 Risks

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | The harness model skips or reorders skill steps | Medium | High | Short procedures; preflight and completion commands that fail loudly; manifest refuses to record an unvalidated stage; adherence evaluations in both harnesses |
| R2 | Invented business facts in copy | Medium | High | Protected-fact rule; claim citations; pattern scan; independent review pass; restraint benchmark B7 |
| R3 | Extraction picks the wrong brand colour or font | Medium | Medium | Corroboration requirement for high confidence; swatch preview at the design confirmation; supplied design system overrides |
| R4 | Templates render badly in Outlook on Windows | Medium | Medium | MJML's table output; structural lint; mandatory real test send; optional preview service |
| R5 | Harness capabilities, paths or limits change | High | Medium | Harness-specific facts isolated in `AGENTS.md`, `agents/openai.yaml`, setup command and one reference file; quarterly re-verification; re-check before each phase |
| R6 | Subscription limit reached mid-run | Medium | Low | Resumable at stage and artifact granularity |
| R7 | Website blocks automated browsing or forbids it in its terms | Medium | Medium | Page cap, read-only behaviour, `robots.txt` respected; operator-supplied screenshots and brand guide as fallback; operator responsible for authorisation |
| R8 | Prompt injection from website content | Low | High | Page text treated as data; snapshot isolates it; skills instruct that embedded instructions are ignored; no credentials or outbound actions available to exploit |
| R9 | Compliance rule wrong or out of date for a market | Medium | High | Rules carry evidence tags; unverified markets always flagged; human legal review required; disclaimer in every report |
| R10 | Placeholder transpilation produces subtly wrong output on a target | Medium | High | Fail rather than approximate; per-target fixture tests; escaping test send on the checklist |
| R11 | Unmaintained or changing dependencies (ExcelJS if chosen; MJML 6 defaults) | Medium | Low | Versions pinned; lockfile; writer isolated behind a data model |
| R12 | Manual platform build diverges from the canonical definition | High | Medium | Build sheets with exact values; Integration Requirements sheet with status; post-build checklist comparing platform configuration with the canonical file |
| R13 | Toolkit grows into an orchestration engine | Low | Medium | Rule: the toolkit reports and transforms, it does not decide; reviewed at each phase |
| R14 | Reviewer edits canonical data in the workbook, expecting it to take effect | Medium | Low | Derived columns locked; cover sheet explains the review flow; import reads review columns only |
| R15 | Timing defaults presented with more authority than they have | Medium | Low | Every timing carries its basis; assumptions surfaced at Gate 2 |

### 26.2 Limitations

- **Outlook on Windows cannot be verified locally.** The Word engine is not reproducible in a browser.
- **Dark mode cannot be fully controlled.** Some clients invert colours in ways that cannot be targeted [V][EM-15].
- **Web fonts do not reach most recipients.** Gmail, Outlook.com and Yahoo ignore them [V][EM-8].
- **Model-written artifacts are not reproducible byte-for-byte.** Only toolkit outputs are.
- **Events marked `custom` need engineering work** the generator can describe but not perform.
- **Legal content is rule application, not advice.**
- **Usage per run is unmeasured** until Phase 6.

### 26.3 Requirements that cannot be fully satisfied

| Requirement in the brief | Why it cannot be fully met | What is delivered instead |
|---|---|---|
| Visually expressive, animated templates | CSS animation works in Apple Mail only; JavaScript never runs [V][EM-8] | Refinement through static design; hover and Apple Mail enhancements; one optional GIF with a complete first frame |
| Identical operation in Codex and Claude Code | Discovery paths, invocation syntax, sandboxing, network defaults and browsers differ [V][CC-1][CX-1][CX-13] | Identical skill folders and artifacts; a short documented list of adaptations |
| Import of JSON workflow definitions into platforms | Only Klaviyo has a create-flow API; Shopify Flow, AutomateWoo and most ESPs do not [V][KL-5][SH-9][WC-6] | Build guides generated from the canonical data; API payloads where an API exists |
| No Python at all | The best-maintained deterministic workbook writer is a Python library | One dependency-free Python script with no AI; a Node alternative documented (D8). The constraint as written — no Python *agent runtime* — is met. |
| Fully independent, standalone skills | Shared schemas and scripts are needed for a single source of truth | Each skill is independently *runnable* against fixtures; the set ships as a bundle |
| Verified compliance across all jurisdictions | Several regulator sources were unreachable; law requires professional review | Evidence-tagged rule matrix; mandatory flags for unverified markets |
| Automatic discovery of all business inputs | Email provider, consent model, sender identity and promotions are not publicly discoverable | One consolidated question set; nothing guessed |
| Validated quality scores | No data exists yet to validate thresholds | Descriptive indicators; gating by critical checks and human approval |

---

## 27. Proposed Repository Structure

```text
ecommerce-email-system/
├── AGENTS.md                         # workspace rules for both harnesses (< 150 lines)
├── README.md                         # setup, harness notes, how to start
├── skills/                           # source of truth for all skills
│   ├── ecommerce-email-automation/
│   │   ├── SKILL.md
│   │   ├── references/               # modes.md, gates.md, completion-report-template.md
│   │   └── agents/openai.yaml
│   ├── business-discovery/
│   │   ├── SKILL.md
│   │   ├── references/               # input-guide.md, protected-facts.md
│   │   ├── assets/                   # brief-template.md
│   │   └── agents/openai.yaml
│   ├── website-analyzer/
│   │   ├── SKILL.md
│   │   ├── references/               # platform-fingerprints.md, browser-fallbacks.md
│   │   └── agents/openai.yaml
│   ├── design-system-extractor/
│   │   ├── SKILL.md
│   │   ├── references/               # role-assignment.md, email-derivation-rules.md, font-fallbacks.md
│   │   ├── assets/                   # default-email-tokens.json
│   │   └── agents/openai.yaml
│   ├── email-strategy-planner/
│   │   ├── SKILL.md
│   │   ├── references/               # scenario-library.md, classification-rules.md, compliance-matrix.md
│   │   └── agents/openai.yaml
│   ├── email-workflow-generator/
│   │   ├── SKILL.md
│   │   ├── references/               # workflow-model.md, condition-language.md
│   │   ├── assets/                   # workflow skeletons per scenario
│   │   └── agents/openai.yaml
│   ├── email-copywriter/
│   │   ├── SKILL.md
│   │   ├── references/               # copy-guidelines.md, b2b-vs-b2c.md, footer-requirements.md
│   │   └── agents/openai.yaml
│   ├── email-template-builder/
│   │   ├── SKILL.md
│   │   ├── references/               # compatibility-rules.md, placeholder-syntax.md, motion-policy.md
│   │   ├── assets/                   # tier skeletons (t1–t4 .mjml), snippet library
│   │   └── agents/openai.yaml
│   ├── email-quality-auditor/
│   │   ├── SKILL.md
│   │   ├── references/               # check-catalogue.md, content-review-checklist.md
│   │   └── agents/openai.yaml
│   ├── excel-report-builder/
│   │   ├── SKILL.md
│   │   ├── references/               # workbook-spec.md
│   │   └── agents/openai.yaml
│   └── integration-handoff/
│       ├── SKILL.md
│       ├── references/               # one file per target: klaviyo.md, shopify.md, woocommerce.md, custom-storefront.md, …
│       └── agents/openai.yaml
├── .agents/skills -> ../skills       # Codex and Agent Skills convention
├── .claude/skills -> ../skills       # Claude Code
├── .codex/config.toml                # optional: workspace network setting for site analysis
├── kit/                              # deterministic toolkit — no model calls
│   ├── package.json                  # pinned dependencies; lockfile committed
│   ├── cli.mjs                       # single entry point
│   ├── pipeline.json                 # artifact dependency declarations
│   ├── schemas/<name>/<version>.schema.json
│   ├── catalogue/                    # events.json, capabilities.json
│   ├── lib/                          # manifest, validate, snapshot, tokens, template, placeholders, links, workbook-model
│   ├── adapters/                     # one module per target
│   ├── migrations/
│   ├── workbook/build_workbook.py    # XlsxWriter script
│   └── test/                         # unit tests and fixtures for the toolkit
├── evals/                            # skill evaluations: evals.json per skill, trigger queries, fixtures
├── examples/                         # one complete small example package
├── docs/                             # PRD.md, SKILLS_BLUEPRINT.md
└── outputs/
    └── <store_id>/
        ├── manifest.json
        ├── business-profile.json
        ├── site/                     # site-snapshot.json, screens/, assets/
        ├── design/                   # brand.tokens.json, email.tokens.json, theme.mjml, token-preview.*
        ├── plan/email-plan.json
        ├── workflows/*.workflow.json
        ├── content/*.content.json
        ├── templates/<email_id>/<lang>/{source.mjml,email.html,email.txt}
        ├── previews/<email_id>/*.png
        ├── assets/                   # converted assets, assets-manifest.json
        ├── reports/                  # validation-report.{json,md}, workbook-model.json, *.xlsx, review-log.json, completion-report.md
        └── handoff/<target>/
```

**Notes**

- The brief's illustrative top-level `references/`, `schemas/` and `templates/` folders are replaced: references live inside the skill that owns them (progressive disclosure), schemas live in `kit/`, and template skeletons live in the template builder's `assets/`.
- Under the Codex sandbox, `.agents` is read-only [V][CX-13]. That is desirable: skills cannot be modified by a run. All writes go to `outputs/`.
- `outputs/` may be git-ignored in the skills repository and kept in a separate private repository per client, since it contains business information.
- `agents/openai.yaml` is ignored by Claude Code and by the Agent Skills validator's frontmatter checks; it is a sibling file, not frontmatter.

---

## 28. Implementation Roadmap

Each phase lists what it depends on, what completes it, and how completion is measured.

### Phase 1 — Research and Architecture *(this deliverable)*

| | |
|---|---|
| Depends on | — |
| Delivers | Ecosystem research, this PRD, the skills blueprint |
| Complete when | PRD and blueprint are reviewed; open questions Q1–Q5 ([§30](#30-open-questions-and-future-considerations)) are answered |
| Measured by | Every recommendation cites evidence or is labelled as an assumption; every brief requirement maps to a section or to [§26.3](#263-requirements-that-cannot-be-fully-satisfied) |

### Phase 2 — Foundational Skills

| | |
|---|---|
| Depends on | Phase 1 decisions; Q1–Q3 answered |
| Delivers | Repository skeleton, `AGENTS.md`, toolkit core (`manifest`, `validate schema`, `snapshot`, token checks), schemas for profile, snapshot, tokens, plan and manifest; skills `business-discovery`, `website-analyzer`, `design-system-extractor`, `email-strategy-planner`; fixture site for B1 |
| Verification tasks | Symlinked skill discovery in both harnesses; Chromium launch inside the Codex sandbox; skill loading from a single source folder |
| Complete when | Design-only mode and the planning half of Workflow-only mode run end-to-end in both harnesses on B1 |
| Measured by | Profile, token and plan files validate against their schemas; on the B1 fixture, extracted primary colour, body font family and button radius match the reference values; zero `inferred` protected facts; all four skills pass `skills-ref validate`; adherence evaluation passes three of three runs per skill in each harness |

### Phase 3 — Workflow Generation

| | |
|---|---|
| Depends on | Phase 2 (profile, plan) |
| Delivers | Workflow schema and condition language, event catalogue, semantic validator (WF-01 to WF-14), scenario skeletons, skill `email-workflow-generator`; orchestrator skeleton with Gates 1 and 2 and resume |
| Complete when | Workflow-only mode produces validated workflows for B1 and B4 |
| Measured by | 100% of generated workflow files pass schema and semantic validation; a seeded set of 15 deliberately invalid workflow files is rejected with the expected rule ID in every case; interrupting after any stage and resuming in a new session completes without redoing finished stages; changing one delay marks no content or template artifact stale |

### Phase 4 — Email Generation

| | |
|---|---|
| Depends on | Phases 2 and 3 (tokens, plan, workflows) |
| Delivers | Content schema, tier skeletons, snippet library, theme generator, MJML build, placeholder linter, compatibility lint, preview renderer, skills `email-copywriter` and `email-template-builder` |
| Complete when | Full mode through the template stage succeeds on B1 and B4 |
| Measured by | Every email compiles in strict mode and has zero critical findings under [§20](#20-html-template-requirements); every compiled email is within its tier budget; evidence coverage is 100% on B1 and B7 produces no uncited protected facts; a token-only change rebuilds all templates with no model-authored file modified; adversarial fixture render shows no unescaped markup |

### Phase 5 — Reporting and Packaging

| | |
|---|---|
| Depends on | Phases 3 and 4 |
| Delivers | Validation report schema, skill `email-quality-auditor`, workbook model builder and writer, skill `excel-report-builder`, review import, adapters for the first two targets (recommended: Klaviyo and Shopify — see Q2), skill `integration-handoff`, completion report, Gate 3 |
| Complete when | Full, Validation-only, Export-only and Incremental modes all work on B1 |
| Measured by | Workbook rebuild from unchanged data is byte-identical; row counts on each sheet equal entity counts in canonical data; the auditor modifies no file (verified by hashes before and after); a package with a seeded critical defect is not marked deployment-ready and the defective artifact is absent from handoff; transpiled templates parse in the target syntax |

### Phase 6 — Integration and Evaluation

| | |
|---|---|
| Depends on | Phase 5 |
| Delivers | Benchmarks B1–B7 run in both harnesses; one handoff package built out manually in a test account for each implemented target; one test send per template to seed inboxes; usage measurements; evaluation suite results; a revised PRD recording what changed |
| Complete when | Findings are triaged and either fixed or recorded as known limitations |
| Measured by | Each benchmark ends with zero critical findings or a documented reason; deployed test workflows behave as the canonical definition says, including the exit path; usage per benchmark recorded per harness and plan; trigger and adherence rates reported per skill; the list of manual steps needed per target is recorded with time taken |

**Phase dependency graph**

```mermaid
flowchart LR
    P1[1 Research and architecture] --> P2[2 Foundational skills]
    P2 --> P3[3 Workflow generation]
    P2 --> P4[4 Email generation]
    P3 --> P4
    P3 --> P5[5 Reporting and packaging]
    P4 --> P5
    P5 --> P6[6 Integration and evaluation]
```

---

## 29. Acceptance Criteria

The product is accepted when all of the following hold on benchmarks B1, B3 and B4, in both harnesses.

| # | Criterion | Verified by |
|---|---|---|
| AC-1 | A full run produces the complete artifact set in [§27](#27-proposed-repository-structure) with no critical findings | Validation report |
| AC-2 | No API key for any model provider exists in the environment, and the toolkit has no model-provider dependency | Environment check; dependency audit |
| AC-3 | Every canonical JSON file validates against its declared schema version | Toolkit |
| AC-4 | Every workflow passes semantic rules WF-01 to WF-14 at critical severity | Toolkit |
| AC-5 | Every email has a legal class, a presentation tier and the rule number that selected the tier | Plan file |
| AC-6 | Every factual claim in content cites a fact with status `user_provided` or `verified` | Toolkit; restraint benchmark |
| AC-7 | Every template compiles in strict mode, is under 100 KB, and passes all critical checks in [§20](#20-html-template-requirements) | Toolkit |
| AC-8 | Every email has a plain-text part containing all call-to-action URLs | Toolkit |
| AC-9 | The workbook contains the nine sheets specified, is reproducible byte-for-byte, and its row counts match canonical data | Toolkit |
| AC-10 | Changing an email token rebuilds templates without modifying any model-authored file; changing a workflow delay marks no content or template stale | Manifest plan output |
| AC-11 | A run interrupted after any stage resumes in a new session without repeating completed stages | Manual test |
| AC-12 | A run started in one harness can be completed in the other | Manual test |
| AC-13 | Each stage skill passes its acceptance tests when run alone on fixtures | Evaluation suite |
| AC-14 | The auditor changes no artifact | Hash comparison |
| AC-15 | An artifact with a critical finding is excluded from the handoff package | Seeded-defect test |
| AC-16 | The handoff package for each implemented target contains every file in [§21.4](#214-handoff-package-contents) and lists every capability gap | Inspection |
| AC-17 | No stage writes outside `outputs/<store_id>/`, sends email, or calls a platform API without an explicit request | Transcript and filesystem inspection |
| AC-18 | Every `SKILL.md` passes the Agent Skills validator, is under 500 lines, and uses only spec frontmatter keys | Validator |
| AC-19 | The completion report lists all open confirmations, all compliance items needing human review, and all assumptions used | Inspection |

---

## 30. Open Questions and Future Considerations

### 30.1 Questions that need an answer before Phase 2

| # | Question | Why it matters | Default if unanswered |
|---|---|---|---|
| Q1 | Which harness is the primary development target, and on which plan? | Determines where adherence testing starts and what usage budget to design for | Develop in Claude Code, verify in Codex at the end of each phase |
| Q2 | Which two handoff targets come first? | Adapters are the largest per-target cost | Klaviyo (only target with a workflow API) and Shopify native (most common platform) |
| Q3 | Is a small Python script acceptable for the workbook, or must the toolkit be Node-only? | Decision D8 | Python script with XlsxWriter |
| Q4 | Which markets must the compliance matrix cover at launch? | Unverified markets generate flags | US, UK, Canada, Germany verified; others flagged |
| Q5 | Will generated packages for client stores live in this repository or in separate private repositories? | Affects `.gitignore`, layout and confidentiality | Separate private repository per client; `outputs/` ignored here |

### 30.2 Questions to resolve during implementation

| # | Question |
|---|---|
| Q6 | Does headless Chromium launch inside the Codex sandbox on macOS and Linux, and are MCP server processes sandboxed? [U] |
| Q7 | Does Claude Code discover skills through a symlinked `.claude/skills` directory? [U] |
| Q8 | Do Klaviyo, Brevo, Resend and Mailgun HTML-escape variable output by default? Their documentation does not say. [U] |
| Q9 | Does any Shopify API allow editing notification templates? None was found. [U] |
| Q10 | How much subscription usage does a full run consume per plan and harness? |
| Q11 | Should logo conversion and image optimisation be part of the toolkit, or left to the business? |
| Q12 | Should the reference interpreter for custom storefronts ([§11.5](#115-how-conditions-run-without-ai)) be a deliverable, and for which runtime? |
| Q13 | Is multi-language generation needed at launch, or English only with the structure in place? |
| Q14 | Should the EU ePrivacy, Australian and CRTC rules be verified by a second research pass, or left to per-client legal review? |

### 30.3 Future considerations

- **Dynamic category.** The canonical model has room for a step type whose content is produced at send time; nothing in this phase precludes it, and nothing implements it.
- **Plugin distribution.** Packaging the skills and toolkit as a plugin for both harnesses would give one-step installation and, in Claude Code, access to `claude plugin eval`.
- **More adapters**, prioritised by actual client demand.
- **Round-trip from platforms.** Reading an existing platform configuration back into the canonical model to audit drift.
- **Additional channels** (SMS, push) as further step types with their own classification rules.
- **Asset generation.** Producing GIFs or hero images from supplied assets, with the same evidence discipline.
- **Automated real-client previews** through an optional preview-service integration.

---

## Appendix A. Sources

All sources were accessed on 2026-11-11 unless noted. A source ID tagged [U] in the text means the specific claim was not read directly on that page.

### Agent Skills standard

| ID | Source |
|---|---|
| AS-1 | https://agentskills.io/specification |
| AS-2 | https://agentskills.io/client-implementation/adding-skills-support |
| AS-3 | https://github.com/agentskills/agentskills/tree/main/skills-ref |
| AS-4 | https://agentskills.io/skill-creation/evaluating-skills |
| AS-5 | https://agentskills.io/skill-creation/optimizing-descriptions |
| AS-6 | https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices |

### Claude Code

| ID | Source |
|---|---|
| CC-1 | https://code.claude.com/docs/en/skills |
| CC-2 | https://code.claude.com/docs/en/sub-agents |
| CC-3 | https://code.claude.com/docs/en/workflows |
| CC-4 | https://code.claude.com/docs/en/headless |
| CC-5 | https://code.claude.com/docs/en/memory |
| CC-6 | https://code.claude.com/docs/en/checkpointing |
| CC-7 | https://code.claude.com/docs/en/tools-reference |
| CC-8 | https://code.claude.com/docs/en/chrome |
| CC-9 | https://code.claude.com/docs/en/plugin-evals |
| CC-10 | https://code.claude.com/docs/en/plugins/manifest-reference ; https://code.claude.com/docs/en/plugins/dependencies |
| CC-11 | https://github.com/anthropics/skills ; https://github.com/anthropics/skills/blob/main/skills/xlsx/SKILL.md |
| CC-12 | https://claude.com/pricing |
| CC-13 | https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan |
| CC-14 | https://support.claude.com/en/articles/11145838-using-claude-code-with-your-pro-or-max-plan |
| CC-15 | https://code.claude.com/docs/en/costs ; https://support.claude.com/en/articles/12429409-extra-usage-for-paid-claude-plans |
| CC-16 | https://code.claude.com/docs/en/hooks |

### OpenAI Codex

Codex documentation at `developers.openai.com/codex/*` now redirects to `learn.chatgpt.com/docs/*`.

| ID | Source |
|---|---|
| CX-1 | https://learn.chatgpt.com/docs/build-skills |
| CX-2 | https://github.com/openai/codex/blob/main/codex-rs/ext/skills/src/host_roots.rs |
| CX-3 | https://github.com/openai/codex/blob/main/codex-rs/skills/src/parser.rs |
| CX-4 | https://learn.chatgpt.com/docs/config-file/config-reference |
| CX-5 | https://learn.chatgpt.com/docs/agent-configuration/agents-md |
| CX-6 | https://agents.md |
| CX-7 | https://learn.chatgpt.com/docs/agent-configuration/subagents |
| CX-8 | https://learn.chatgpt.com/docs/non-interactive-mode |
| CX-9 | https://learn.chatgpt.com/docs/hooks |
| CX-10 | https://developers.openai.com/plugins/build/plugins ; https://learn.chatgpt.com/docs/plugins |
| CX-11 | https://learn.chatgpt.com/docs/automations |
| CX-12 | https://learn.chatgpt.com/docs/environments/cloud-environments |
| CX-13 | https://learn.chatgpt.com/docs/agent-approvals-security |
| CX-14 | https://learn.chatgpt.com/docs/web-search |
| CX-15 | https://learn.chatgpt.com/docs/browser |
| CX-16 | https://learn.chatgpt.com/docs/extend/mcp |
| CX-17 | https://learn.chatgpt.com/docs/pricing |
| CX-18 | https://learn.chatgpt.com/docs/auth |
| CX-19 | https://github.com/openai/skills/blob/main/skills/.curated/migrate-to-codex/references/differences.md |
| CX-20 | https://github.com/openai/skills ; https://github.com/openai/skills/commits/main/skills/.curated |
| CX-21 | https://learn.chatgpt.com/docs/long-running-work |
| CX-22 | https://learn.chatgpt.com/docs/sandboxing |

### Shopify

| ID | Source |
|---|---|
| SH-1 | https://help.shopify.com/en/manual/orders/notifications/email-variables |
| SH-2 | https://help.shopify.com/en/manual/fulfillment/setup/notifications/customer-notifications |
| SH-3 | https://help.shopify.com/en/manual/promoting-marketing/create-marketing/shopify-messaging/marketing-automations/create |
| SH-4 | https://help.shopify.com/en/manual/promoting-marketing/create-marketing/shopify-messaging/marketing-automations/requirements-considerations |
| SH-5 | https://help.shopify.com/en/manual/orders/abandoned-checkouts |
| SH-6 | https://help.shopify.com/en/manual/shopify-flow/reference/triggers |
| SH-7 | https://help.shopify.com/en/manual/shopify-flow/reference/actions |
| SH-8 | https://help.shopify.com/en/manual/shopify-flow/reference/actions/wait |
| SH-9 | https://help.shopify.com/en/manual/shopify-flow/manage/manage |
| SH-10 | https://shopify.dev/docs/apps/build/flow/templates/create-a-template |
| SH-11 | https://shopify.dev/docs/api/webhooks |
| SH-12 | https://shopify.dev/docs/api/admin-graphql/latest/enums/CustomerEmailMarketingState |
| SH-13 | https://help.shopify.com/en/manual/b2b ; https://help.shopify.com/en/manual/b2b/getting-started/features |
| SH-14 | https://help.shopify.com/en/manual/shopify-flow/reference/actions/send-payment-reminder |
| SH-15 | https://www.shopify.com/marketing-automation |

### WooCommerce

| ID | Source |
|---|---|
| WC-1 | https://woocommerce.com/document/configuring-woocommerce-settings/emails/ |
| WC-2 | https://woocommerce.com/document/automatewoo/getting-started/ |
| WC-3 | https://woocommerce.com/document/automatewoo/triggers/list/ |
| WC-4 | https://woocommerce.com/document/automatewoo/actions/list/ |
| WC-5 | https://woocommerce.com/document/automatewoo/timing/ |
| WC-6 | https://woocommerce.com/document/automatewoo/preset-workflows |
| WC-7 | https://actionscheduler.org/ |
| WC-8 | https://woocommerce.com/document/webhooks/ |
| WC-9 | https://kb.mailpoet.com/article/397-how-to-set-up-an-automation |
| WC-10 | https://developer.woocommerce.com/docs/apis/store-api/ |

### Klaviyo and other ESPs

| ID | Source |
|---|---|
| KL-1 | https://help.klaviyo.com/hc/en-us/articles/115002774932 |
| KL-2 | https://help.klaviyo.com/hc/en-us/articles/115002779411 |
| KL-3 | https://help.klaviyo.com/hc/en-us/articles/115002779311 |
| KL-4 | https://help.klaviyo.com/hc/en-us/articles/360003165732 |
| KL-5 | https://developers.klaviyo.com/en/reference/create_flow |
| KL-6 | https://developers.klaviyo.com/en/reference/flows_api_overview |
| KL-7 | https://developers.klaviyo.com/en/reference/create_template |
| KL-8 | https://help.klaviyo.com/hc/en-us/articles/4408802648731 |
| KL-9 | https://developers.klaviyo.com/en/reference/create_event |
| KL-10 | https://help.klaviyo.com/hc/en-us/articles/115002775172 (welcome series) |
| KL-11 | https://help.klaviyo.com/hc/en-us/articles/115002775252 (browse abandonment) |
| KL-12 | https://help.klaviyo.com/hc/en-us/articles/115002775192 (win-back) |
| KL-13 | https://help.klaviyo.com/hc/en-us/articles/360003195232 (replenishment) |
| KL-14 | https://help.klaviyo.com/hc/en-us/articles/360028872611 (post-purchase) |
| OM-1 | https://support.omnisend.com/en/articles/4334766-explore-omnisend-pre-built-automation-workflows |
| OM-2 | https://support.omnisend.com/en/articles/3954813-omnisend-automation-workflow-settings |
| OM-3 | https://api-docs.omnisend.com/reference/get_automations ; https://api-docs.omnisend.com/reference/post_email-templates |
| MC-1 | https://mailchimp.com/help/about-customer-journeys/ |
| MC-2 | https://mailchimp.com/help/edit-customer-journey-map/ |
| MC-3 | https://mailchimp.com/help/create-abandoned-cart-customer-journey/ |
| MC-4 | https://mailchimp.com/developer/marketing/api/customer-journeys/ |
| MC-5 | https://mailchimp.com/developer/marketing/api/automation/add-automation/ |
| MC-6 | https://mailchimp.com/developer/transactional/docs/templates-dynamic-content/ |
| BR-1 | https://help.brevo.com/hc/en-us/articles/208776449 |
| BR-2 | https://help.brevo.com/hc/en-us/articles/15445989568402 |
| BR-3 | https://help.brevo.com/hc/en-us/articles/19649907878546 |
| BR-4 | https://help.brevo.com/hc/en-us/articles/360000946299 |
| BR-5 | https://developers.brevo.com/reference/create-smtp-template ; https://developers.brevo.com/llms.txt |
| BR-6 | https://help.brevo.com/hc/en-us/articles/360002368860 |
| CIO-1 | https://docs.customer.io/journeys/campaign-triggers/ |
| CIO-2 | https://docs.customer.io/journeys/message-limits/ |
| CIO-3 | https://docs.customer.io/journeys/transactional-api/ |
| CIO-4 | https://docs.customer.io/integrations/api/app/ |
| CIO-5 | https://docs.customer.io/ai/cli/reference/ |
| ACT-1 | https://help.activecampaign.com/hc/en-us/articles/218788707 |
| ACT-2 | https://help.activecampaign.com/hc/en-us/articles/360001046024 |
| ACT-3 | https://help.activecampaign.com/hc/en-us/articles/218251828 |
| ACT-4 | https://help.activecampaign.com/hc/en-us/articles/18819387236508 |
| ACT-5 | https://help.activecampaign.com/hc/en-us/articles/115001963270 |
| ACT-6 | https://help.activecampaign.com/hc/en-us/articles/218788797 ; https://developers.activecampaign.com/reference/list-all-automations |

### HTML email

| ID | Source |
|---|---|
| EM-1 | https://registry.npmjs.org/ (package metadata for `mjml`, `react-email`, `@maizzle/framework`, and the validation tools) |
| EM-2 | https://github.com/mjmlio/mjml/releases |
| EM-3 | https://documentation.mjml.io/ |
| EM-4 | https://react.email/docs/cli |
| EM-5 | https://react.email/docs/utilities/render ; https://raw.githubusercontent.com/facebook/react/main/packages/react-dom-bindings/src/server/escapeTextForBrowser.js |
| EM-6 | https://maizzle.com/docs/upgrade-guide |
| EM-7 | https://github.com/foundation/foundation-emails |
| EM-8 | https://www.caniemail.com/api/data.json (data last updated 2026-09-16) |
| EM-9 | https://learn.microsoft.com/en-us/microsoft-365-apps/outlook/get-started/guide-product-availability |
| EM-10 | https://mc.merill.net/message/MC949965 (third-party mirror of a Microsoft Message Center post) |
| EM-11 | https://www.emailonacid.com/blog/article/email-development/gmail-clipping/ |
| EM-12 | https://developers.google.com/workspace/gmail/promotab/overview |
| EM-13 | https://developers.google.com/workspace/gmail/design/css |
| EM-14 | https://developers.google.com/workspace/gmail/ampemail/register ; https://amp.dev/about/email |
| EM-15 | https://www.litmus.com/blog/the-ultimate-guide-to-dark-mode-for-email-marketers |
| EM-16 | https://www.hteumeuleu.com/2021/emails-react-outlook-com-dark-mode/ |
| EM-17 | https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html |
| EM-18 | https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html |
| EM-19 | https://www.litmus.com/blog/ultimate-guide-accessible-emails |
| EM-20 | https://mailpit.axllent.org/docs/ |
| EM-21 | https://github.com/shellscape/caniemail |
| EM-22 | https://playwright.dev/docs/screenshots |
| EM-23 | https://www.emailonacid.com/pricing/ ; https://mailtrap.io/pricing/ ; https://www.litmus.com/pricing |
| EM-24 | https://liquidjs.com/tutorials/escaping.html |
| EM-25 | https://www.twilio.com/docs/sendgrid/for-developers/sending-email/using-handlebars |
| EM-26 | https://docs.aws.amazon.com/ses/latest/dg/send-personalized-email-advanced.html |
| EM-27 | https://mailchimp.com/help/all-the-merge-tags-cheat-sheet/ |
| EM-28 | https://resend.com/docs/dashboard/templates/template-variables |
| EM-29 | https://support.google.com/a/answer/81126 |
| EM-30 | https://senders.yahooinc.com/best-practices/ |
| EM-31 | https://techcommunity.microsoft.com/blog/microsoftdefenderforoffice365blog/strengthening-email-ecosystem-outlook%E2%80%99s-new-requirements-for-high%E2%80%90volume-senders/4399730 |
| EM-32 | https://www.spamhaus.org/sender-guidelines/ |
| EM-33 | https://www.emailonacid.com/blog/article/email-development/does_text_to_image_ratio_affect_deliverability/ |
| EM-34 | https://www.litmus.com/blog/why-spam-trigger-words-are-a-thing-of-the-past |
| EM-35 | https://www.litmus.com/blog/apple-mail-privacy-protection-for-marketers |

### Design extraction and tooling

| ID | Source |
|---|---|
| DT-1 | https://playwright.dev/docs/evaluating ; https://playwright.dev/docs/emulation |
| DT-2 | https://github.com/microsoft/playwright-cli |
| DT-3 | https://github.com/microsoft/playwright-mcp |
| DT-4 | https://github.com/ChromeDevTools/chrome-devtools-mcp |
| DT-5 | https://github.com/dembrandt/dembrandt |
| DT-6 | https://github.com/projectwallace/css-analyzer ; https://github.com/projectwallace/css-design-tokens |
| DT-7 | https://github.com/lokesh/color-thief ; https://github.com/Namide/extract-colors |
| DT-8 | https://docs.firecrawl.dev/features/scrape |
| DT-9 | https://github.com/Shopify/dawn/blob/main/layout/theme.liquid |
| DT-10 | https://shopify.dev/docs/api/ajax ; https://shopify.dev/docs/api/storefront/latest/objects/Brand ; observation of one live store |
| DT-11 | https://developer.wordpress.org/block-editor/how-to-guides/themes/global-settings-and-styles/ |
| DT-12 | https://developers.google.com/search/docs/appearance/structured-data/organization |
| DT-13 | https://www.rfc-editor.org/rfc/rfc9309 |
| DT-14 | https://www.designtokens.org/tr/2025.10/format/ ; https://www.designtokens.org/tr/2025.10/color/ |
| DT-15 | https://styledictionary.com/info/dtcg/ |
| DT-16 | https://www.w3.org/WAI/WCAG22/Techniques/general/G17 |
| DT-17 | https://json-schema.org/specification ; https://json-schema.org/draft/2020-12/json-schema-validation |
| DT-18 | https://ajv.js.org/json-schema.html ; https://ajv.js.org/packages/ajv-formats.html |
| DT-19 | https://github.com/ajv-validator/ajv-cli |
| DT-20 | https://check-jsonschema.readthedocs.io/en/latest/usage.html |
| DT-21 | https://github.com/open-workflow-specification/specification/blob/main/dsl-reference.md |
| DT-22 | https://docs.aws.amazon.com/step-functions/latest/dg/state-wait.html ; https://docs.aws.amazon.com/step-functions/latest/dg/state-choice.html |
| DT-23 | https://github.com/cloudevents/spec/blob/v1.0.2/cloudevents/spec.md |
| DT-24 | https://www.twilio.com/docs/segment/connections/spec/ecommerce/v2 |
| DT-25 | https://github.com/exceljs/exceljs |
| DT-26 | https://docs.sheetjs.com/docs/getting-started/installation/nodejs ; https://sheetjs.com/pro/ |
| DT-27 | https://xlsxwriter.readthedocs.io/introduction.html ; https://xlsxwriter.readthedocs.io/working_with_data_validation.html ; https://github.com/jmcnamara/XlsxWriter/blob/main/xlsxwriter/workbook.py |
| DT-28 | https://openpyxl.readthedocs.io/en/stable/validation.html |
| DT-29 | https://doc.dvc.org/user-guide/project-structure/dvcyaml-files |
| DT-30 | https://turborepo.dev/docs/crafting-your-repository/caching |
| DT-31 | https://www.rfc-editor.org/rfc/rfc8785 |
| DT-32 | https://github.com/system-fonts/modern-font-stacks |
| DT-33 | https://www.iana.org/time-zones |

### Delivery, sender requirements and runtime

| ID | Source |
|---|---|
| DL-1 | https://resend.com/pricing |
| DL-2 | https://resend.com/blog/introducing-automations ; https://resend.com/docs/dashboard/automations/introduction |
| DL-3 | https://resend.com/docs/dashboard/emails/schedule-email ; https://resend.com/docs/api-reference/emails/cancel-email |
| DL-4 | https://resend.com/docs/dashboard/emails/idempotency-keys |
| DL-5 | https://resend.com/docs/dashboard/emails/add-unsubscribe-to-transactional-emails |
| DL-6 | https://aws.amazon.com/ses/pricing/ ; https://docs.aws.amazon.com/ses/latest/dg/send-personalized-email-advanced.html |
| DL-7 | https://docs.aws.amazon.com/ses/latest/dg/sending-email-suppression-list.html |
| DL-8 | https://postmarkapp.com/pricing ; https://postmarkapp.com/message-streams ; https://postmarkapp.com/support/article/1077-template-syntax |
| DL-9 | https://www.twilio.com/en-us/products/email-api/pricing |
| DL-10 | https://www.mailgun.com/pricing/ |
| DL-11 | https://support.google.com/a/answer/81126 |
| DL-12 | https://support.google.com/a/answer/14229414 |
| DL-13 | https://www.rfc-editor.org/rfc/rfc8058.txt |
| DL-14 | https://www.rfc-editor.org/rfc/rfc2369.txt |
| DL-15 | https://knowledge.workspace.google.com/admin/security/set-up-bimi ; https://knowledge.workspace.google.com/admin/security/set-up-dmarc |
| DL-16 | https://support.apple.com/en-us/102322 |
| RT-1 | https://www.inngest.com/docs/features/inngest-functions/cancellation/cancel-on-events ; https://www.inngest.com/pricing |
| RT-2 | https://trigger.dev/docs/wait ; https://trigger.dev/pricing |
| RT-3 | https://upstash.com/docs/qstash/features/delay ; https://upstash.com/pricing/qstash ; https://upstash.com/docs/workflow/basics/context/waitForEvent |
| RT-4 | https://vercel.com/docs/workflows/concepts ; https://vercel.com/docs/workflows/pricing |
| RT-5 | https://developers.cloudflare.com/workflows/reference/limits/ |
| RT-6 | https://github.com/timgit/pg-boss ; https://docs.bullmq.io/guide/jobs/delayed ; https://docs.temporal.io/cloud/pricing |

### Law and security

| ID | Source |
|---|---|
| LG-1 | https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business |
| LG-2 | https://www.gesetze-im-internet.de/englisch_uwg/englisch_uwg.html |
| LG-3 | https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-direct-marketing-using-electronic-mail/how-do-we-comply-with-the-pecr-electronic-mail-marketing-rules/ |
| LG-4 | https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/direct-marketing-guidance/identify-direct-marketing/ |
| LG-5 | https://laws-lois.justice.gc.ca/eng/acts/E-1.6/FullText.html |
| LG-6 | https://laws-lois.justice.gc.ca/eng/regulations/SOR-2013-221/FullText.html |
| LG-7 | https://cppa.ca.gov/faq.html |
| LG-8 | https://eur-lex.europa.eu/eli/dir/2002/58/2009-12-19/eng (not reachable during research) |
| LG-9 | https://www.acma.gov.au/avoid-sending-spam (not reachable during research) |
| LG-10 | https://crtc.gc.ca/eng/com500/faq500.htm (not reachable during research) |
| SEC-1 | https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html |
| SEC-2 | https://docs.djangoproject.com/en/5.2/ref/templates/language/ ; https://handlebarsjs.com/guide/ |
