# Retrieval benchmark

[Fixtures](tasks.jsonl) · [Summary](results/summary.json) · [Read traces](results/traces.jsonl) · [Environment](environment.json)

Fourteen fixed tasks cover all six workflows, dependency closure, missing components and four CSS ownership queries. Both policies use the same fixtures and tokenizer. Baseline is pinned to commit `11cc2be9d83a5ba126f7ea9c2289315d44e607e0`; the optimized working tree is identified by a source digest. Re-run after edits to refresh that digest. Generated results and volatile QA are excluded from it.

The baseline policy follows the old catalog entry point, resolves dependencies and reads matching contracts/guides. Without an ownership index it scans canonical CSS plus token/theme sources for style tasks. The optimized policy reads the compact index, selective metadata and staged manifests; CSS tasks use the ownership index. Neither policy reads compiled CSS. Alias routing is evaluated against expected IDs. File relevance checks require expected contract/source paths and exact page closure, not a subjective UI score. Traces record every path and SHA-256, per-task success, tokenizer-counted input payload, file count, repeats and wall time. Deduplication is applied equally to both policies.

These are **offline, deterministic retrieval policies**, not observations of autonomous agent sessions. Their token counts use `tiktoken==0.12.0`, `o200k_base`, over path-labeled UTF-8 file contents. They exclude tool schema overhead, reasoning, answers and provider cache billing. Wall time is a local replay diagnostic with Git/file-cache effects, not an agent speed claim. Model, model input and output usage are explicitly null. The live model comparison required by Notion task 10 remains pending: run these same fixtures with the same model/settings/tools in separate baseline and optimized checkouts, collect actual provider usage and source-read traces, and assess resulting work correctness. Do not substitute these tokenizer counts for that measurement.

```sh
python3 -m venv /private/tmp/ss-benchmark-env
/private/tmp/ss-benchmark-env/bin/pip install -r benchmarks/requirements.txt
TIKTOKEN_CACHE_DIR=/private/tmp/ss-tiktoken-cache /private/tmp/ss-benchmark-env/bin/python tools/benchmark.py
python3 tools/test_navigation.py
```

The tokenizer may fetch its public vocabulary on first use. Normal build/validation uses only standard-library Python plus the existing Tailwind toolchain. No provider API, production data or credentials are needed.

The acceptance gate is 14/14 optimized routing/file-selection fixtures plus static/navigation and browser checks. A lower retrieval payload alone does not establish better UX or agent accuracy. The paragraph audit uses the same twelve-word threshold and exact paragraph matching before/after; retained duplicates may express shared domain-specific behavior and are not automatically removed.

The retrieval-pollution probe uses the same three literal queries before/after. It reports matches to excluded artifact paths separately from total matches. An excluded artifact can be useful for an explicit QA/export/Figma/history task; exclusion is not a judgment that its content is incorrect.
