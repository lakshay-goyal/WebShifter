"""seo_agents: audit and fix SEO in a local Shopify Hydrogen or WordPress codebase; reports in <client>/context/seo/.

Start reading at main.py (`seo-agents local|fix|doctor|tasks`) and seo_pipeline/seo_pipeline_orchestrator.py
(prepare, install, explore, keywords, onpage, offpage, evaluate). How a run is logged and evaluated:
shared/observability/ (the run log) and agent_evaluation/ (the evaluators and the LLM judge).

Importing the package has no side effects: the CLIs load .env files themselves (utils/env_config.load_env_files).
"""
