# Benchmarks & results

Measured results from the agents, the harness, and real client builds. Each number links to the report or script that produced it, and none were estimated. Client names, store domains, prices and account screenshots are left out on purpose: the raw evidence stays in each private client repo and in the gitignored [`benchmarks/clients/`](#per-client-evidence-private) folder.

> **Reading the numbers honestly.** Client builds pass through hard, evidence-backed gates. A stage only shows as *passed* when its evidence hash matches the current inputs. "Prototype" and "blocked" are real states: the harness refuses to call a build launch-ready while, for example, catalog prices are still placeholders.

---

## 1. Automated test coverage across the agents

| Agent | Kind | Tests | Extra evaluations |
|---|---|---:|---|
| `seo_agents` | Python · LangGraph | **1,497** (110 files) | 19 golden fixture sites scored; up to 27 run evaluators |
| `email_agent` | Skills + Node kit | **199** | 79 eval cases across 11 skills · runtime rules RT-01…RT-19 |
| `email_agent_premium` | Python · LangGraph | **117** | ruff lint + format gate |
| `whatsapp_agent_premium` | Python · LangGraph | **109** | 14 offline acceptance evals |
| `image_agent` | Skills + Python | **102** | deterministic QA + 3 judgement gates per image |
| `pinterest_agent` | Python · LangGraph | **72** | dry-run publish path |
| `pinterest_agent_premium` | Python · LangGraph | **58** | dry-run publish path |
| `whatsapp_agent` | Skills + Node kit | **33** | 45 golden conversations · 16 validation cases |
| **Total** | | **2,187** | |

Counted from `def test_*` (Python) and `test(` / `it(` (Node) in each agent's test folder on 2026-12-05. Shared contracts are tested in three runtimes (the agent's JavaScript reference, the Shopify TypeScript runtime and the WordPress PHP runtime), and all three must pass the same golden vectors ([`agents/contracts`](../agents/contracts/README.md)).

## 2. Design-system retrieval benchmark

How much context an agent has to load to find the right design-system guidance. Source: [`design_system/benchmarks/results/summary.json`](../design_system/benchmarks/results/summary.json) · method: [`Retrieval Benchmark - Guide.md`](../design_system/benchmarks/Retrieval%20Benchmark%20-%20Guide.md).

| Metric | Baseline | Optimized | Change |
|---|---:|---:|---:|
| Tasks answered correctly | 11 / 14 | **14 / 14** | +3 |
| Retrieved input tokens | 343,097 | **166,315** | **−51.5 %** |
| File reads | 420 | **232** | −44.8 % |
| Retrieval wall time | 698.7 ms | **67.8 ms** | **10.3× faster** |
| Duplicate paragraphs in corpus | 231 | **79** | −65.8 % |
| Off-limits artifacts leaked into context (probe) | 11 | **0** | eliminated |

Tokens counted with `tiktoken` (`o200k_base`). These are offline, deterministic retrieval policies; the comparison against live agent sessions has not been run yet.

## 3. Harness quality

| Measure | Result | Source |
|---|---|---|
| Harness regression suite, after the v2.3 upgrade | Shopify **91 / 91**, WordPress **91** passing (2 skipped), up from 85 per repo | `boilerplate/harness-evaluation-2026-11-20.md` |
| Knowledge-vault lint (both boilerplates) | 246 + 204 notes, 2,706 links, **0 errors** | `website/reports/boilerplate-harness-upgrade-2026-11-21/` |
| WhatsApp Premium plugin integration | 129 Python tests · 14 AI evals · 67 Shopify · 20 WordPress · 12 runtime assertions | `website/reports/whatsapp-premium-plugins-2026-11-22/` |
| Marketing plugins (email + WhatsApp) | Shopify 61 tests / 218 expectations · WP-CLI 20 / 93 · WP native 16 | `website/reports/marketing-plugins-implementation-2026-11-22/` |
| Pinterest plugins | Python 51 + 75 (premium) · Shopify 12 tests / 46 assertions · WordPress 21 | [`boilerplate/shopify-boilerplate/docs/pinterest-plugin-verification-2026-11-22.md`](../boilerplate/shopify-boilerplate/docs/pinterest-plugin-verification-2026-11-22.md) |

