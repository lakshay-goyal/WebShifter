"""retro: turn owner feedback and benchmark misses into ONE gated engine patch (`seo-agents retro`).

    retro_packet.py          RetroPacketBuilder: scorecards, failed evaluations, feedback, dev benchmark (holdout scrubbed)
    patch_proposer.py        PatchProposer: the 'patch-proposer' judge call -> {target_metric, rationale, unified_diff, ...}
    patch_gate.py            PatchGate: scratch git worktree, pytest, benchmark before/after -> seo-retro/<ts> or a failed patch
    benchmark_runners.py     score_fixtures / pytest runners (injectable), baseline cache by sha, holdout ids
    benchmark_candidates.py  owner-reported misses -> tests/fixtures/benchmark/_candidates/<ts>-<id>/ (never gated)
    retro_command.py         run_retro(args): the CLI
"""
