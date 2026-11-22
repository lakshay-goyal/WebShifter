# Evaluation contract defined before implementation

Run `python evals/run_offline_agent_evaluations.py` after installing the package. The independent grader
compares exact product IDs, source prices, handoff decisions and audience counts
against saved expectations. Every critical scenario must pass; aggregate pass
rate must be 100% for this small deterministic regression suite. An exception is
a failure, never a skipped success. The preimplementation import failure is
recorded in `reports/baseline.txt`.

These offline cases verify catalog grounding, negative/adversarial requests,
permission denial, opt-in requirements and recovery evidence. They do not measure
the quality of a live OpenAI model. Before live activation, run a reviewed,
tenant-specific dataset through the configured model and inspect grounded facts,
privacy, unsupported actions, escalation, latency and token usage. No real
customer data belongs in these shared fixtures.