`website/reports/` and `boilerplate/harness-evaluation-*.md` are local working reports (gitignored), so their paths are given for reference.

### The audit that drove harness v3

An independent rubric scored the first generated storefront (27 cases, 10 weighted categories) at **37.5 / 100**. The gaps were reference research, product pages, media and content: the output was generic rather than industry-specific. That score drove the harness v3 changes now in `main`:

- mandatory competitor and reference research (5 direct + 3 aspirational sites, crawled);
- three art-directed concepts that must differ on at least 4 axes, with a signed owner pick;
- art-directed asset jobs through `image_agent`;
- browser visual QA (capture → reference diff → vision judge, up to 3 rounds);
- an admin-editability contract.

Source: the local agent-benchmark report of 2026-11-21 under `website/reports/` (single reviewer, explicitly not a statistical benchmark).

---

## 4. Client builds

### Furniture retailer: Shopify (Hydrogen), first prototype · Nov 2026

| Check | Result |
|---|---|
| Application tests | **93** passed, plus 2 database tests and **67** HTTP assertions |
| Harness tests | **94** passed; storefront + admin typecheck and build pass |
| Catalog | **259** products imported with source provenance; all **1,433** original media files hash-verified |
| Media pipeline | **1,172** optimized WebP derivatives, 45.9 MB in total, largest 157 KB |
| Responsive QA | **25** page × width combinations (320 → 1440 px) with no horizontal overflow |
| Launch gate | Correctly **blocked**: prototype prices and 6 open launch blockers, recorded in `acceptance.json` |

### Furniture retailer: Shopify rebuild on harness v3 · Nov 2026

| Check | Result |
|---|---|
| Harness stages | **6 / 6** pre-design checkpoints passed (explore, intake, catalog, scope, marketplace, scaffold) |
| Catalog validation | 259 products, schema validation **passed with 0 errors** (prototype until real prices are supplied) |
| Concept exploration | **3** art-directed directions built as running code from the same inputs (caramel arc · model index · upholstery rooms), with live `/design-preview` pages for the owner to pick from |
| Editability contract | 1,590–1,600 merchant-editable values statically mapped per concept; remaining admin round-trip checks block launch until verified |

### Furniture retailer: WordPress (WooCommerce) · Nov 2026

| Check | Result |
|---|---|
| Harness stages | explore → scaffold passed; design gate pending owner approval |
| SEO audit | **18** pages audited; **51** proposed changes (1 critical · 10 major · 39 minor · 1 info), 31 of them code edits and 19 admin migrations |
| SEO run self-evaluation | Overall **0.953**: 17 evaluators passed, 5 failed, 4 skipped, in **5.35 s** |
| Keyword research | 320 keyword candidates across 10 pages (ran in source-only mode, with no live metrics provider) |

> No Lighthouse scores are reported yet. Lighthouse CI is configured in every Shopify client (`packages/verify/lighthouserc.json`: 3 mobile runs at 390×844) and runs at the `verify` stage, which these builds have not reached. When it runs, the collector below picks the scores up automatically.

---

## Per-client evidence (private)

Every client repo writes its own evidence under `<client>/context/`: harness state, catalog validation, editability, acceptance, SEO reports and Lighthouse runs. One command collects all of it:

```bash
python3 scripts/docs/collect_benchmarks.py                    # clients/ next to the repo (or ../clients)
python3 scripts/docs/collect_benchmarks.py --clients ~/clients
```

```
benchmarks/clients/            ← gitignored: client data never reaches the public repo
├── SUMMARY.md                 one table across every client
└── <client>/
    ├── summary.json           extracted metrics (stages, catalog, editability, SEO, Lighthouse medians)
    └── raw/…                  copies of the evidence files they came from
```

Copy the numbers you want to publish from `SUMMARY.md` into this page by hand, without domains, prices, contact details or account screenshots.
