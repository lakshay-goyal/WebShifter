# Harness notes

Read this on environment problems: network, browser, skill discovery, delegation. Evidence labels: [V] verified from
primary documentation on 2026-11-11, [U] unverified, [R] this project's recommendation. Source IDs refer to
`docs/PRD.md` Appendix A.

## Skill discovery

- `skills/` is the single source. `.claude/skills` (Claude Code) and `.agents/skills` (Codex) point at it; `node kit/cli.mjs setup` creates them.
- Codex follows symlinked skill folders [V][CX-1]. Whether Claude Code follows a symlinked `.claude/skills` directory was not
  confirmed in documentation [U]; if the skills are not listed, run `node kit/cli.mjs setup --copy-skills` to copy instead.
  On Windows without symlink rights, setup copies.
- The orchestrator never relies on an invocation syntax. "Open `skills/<name>/SKILL.md` and carry out its procedure" works in
  every harness; native skill invocation is equivalent.

## Network (site stage and link checks only)

- Codex runs shell commands with network access off by default [V][CX-13]. Either enable it for the workspace in
  `.codex/config.toml` (`[sandbox_workspace_write] network_access = true`) — which lets every command in the workspace reach
  the network — or ask the operator to run the snapshot command themselves and then continue:

      node kit/cli.mjs snapshot --store <store_id> --url <url>

- Claude Code allows shell network access subject to its permission settings.
- No other stage needs the network. Link and image checks in the audit are optional and are recorded as skipped without it.

## Browser

- The toolkit's Playwright script is the common path [R]. Whether headless Chromium launches inside the Codex sandbox was not
  confirmed [U]. If it cannot launch, follow `skills/website-analyzer/references/browser-fallbacks.md`: a browser MCP server
  configured in the harness [V][CX-16][DT-3][DT-4], the harness's own browser, or operator-supplied screenshots and brand assets.
- Template previews and the token preview image also use Chromium. Without it those are skipped with a warning; builds and lint still run.

## Delegation

- If subagents are available, per-email stages (copy, templates) may be delegated: one email, or up to five, per subagent,
  with a self-contained brief — the skill path, `store_id`, the email IDs, and the instruction to follow the skill and report
  only pass or fail and findings. Subagents exist in both harnesses [V][CC-2][CX-7].
- If not, work through the emails in sequence. The files produced are the same either way.
- Scripted orchestration that exists in only one harness is not used: the gates need operator input [V][CC-3].

## Resume and hand-over between harnesses

- A new session — in either harness — runs `manifest plan` and continues. Session-resume features are a convenience only;
  correctness comes from the manifest [V][CC-6][CX-21].
- Because the manifest and all artifacts are plain files, a run started in one harness can be finished in the other.

## Instructions file

- One root `AGENTS.md`. No `CLAUDE.md` is created, so Claude Code reads `AGENTS.md` [V][CC-5]; Codex reads it with a combined cap of 32 KiB [V][CX-5].

## Writes

- Under the Codex sandbox `.agents` is read-only [V][CX-13]. That is intended: a run never modifies skills. Everything a run
  writes goes under `outputs/<store_id>/`.
