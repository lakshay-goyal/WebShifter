"""SeoPipelineState: the data every pipeline step reads, grouped by the step that fills it in."""

from dataclasses import dataclass, field

ALL_STAGES = ('install', 'explore', 'keywords', 'onpage', 'offpage', 'evaluate')
DEFAULT_STAGES = ('explore', 'keywords', 'onpage', 'evaluate')


@dataclass
class SeoPipelineState:
    # inputs
    repo_path: str | None = None         # the client folder (resolved by `prepare`)
    github_url: str | None = None        # a label only; local runs leave it None
    site_url: str | None = None          # deployed site to measure instead of building the repository
    build: bool = False                  # install + build + serve the repository on this machine (no sandbox)
    render: bool = False                 # render pages with Playwright and run Lighthouse
    stages: tuple = DEFAULT_STAGES       # the stages to run after `prepare`, in ALL_STAGES order
    output_root: str | None = None       # <client>/context/seo (OutputLayout)
    snapshot_options: dict = field(default_factory=dict)  # RepositorySnapshotTool options (site_root, extra_excludes...)
    # prepare
    commit_sha: str | None = None
    branch: str | None = None
    dirty: bool | None = None
    # explore
    reports_dir: str | None = None       # = output_root
    site_model_dir: str | None = None
    repo_context_path: str | None = None
    legacy_reports: dict = field(default_factory=dict)
    # keywords
    keywords_dir: str | None = None
    # onpage + technical
    onpage_dir: str | None = None
    # offpage
    offpage_dir: str | None = None
    # evaluate
    evaluation_dir: str | None = None    # <run folder>/evaluation (the evaluation report of this run)
    # per step: 'ok', 'error', 'failed' or 'skipped: <why>' (read by run_manifest.write_run_manifest)
    stage_status: dict = field(default_factory=dict)
    # failures of the optional steps
    errors: list = field(default_factory=list)


def ordered_stages_of(state):
    """The stages `state` asked for, in pipeline order."""
    requested = set(state.stages or ())
    return tuple(name for name in ALL_STAGES if name in requested)
