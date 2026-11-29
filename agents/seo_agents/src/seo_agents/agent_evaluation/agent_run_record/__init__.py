"""The evaluators' view of one run.

    agent_run_record.py          AgentRunRecord (spans, point events, reports, pipeline state) and AgentRunSpan
    agent_run_record_loader.py   AgentRunRecordLoader: run folder (agent_run_log.jsonl + run_manifest.json) -> AgentRunRecord

The hand-written runs and report trees the evaluator tests use (SyntheticRunBuilder, SyntheticReportsBuilder) live
in tests/support/: only tests need them, so they are not part of the installed package.
"""
