"""summary_markdown(): a short Markdown summary of one run's reports (written to <out>/summary.md).

    report_files(root)          {path relative to the output root: text} of every summary.json, plus the names of
                                the on-page and off-page JSON files (their text is not needed)
    summary_markdown(files)     'Top issues' + 'On-page proposals' + 'Off-page opportunities' sections
"""

import json
from pathlib import Path

SUMMARY_FILE = 'summary.json'


def report_files(root, *, max_bytes=2_000_000):
    """{relative path: text} for summary.json files under `root`, and {relative path: ''} for onpage/ and offpage/
    JSON files (summary_markdown only counts those)."""
    root = Path(root)
    files = {}
    if not root.is_dir():
        return files
    for path in sorted(root.rglob('*.json')):
        relative = path.relative_to(root).as_posix()
        if relative.startswith(('runs/', 'tasks/', 'answers/', 'fix-backups/')):
            continue
        if path.name == SUMMARY_FILE:
            try:
                if path.stat().st_size <= max_bytes:
                    files[relative] = path.read_text(encoding='utf-8', errors='replace')
            except OSError:
                continue
        elif relative.startswith(('onpage/', 'offpage/')):
            files[relative] = ''
    return files


def summary_markdown(files, limit=15):
    """Best-effort human summary from summary.json / index files. `files` maps paths relative to the output root
    (onpage/..., offpage/..., keywords/summary.json) to their text."""
    lines = []
    for path in sorted(files):
        if not path.endswith(SUMMARY_FILE):
            continue
        try:
            document = json.loads(files[path])
        except ValueError:
            continue
        issues = document.get("issues") if isinstance(document, dict) else None
        if isinstance(issues, list) and issues:
            lines.append("\n### Top issues (`" + path + "`)\n")
            for issue in issues[:limit]:
                if not isinstance(issue, dict):
                    continue
                label = issue.get("title") or issue.get("summary") or issue.get("id") or "issue"
                severity = issue.get("severity") or issue.get("impact") or ""
                scope = issue.get("scope") or ""
                fix = issue.get("fix") if isinstance(issue.get("fix"), dict) else {}
                where = fix.get("where") or fix.get("file") or ""
                lines.append("- " + (("**" + str(severity) + "** ") if severity else "") + str(label)
                             + ((" (" + str(scope) + ")") if scope else "") + ((" → `" + str(where) + "`") if where else ""))
    proposals = [p for p in files if p.startswith("onpage/") and p.endswith(".json")]
    if proposals:
        lines.append("\n### On-page proposals\n")
        lines.append("Review `onpage/` (" + str(len(proposals)) + " JSON files); apply only what you approve with "
                     "`seo-agents fix`.")
    drafts = [p for p in files if p.startswith("offpage/outreach/") and p.endswith(".json")]
    if any(p.startswith("offpage/") for p in files):
        lines.append("\n### Off-page opportunities\n")
        lines.append("Read `offpage/summary.md`. " + str(len(drafts)) + " outreach drafts are prepared and NOT "
                     "sent: approve and send each one yourself with `python -m seo_agents.off_page_seo`.")
    return "\n".join(lines)
