"""SEO pipeline: `seo-agents local <path>` runs prepare -> [install] -> explore -> keywords -> onpage -> [offpage] ->
evaluate on the user's own checkout and writes everything under <client>/context/seo/.

Files, in reading order:
    seo_pipeline_orchestrator.py        SeoPipelineOrchestrator: one method per step, edges routed by state.stages
    seo_pipeline_state.py               SeoPipelineState, ALL_STAGES, DEFAULT_STAGES
    seo_stage_workflow_factory.py       SeoStageWorkflowFactory: builds the workflow / tool each step runs
    local_checkout.py                   LocalCheckout: the `prepare` step (resolve the path, read the git state)
    repository_dependency_installer.py  RepositoryDependencyInstaller: the `install` step (only with --build)
    run_manifest.py                     write_run_manifest(): manifest.json + summary.md after the run
"""
