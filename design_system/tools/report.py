"""Summarize the actual saved QA evidence without claiming runtime certification."""
from pathlib import Path
import json
ROOT=Path(__file__).resolve().parents[1];QA=ROOT/'previews/qa'
static=json.loads((QA/'design-system-static-results.json').read_text())
browser=json.loads((QA/'design-system-browser-results.json').read_text()) if (QA/'design-system-browser-results.json').exists() else None
lines=['# Validation evidence','','[Home](../../Design%20System%20-%20Home.md) · [Verification guide](../../guides/Component%20and%20Platform%20Verification%20-%20Guide.md)','','This report summarizes saved automated results for the canonical reference library. It does not certify accessibility or validate platform adapters.','','## Static checks','',f'Run: {static["date"]} · Result: **{static["result"]}**','', '| Check | Count |','| --- | ---: |']
labels={'unique_graph_labels':'Unique Obsidian graph note labels','local_links':'Existing local Markdown/HTML/CSS-import targets','markdown_notes':'Markdown notes','html_references':'Standalone HTML pages including catalog','base_tokens':'Base tokens resolved','color_pairs':'Selected contrast pairs across four brand/mode combinations','catalog_entries':'Unique catalog entries with metadata/dependency checks'}
lines += [f'| {labels.get(k,k)} | {v} |' for k,v in static['checks'].items()]
lines += ['','Metadata/catalog agreement, acyclic dependency IDs, unique HTML IDs, ARIA/label targets, required CSS variables and selected text/UI color pairings were checked. [Raw static results](design-system-static-results.json).']
if static['errors']:lines += ['', 'Failures:',*['- '+e for e in static['errors']]]
if browser:
 axe=sum('violations' in x for x in browser['references']);overflows=sum(bool(x.get('overflow')) for x in browser['references'])
 lines += ['','## Browser reference checks','',f'Run: {browser["date"]} · Result: **{browser["result"]}** · Chromium engine: {browser["browser"]}','',f'- {len(browser["references"])} reference cases: {len(json.loads((ROOT/"design-system.catalog.json").read_text())["entries"])} references × 2 brands × 2 modes × 2 widths (1280px and 320px).',f'- {axe} axe scans at desktop width with WCAG A/AA rule tags; mobile cases check page overflow.',f'- {overflows} cases with page-level horizontal overflow.',f'- {len(browser["interactions"])} interaction/flow checks, including keyboard widgets, modal background/focus, forms, preview theme messaging, reduced motion, no-JS fallback and source export.', '- The checker used the installed compatible Chromium browser when the Playwright download was incomplete. Its explicit browser option allows reproduction.','', '| Interaction | Result |','| --- | --- |']
 lines += [f'| {x["name"]} | {x["result"]} |' for x in browser['interactions']]
 lines += ['','[Raw browser results](design-system-browser-results.json). Contrast scans wait for theme transitions to settle; this evaluates stable rendered themes.']
 if browser['failures']:lines += ['',f'Failures: {len(browser["failures"])}. Read raw results for targets and reasons.']
commerce_path=QA/'commerce-results.json'
if commerce_path.exists():
 commerce=json.loads(commerce_path.read_text())
 lines += ['','## Ecommerce and tenant checks','',f'Result: **{commerce["result"]}**; {commerce["purchaseCases"]} purchase-form cases, {commerce["tenantChecks"]} tenant scope checks and {commerce["exportChecks"]} compiled/source export checks. [Raw results](commerce-results.json). Tenant configuration rejection checks run with `python3 tools/tenant-check.py`.']
figma_path=QA/'figma-results.json'
if figma_path.exists():
 figma=json.loads(figma_path.read_text())
 lines += ['','## Figma handoff','',f'{figma["nativeReferenceCount"]} catalog IDs mapped to native editable references; seven local-only references are listed in `pendingNative`. The audited native file records the 0.2.0 Button family and requires the documented re-import to match the 0.5.0 source set. No complete-UI raster fills appear in the audited pages. Shared variable bindings and text styles are recorded in [Figma results](figma-results.json). Visual review sampled the cover, action/form/commerce specimens and product composition; this is not a claim that every client content/theme combination was reviewed. Inter substitutes for the web system-ui stack.']
benchmark_path=ROOT/'benchmarks/results/summary.json'
if benchmark_path.exists():
 benchmark=json.loads(benchmark_path.read_text())
 lines += ['','## Agent navigation','',f'Offline retrieval replay: {benchmark["optimized"]["successes"]}/{benchmark["optimized"]["tasks"]} fixtures pass; tokenizer-counted retrieval payload reduced {benchmark["payloadReductionPercent"]}% under the documented policies. This is not live model usage or a shopper-retention measurement. [Method and limits](../../benchmarks/Retrieval%20Benchmark%20-%20Guide.md), [summary](../../benchmarks/results/summary.json), [point-by-point audit](../../governance/Notion%20Navigation%20-%20Audit.md).','', 'Navigation regression checks cover source preservation, alias lookup, staged reads, graph errors, reverse consumers, template export, version/overwrite guards, retrieval modes and six local skill structures. Live provider input/output comparison and fresh-session skill activation remain pending.']
lines += ['','## Pending project acceptance','','Human assistive-technology testing, text enlargement/zoom, complete RTL support, forced-colors review, actual client assets, editor integration and real server/cart/authentication flows remain project-specific work. Shopify, WordPress/WooCommerce, Odoo and React adapters remain guide status. No live platform installation was tested.','','Screenshots are local QA artifacts and can be regenerated; they are excluded from version control. The raw JSON is retained as reviewable evidence.']
(QA/'Design System - Validation Report.md').write_text('\n'.join(lines)+'\n')
print('Updated previews/qa/Design System - Validation Report.md')
