#!/usr/bin/env python3
"""Collect every client's benchmark / verification evidence into benchmarks/clients/ (gitignored).

Each client repo writes its results under <client>/context/ as the harness runs. This script gathers
them into one place, so you can compare clients and lift numbers into benchmarks/README.md:

    python3 scripts/docs/collect_benchmarks.py                      # clients/ (or ../clients) next to the repo
    python3 scripts/docs/collect_benchmarks.py --clients ~/work/clients

Output (never committed — client data stays private):
    benchmarks/clients/SUMMARY.md                 one table across every client
    benchmarks/clients/<client>/summary.json      the extracted metrics
    benchmarks/clients/<client>/raw/...           copies of the evidence files they came from
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
from collections import Counter
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / "benchmarks/clients"

# Evidence files worth keeping, relative to a client root (globs allowed).
EVIDENCE = [
    "context/project.json",
    "context/state/run.json",
    "context/acceptance.json",
    "context/review.json",
    "context/BUILD-REPORT.md",
    "context/catalog/validation.json",
    "context/evidence/editability-report.json",
    "context/evidence/quality/*.json",
    "context/verification.json",
    "context/seo/report.json",
    "context/seo/summary.md",
    "context/runbook/*.md",
    ".lighthouseci/lhr-*.json",
    "packages/verify/.lighthouseci/lhr-*.json",
]


def _load(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _latest(paths: list[Path]) -> Path | None:
    return max(paths, key=lambda p: p.parent.name if p.parent.name != "evaluation" else p.parent.parent.name, default=None)


def summarize(root: Path) -> dict:
    s: dict = {"client": root.name}
    project = _load(root / "context/project.json") or {}
    s["platform"] = project.get("platform") or ("wordpress" if (root / "compose.yaml").exists() else "shopify")
    s["tier"] = (project.get("plugins") or {}).get("tier") if isinstance(project.get("plugins"), dict) else project.get("tier")

    run = _load(root / "context/state/run.json")
    if run:
        stages = {k: (v or {}).get("status") for k, v in (run.get("stages") or {}).items()}
        s["harness"] = {
            "revision": run.get("revision"),
            "stage_status": dict(Counter(v for v in stages.values() if v)),
            "passed": sorted(k for k, v in stages.items() if v == "passed"),
            "blocked": sorted(k for k, v in stages.items() if v == "blocked"),
        }

    if (cat := _load(root / "context/catalog/validation.json")):
        s["catalog"] = {"outcome": cat.get("outcome"), "schema": cat.get("harness_product_schema_outcome"),
                        "validated_at": cat.get("validated_at")}

    if (ed := _load(root / "context/evidence/editability-report.json")):
        layers = ed.get("layers") or {}
        s["editability"] = {"outcome": ed.get("outcome"), **{
            name: {"outcome": l.get("outcome"), "errors": len(l.get("errors") or []), "findings": len(l.get("findings") or [])}
            for name, l in layers.items()}}

    if (acc := _load(root / "context/acceptance.json")):
        s["acceptance"] = {"status": acc.get("status"), "production_verified": acc.get("production_verified")}

    seo = root / "context/seo"
    if (rep := _load(seo / "report.json")):
        s["seo"] = {"run_date": rep.get("run_date"), "changes": len(rep.get("changes") or []),
                    "by_severity": (rep.get("counts") or {}).get("severity")}
        if (sc := _latest(sorted(seo.glob("runs/*/scorecard.json")))) and (card := _load(sc)):
            s["seo"]["pages_audited"] = card.get("pages_audited")
        if (ev := _latest(sorted(seo.glob("runs/*/evaluation/evaluation_report.json")))) and (e := _load(ev)):
            s["seo"]["evaluation"] = {"overall_score": e.get("overall_score"), "all_passed": e.get("all_passed"),
                                      **(e.get("outcome_counts") or {}),
                                      "wall_clock_seconds": (e.get("run_summary") or {}).get("wall_clock_seconds")}

    lhrs = sorted(root.glob(".lighthouseci/lhr-*.json")) + sorted(root.glob("packages/verify/.lighthouseci/lhr-*.json"))
    if lhrs:
        scores = []
        for p in lhrs:
            cats = (_load(p) or {}).get("categories") or {}
            scores.append({k: round((v.get("score") or 0) * 100) for k, v in cats.items()})
        keys = sorted({k for sc in scores for k in sc})
        s["lighthouse_median"] = {k: sorted(sc.get(k, 0) for sc in scores)[len(scores) // 2] for k in keys}
    return s


def copy_raw(root: Path, dest: Path) -> int:
    n = 0
    for pattern in EVIDENCE:
        for src in root.glob(pattern):
            if src.is_file():
                target = dest / "raw" / src.relative_to(root)
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src, target)
                n += 1
    return n


def _cell(v) -> str:
    return "—" if v in (None, {}, []) else str(v)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--clients", type=Path, help="folder holding the client repos (default: <repo>/clients, else ../clients)")
    args = ap.parse_args()
    base = args.clients or next((p for p in (REPO / "clients", REPO.parent / "clients") if p.is_dir()), None)
    if not base or not base.is_dir():
        print("No clients folder found; pass --clients <dir>", file=sys.stderr)
        return 1

    clients = sorted(p for p in base.iterdir() if p.is_dir() and (p / "context").is_dir())
    OUT.mkdir(parents=True, exist_ok=True)
    rows = []
    for root in clients:
        dest = OUT / root.name
        if dest.exists():
            shutil.rmtree(dest)
        dest.mkdir(parents=True)
        summary = summarize(root)
        summary["evidence_files"] = copy_raw(root, dest)
        (dest / "summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
        rows.append(summary)
        print(f"collected {root.name}: {summary['evidence_files']} evidence files")

    lines = ["# Client benchmark summary (generated — gitignored)", "",
             f"Source: `{base}` · regenerate with `python3 scripts/docs/collect_benchmarks.py`", "",
             "| Client | Platform | Harness stages passed | Blocked | Catalog | Editability | SEO changes | SEO eval score | Lighthouse (median) |",
             "|---|---|---|---|---|---|---|---|---|"]
    for r in rows:
        h, seo = r.get("harness") or {}, r.get("seo") or {}
        lines.append("| " + " | ".join([
            r["client"], _cell(r.get("platform")),
            _cell(len(h.get("passed", [])) if h else None), _cell(", ".join(h.get("blocked", [])) or None),
            _cell((r.get("catalog") or {}).get("outcome")), _cell((r.get("editability") or {}).get("outcome")),
            _cell(seo.get("changes")), _cell((seo.get("evaluation") or {}).get("overall_score")),
            _cell(", ".join(f"{k} {v}" for k, v in (r.get("lighthouse_median") or {}).items()) or None),
        ]) + " |")
    (OUT / "SUMMARY.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"wrote {(OUT / 'SUMMARY.md').relative_to(REPO)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
