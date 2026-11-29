"""SeoStageWorkflowFactory: builds the one workflow / tool each pipeline step runs.

The orchestrator never constructs a stage class itself; it asks this factory (Dependency Inversion). Tests hand the
orchestrator a fake factory, and swapping a stage's implementation is a change in ONE method here.

    prepare    create_local_checkout(), create_command_runner()
    install    create_repository_dependency_installer()          (only with --build)
    explore    create_codebase_exploration_workflow(...), create_site_level_stage() (site checks + change-list merge)
    keywords   create_keyword_research_workflow()
    onpage     create_seo_optimization_workflow()
    offpage    create_off_page_seo_workflow()                    (opt-in)
    evaluate   create_agent_evaluation_workflow()

Imports are inside the methods so loading the pipeline does not import every stage up front.
"""


class SeoStageWorkflowFactory:
    """Create the collaborator of each pipeline step (one method per step)."""

    def create_command_runner(self):
        """Commands run on this machine, with timeouts (shared/command_runner)."""
        from seo_agents.shared.command_runner import LocalShellCommandRunner
        return LocalShellCommandRunner()

    def create_local_checkout(self):
        from seo_agents.seo_pipeline.local_checkout import LocalCheckout
        return LocalCheckout(self.create_command_runner())

    def create_repository_dependency_installer(self):
        from seo_agents.seo_pipeline.repository_dependency_installer import RepositoryDependencyInstaller
        return RepositoryDependencyInstaller()

    def create_codebase_exploration_workflow(self, github_url, *, repo_path, site_url, build, render,
                                             output_path=None, site_model_dir=None, snapshot_options=None):
        from seo_agents.codebase_exploration.codebase_exploration_workflow import CodebaseExplorationWorkflow
        return CodebaseExplorationWorkflow(github_url, repo_path=repo_path, site_url=site_url, build=build,
                                           render=render, output_path=output_path, site_model_dir=site_model_dir,
                                           snapshot_options=snapshot_options or None)

    def create_site_level_stage(self):
        """The site-level checks and the one approved-change list (seo_reporting/combined_change_report)."""
        from seo_agents.seo_reporting import combined_change_report
        return combined_change_report

    def create_keyword_research_workflow(self):
        from seo_agents.keyword_research.keyword_research_workflow import KeywordResearchWorkflow
        return KeywordResearchWorkflow()

    def create_seo_optimization_workflow(self):
        from seo_agents.seo_optimization.seo_optimization_workflow import SeoOptimizationWorkflow
        return SeoOptimizationWorkflow()

    def create_off_page_seo_workflow(self):
        from seo_agents.off_page_seo.off_page_seo_workflow import OffPageSeoWorkflow
        return OffPageSeoWorkflow()

    def create_agent_evaluation_workflow(self):
        from seo_agents.agent_evaluation.agent_evaluation_workflow import AgentEvaluationWorkflow
        return AgentEvaluationWorkflow()
