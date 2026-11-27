#!/usr/bin/env python3
"""Harness bridge: storefront asset brief -> Product Studio jobs -> storefront asset manifest.

The agency boilerplates' `ecom-assets` skill (Shopify and WordPress) writes
`context/media/asset-brief.json` in the CLIENT repository from the approved design direction. This
bridge turns that brief into ordinary Product Studio jobs, then collects the approved exports back into
the client repository with role, source hash, brief hash, QA result and a non-visible provenance record.

    uv run scripts/harness_bridge.py prepare <client-root>     # brief -> jobs (design system + per-product design.json + brief.md)
    /product-studio <job-folder> autopilot, no research        # per job, printed by prepare (render + QA + export)
    uv run scripts/harness_bridge.py qa-text <client-root>     # baked-in text check (tesseract OCR, else a recorded review)
    uv run scripts/harness_bridge.py collect <client-root>     # approved exports -> context/media/art-directed + asset-manifest.json

Like studio.py, this makes no model or network calls. It never edits `assets/` or the client's product
inputs: factual photos are copied into the job folder and their hashes are checked on every step.
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from lib import paths, schema  # noqa: E402
from lib.paths import die  # noqa: E402

BRIEF = "context/media/asset-brief.json"
MANIFEST = "context/media/asset-manifest.json"
JOBS = "context/media/jobs"
TARGET = "context/media/art-directed"
QA_COPY = "context/media/qa"
ROLE_USAGE = {"hero": "hero", "category": "category", "card": "card", "lifestyle": "lifestyle", "room_scene": "room_scene"}
ADMIN_FIELD = {"shopify": "metaobject:asset_provenance (linked from the product/media)",
               "wordpress": "attachment postmeta _agency_asset_provenance"}

# Text the image tool bakes into pixels: shot labels ("1 Hero"), spec callouts, estimates, placeholders.
LABELS = re.compile(
    r"\b\d+\s*[-_.]?\s*(?:hero|lifestyle|detail|front|back|side|angle|view|mockup|shot|scene)\b"
    r"|\b(?:hero|mockup|shot|scene|view)\s*[-_#]?\s*\d+\b|\bestimated\b|\bplaceholder\b|\bwatermark\b", re.I)

MUST_AVOID = [
    "generated text or numbers",
    "labels, captions, shot numbers or titles in the image (e.g. '1 Hero')",
    "dimension lines, spec callouts or feature annotations",
    "watermarks",
    "extra products",
    "competitor brands",
]
IDENTITY = [
    "Never change the product's shape, proportions, part count or construction.",
    "Never change the product's colours, materials, finish or upholstery pattern.",
    "Never alter, move, redraw or invent logos, labels or printed text on the product.",
    "Never show a feature, accessory, variant or certification the real product does not have.",
    "Scale must look true to the real product when the scene gives a size cue.",
]
ROLE_STYLE = {
    "hero": ("hero", "storefront hero: the product as the signature object",
             "Flat colour field {bg}; {plinth}", "{crop} Leave clear negative space where oversized type is set in HTML/CSS behind or beside the product."),
    "category": ("category", "category tile: one representative product in the signature treatment",
                 "Flat colour field {bg}; {plinth}", "Wider crop than the hero; product on a third with room for a category label set in HTML."),
    "card": ("catalog", "product card: consistent scale and angle across the whole catalog",
             "Clean cutout look on flat colour field {bg}; soft contact shadow only", "Product centred, same scale and margin for every product in the catalog."),
    "lifestyle": ("lifestyle", "the product in use, in context",
                  "A real, styled environment: {room}", "Product clearly the subject, in true scale, fully visible."),
    "room_scene": ("virtual staging", "room scene: the product placed in the approved room style",
                   "Room scene: {room}", "Product placed naturally at true scale; the room never changes the product's colour, shape or materials."),
}


def out(data) -> None:
    print(json.dumps(data, indent=2, ensure_ascii=False, default=str))


def client_path(root: Path, rel: str) -> Path:
    target = (root / rel).resolve()
    if not target.is_relative_to(root):
        die(f"path escapes the client repository: {rel}")
    return target


def load_brief(root: Path, brief_rel: str) -> tuple[dict, str]:
    f = client_path(root, brief_rel)
    if not f.is_file():
        die(f"no asset brief at {brief_rel} — write it with the ecom-assets skill and run `bun run harness:assets` first")
    brief = paths.read_json(f)
    for key in ("client_id", "platform", "direction", "products"):
        if key not in brief:
            die(f"{brief_rel}: missing {key} (validate it with the harness: python3 .agents/harness/cli.py validate-assets)")
    return brief, paths.sha256_file(f)


def check_factual(root: Path, ref: dict, product: str) -> Path:
    if not ref["path"].startswith("context/data/products/"):
        die(f"{product}: factual images must be client originals under context/data/products/: {ref['path']}")
    f = client_path(root, ref["path"])
    if not f.is_file() or paths.sha256_file(f) != ref["sha256"]:
        die(f"{product}: factual image missing or changed since the brief was written: {ref['path']}")
    return f


def job_name(client: str, product: str) -> str:
    return paths.slugify(f"{client}-{product}")


def global_design(brief: dict, brief_rel: str, brief_sha: str) -> dict:
    sig = brief["direction"]["signature"]
    gen = brief.get("generation", {})
    bgs = sig["backgrounds"]
    style = {
        "theme": sig["theme"],
        "medium": sig["medium"],
        "palette": {"primary": bgs, "accent": sig.get("accent", []), "background": bgs[0],
                    "notes": "Colour fields from the approved direction. The product's own colours are never shifted to fit the palette."},
        "lighting": sig.get("lighting", "Large soft key light, gentle fill, true colours."),
        "shadows": sig.get("shadows", "Soft contact shadow on the plinth or floor; no long cast shadows."),
        "photographic_style": "Art-directed commercial photography, true product colours.",
        "background": f"Seamless flat colour field {bgs[0]}; plinth: {sig['plinth']}",
        "composition": sig["crop"],
        "camera": sig.get("camera", "Eye-level three-quarter view matching the factual photo; everything on the product sharp."),
        "product_positioning": "Same pose and construction as the factual photo, sitting naturally on the plinth or floor.",
        "props": "None unless a mockup asks for them; never props that imply a feature the product lacks.",
        "mood": sig.get("mood", sig["theme"]),
        "branding": "Nothing drawn by the image tool: type, logos and copy are set in HTML/CSS by the storefront.",
        "extra": {"treatment": sig["treatment"], "room_scene": sig["room_scene"]},
        "output": {"aspect": "1:1", "width": 2048, "height": 2048, "format": "png"},
    }
    return {
        "name": paths.slugify(f"{brief['client_id']}-{sig['name']}"),
        "version": brief_sha[:12],
        "description": f"Written by harness_bridge.py from {brief_rel} (sha256 {brief_sha}). Change the asset brief, not this file.",
        "style": style,
        "generation": {"max_attempts": min(int(gen.get("max_attempts", 3)), 10), "variations": min(int(gen.get("variations", 1)), 8)},
        "must_avoid": MUST_AVOID + [x for x in gen.get("must_avoid", []) if x not in MUST_AVOID],
        "identity_constraints": IDENTITY + [x for x in gen.get("identity_constraints", []) if x not in IDENTITY],
        "locked": ["style.palette", "style.branding", "generation.max_attempts"],
    }


def product_layer(brief: dict, product: dict) -> dict:
    sig = brief["direction"]["signature"]
    mockups = []
    for d in product["deliverables"]:
        kind, purpose, background, composition = ROLE_STYLE[d["role"]]
        fill = {"bg": d.get("background", sig["backgrounds"][0]), "plinth": sig["plinth"], "crop": sig["crop"], "room": sig["room_scene"]}
        style = {"background": background.format(**fill), "composition": composition.format(**fill),
                 "output": {"aspect": d["aspect"], "width": d["width"], "height": d["height"]}}
        if d["role"] in ("lifestyle", "room_scene"):
            style["environment"] = sig["room_scene"]
        if d.get("notes"):
            style["extra"] = {"deliverable_notes": d["notes"]}
        mock = {"name": d["role"], "type": kind, "purpose": purpose, "style": style}
        if d.get("variations"):
            mock["variations"] = min(int(d["variations"]), 8)
        mockups.append(mock)
    return {
        "description": f"Per-product layer for {product['id']} written by harness_bridge.py; one mockup per storefront role.",
        "identity_constraints": [f"Keep exactly: {x}" for x in product.get("must_keep", [])],
        "mockups": mockups,
    }


def brief_md(brief: dict, product: dict, design_file: Path) -> str:
    sig = brief["direction"]["signature"]
    roles = "\n".join(f"- {d['role']}: {d['width']}x{d['height']} ({d['aspect']})" for d in product["deliverables"])
    keep = "\n".join(f"- {x}" for x in product.get("must_keep", [])) or "- every visible part of the product, exactly as in the factual photo"
    return f"""# Brief

## Subject
- What it is: {product.get('category', product['name'])}
- Name / title: {product['name']}
- Brand / owner: {brief['client_id']}
- Industry: {product.get('industry', '')}
- Identifiers (SKU, model, GTIN, address, VIN, version ...): {product['id']}
- Design system: {design_file}

## Fidelity
exact

## Known facts (client-approved)
<!-- none: merchandising imagery draws no facts. Specs and prices stay in the storefront, never in pixels. -->

## Facts to verify / show
none (no research)

## Creative direction
{sig['theme']}
Treatment: {sig['treatment']}
Room style: {sig['room_scene']}

## Visual style / medium
{sig['medium']}

## Deliverables / channels
{roles}

## Must keep exactly
{keep}

## Must avoid
- any text, label, shot number or caption in the image (e.g. "1 Hero")
- dimension lines, spec callouts, "Estimated" annotations

## Approved copy (text allowed on images)

## Compliance / legal notes
Art-directed merchandising derivative of the client's factual photo. Provenance is recorded in admin metadata by
harness_bridge.py collect; it is never drawn on the image or shown as a caption.

## Notes for the agent
Approved direction: {brief['direction']['source']['path']} (approved by {brief['direction']['approval']['approved_by']},
{brief['direction']['approval']['approved_at']}). Skip research and fact-check: no facts appear on these images.
"""


def cmd_prepare(a):
    root = Path(a.client_root).resolve()
    brief, brief_sha = load_brief(root, a.brief)
    jobs_dir = client_path(root, a.jobs_dir) if not Path(a.jobs_dir).is_absolute() else Path(a.jobs_dir).resolve()
    if jobs_dir.is_relative_to(paths.ASSETS.resolve()):
        die("jobs must not be written into Product Studio's user-owned assets/ folder")
    if re.search(r"\s", str(jobs_dir)):
        die(f"the jobs folder path must not contain whitespace (the brief's 'Design system:' line cannot carry it): {jobs_dir}")
    gdesign = global_design(brief, a.brief, brief_sha)
    schema.check(gdesign, "design#global", "global design from the asset brief")
    design_file = jobs_dir / "design" / f"{paths.slugify(brief['client_id'])}.global.json"
    paths.write_json(design_file, gdesign)
    jobs = []
    for product in brief["products"]:
        sources = [check_factual(root, ref, product["id"]) for ref in product["factual_images"]]
        layer = product_layer(brief, product)
        schema.check(layer, "design#layer", f"design layer for {product['id']}")
        name = job_name(brief["client_id"], product["id"])
        job = jobs_dir / name
        if job.exists():
            shutil.rmtree(job)
        job.mkdir(parents=True)
        copies = []
        for i, src in enumerate(sources, 1):
            dst = job / f"{i:02d}-{src.name}"
            shutil.copy2(src, dst)
            copies.append({"source": product["factual_images"][i - 1], "job_copy": str(dst)})
        paths.write_json(job / "design.json", layer)
        (job / "brief.md").write_text(brief_md(brief, product, design_file), encoding="utf-8")
        studio_id = paths.resolve(str(job)).id
        jobs.append({"product_id": product["id"], "job": str(job), "studio_id": studio_id,
                     "mockups": [m["name"] for m in layer["mockups"]], "factual_images": copies})
    record = {"brief": {"path": a.brief, "sha256": brief_sha}, "client_id": brief["client_id"], "platform": brief["platform"],
              "client_root": str(root), "design_system": str(design_file), "prepared_at": paths.now(), "jobs": jobs}
    paths.write_json(jobs_dir / "jobs.json", record)
    out({**record, "next": [
        f"cd {paths.ROOT}",
        *[f"/product-studio {j['job']} autopilot, no research   # or the studio.py stages below" for j in jobs],
        "uv run scripts/studio.py init <job>; write output/<id>/intake.json (fidelity exact, facts_needed false); "
        "uv run scripts/studio.py intake <job>; studio.py skip <job> --stage research --reason 'no facts on merchandising images'; "
        "studio.py skip <job> --stage factcheck --reason 'no facts on merchandising images'; studio.py design <job>; studio.py metadata <job>; "
        "prompts; preflight -> harness image tool -> register; qa-mark (factual/visual/creative); qa-set; export",
        f"uv run scripts/harness_bridge.py qa-text {root}",
        f"uv run scripts/harness_bridge.py collect {root}",
    ]})


def load_jobs(root: Path, jobs_dir: str) -> tuple[dict, Path]:
    d = client_path(root, jobs_dir) if not Path(jobs_dir).is_absolute() else Path(jobs_dir).resolve()
    record = paths.read_json(d / "jobs.json") or die(f"no jobs.json in {d} — run `prepare` first")
    return record, d


def final_images(job: dict) -> tuple[Path, dict]:
    prod = paths.resolve(job["job"])
    listing_file = prod.work / "final" / "listing.json"
    listing = paths.read_json(listing_file) or die(f"{job['product_id']}: no export yet ({paths.rel(listing_file)}) — finish QA and `export`")
    return listing_file, listing


def ocr_tokens(image: Path) -> list[str]:
    run = subprocess.run(["tesseract", str(image), "stdout", "--psm", "11"], capture_output=True, text=True, check=False)
    if run.returncode != 0:
        die(f"tesseract failed on {image}: {run.stderr.strip()[:200]}")
    return [w for w in (line.strip() for line in run.stdout.splitlines()) if len(re.sub(r"[^A-Za-z0-9]", "", w)) >= 2]


def text_verdict(tokens: list[str], source_tokens: list[str] | None) -> tuple[str, list[str]]:
    """detected = a shot/spec label anywhere, or (for a derivative) text that is not on the factual source."""
    labels = [t for t in tokens if LABELS.search(t)]
    known = {t.lower() for t in source_tokens or []}
    new = [t for t in tokens if source_tokens is not None and t.lower() not in known]
    return ("detected" if labels or new else "none"), labels + [t for t in new if t not in labels]


def review_entries(seen_args: list[str] | None, images: list[Path], root: Path) -> dict[Path, list[str]]:
    """Without OCR every checked image needs its own `--seen FILE=TEXT` entry; `FILE=` records "no text seen".

    FILE is the image's path relative to the client root or, when no other checked image shares it, its file name.
    Nothing defaults to "no text": an image without an entry stops the run."""
    by_name: dict[str, list[Path]] = {}
    for image in images:
        by_name.setdefault(image.name, []).append(image)
    seen: dict[Path, list[str]] = {}
    for item in seen_args or []:
        name, sep, text = item.partition("=")
        if not sep or not name:
            die(f"--seen needs FILE=TEXT (or FILE= when the image has no text): {item!r}")
        rel_match = [i for i in images if i.is_relative_to(root) and i.relative_to(root).as_posix() == name]
        match = rel_match or by_name.get(name, [])
        if not match:
            die(f"--seen {name}: not one of the images qa-text checks")
        if len(match) > 1:
            die(f"--seen {name}: several checked images share that name; give the path relative to the client root")
        tokens = seen.setdefault(match[0], [])
        if text.strip():
            tokens.append(text.strip())
    missing = [i for i in images if i not in seen]
    if missing:
        die("tesseract is not installed, so every image needs a recorded review. Open each image and add "
            "--seen FILE=TEXT for the text you saw, or --seen FILE= when it has none. Missing: "
            + ", ".join(i.relative_to(root).as_posix() if i.is_relative_to(root) else str(i) for i in missing))
    return seen


def cmd_qa_text(a):
    root = Path(a.client_root).resolve()
    record, jobs_dir = load_jobs(root, a.jobs_dir)
    # OCR whenever tesseract exists; a reviewer's name never switches it off.
    use_ocr = shutil.which("tesseract") is not None
    if not use_ocr and not a.reviewed_by:
        die("tesseract is not installed: open every image and record a review with --reviewed-by WHO "
            "and one --seen FILE=TEXT per image (FILE= when it has no text), e.g. --seen hero-01.png='1 Hero'")
    plan = []  # per job: (factual job copies, exported listing images)
    for job in record["jobs"]:
        _, listing = final_images(job)
        plan.append(([Path(c["job_copy"]) for c in job["factual_images"]], [paths.p(i["file"]) for i in listing["images"]]))
    images = [i for factual, exported in plan for i in factual + exported]
    seen = {} if use_ocr else review_entries(a.seen, images, root)
    scan_file = jobs_dir / "text-scan.json"
    scans = paths.read_json(scan_file, {})

    def check(image: Path, source_tokens):
        tokens = ocr_tokens(image) if use_ocr else seen[image]
        result, flagged = text_verdict(tokens, source_tokens)
        entry = {"file": str(image), "sha256": paths.sha256_file(image), "method": "ocr" if use_ocr else "visual_review",
                 "checked_by": "harness_bridge qa-text (tesseract)" if use_ocr else a.reviewed_by,
                 "tokens": tokens, "flagged": flagged, "result": result, "at": paths.now()}
        scans[entry["sha256"]] = entry
        return entry

    summary = []
    for factual, exported in plan:
        primary = None
        for image in factual:
            e = check(image, None)
            primary = primary or e
            summary.append({k: e[k] for k in ("file", "result", "flagged")})
        for image in exported:
            e = check(image, primary["tokens"])
            summary.append({k: e[k] for k in ("file", "result", "flagged")})
    paths.write_json(scan_file, scans)
    detected = [s for s in summary if s["result"] != "none"]
    out({"text_scan": str(scan_file), "method": "ocr" if use_ocr else "visual_review", "checked": len(summary),
         "detected": detected, "next": "regenerate the flagged images without text" if detected else f"harness_bridge.py collect {root}"})


def cmd_collect(a):
    root = Path(a.client_root).resolve()
    brief, brief_sha = load_brief(root, a.brief)
    record, jobs_dir = load_jobs(root, a.jobs_dir)
    if record["brief"]["sha256"] != brief_sha:
        die("the asset brief changed after `prepare` (stale jobs) — run `prepare` again and regenerate")
    scans = paths.read_json(jobs_dir / "text-scan.json") or die("no text-scan.json — run `qa-text` first")
    products = {p["id"]: p for p in brief["products"]}
    target_root = client_path(root, a.target)
    media_root = (root / "context" / "media").resolve()
    if not target_root.is_relative_to(media_root) or target_root == media_root:
        die(f"--target {a.target} resolves outside context/media/; art-directed outputs belong in a folder under "
            "context/media/ (outside the product input folders)")
    admin_field = ADMIN_FIELD.get(brief["platform"], "admin media metadata")

    def baked(sha: str, label: str) -> dict:
        s = scans.get(sha) or die(f"{label}: not in text-scan.json (changed since `qa-text`?) — run `qa-text` again")
        if s["result"] != "none":
            die(f"{label}: baked-in text detected ({', '.join(s['flagged'])}) — regenerate it without text")
        return {"result": "none", "method": s["method"], "checked_by": s["checked_by"], "tokens": s["tokens"]}

    assets = []
    for job in record["jobs"]:
        pid = job["product_id"]
        product = products.get(pid) or die(f"{pid}: in jobs.json but not in the brief — run `prepare` again")
        factual = []
        for i, ref in enumerate(product["factual_images"], 1):
            check_factual(root, ref, pid)
            entry = {"id": f"{pid}-factual-{i:02d}", "product_id": pid, "path": ref["path"], "sha256": ref["sha256"],
                     "role": "factual", "usage": ["pdp_primary"] if i == 1 else ["pdp_gallery"],
                     "alt": f"{product['name']}, product photo {i}", "qa": {"baked_text": baked(ref["sha256"], ref["path"])}}
            factual.append(entry)
        listing_file, listing = final_images(job)
        if listing.get("forced"):
            die(f"{pid}: export was forced past QA problems — fix and export again")
        qa_dir = client_path(root, f"{QA_COPY}/{job_name(record['client_id'], pid)}")
        qa_dir.mkdir(parents=True, exist_ok=True)
        shutil.copy2(listing_file, qa_dir / "listing.json")
        qa_src = listing_file.parent.parent / "qa" / "qa.json"
        shutil.copy2(qa_src, qa_dir / "qa.json")
        rel = lambda f: f.relative_to(root).as_posix()  # noqa: E731
        listing_ref = {"path": rel(qa_dir / "listing.json"), "sha256": paths.sha256_file(qa_dir / "listing.json")}
        qa_ref = {"path": rel(qa_dir / "qa.json"), "sha256": paths.sha256_file(qa_dir / "qa.json")}
        alts = {d["role"]: d.get("alt") for d in product["deliverables"]}
        art = []
        for img in listing["images"]:
            src = paths.p(img["file"])
            if paths.sha256_file(src) != img["sha256"]:
                die(f"{img['file']} changed after export")
            role = img["shot"]
            if role not in ROLE_USAGE:
                die(f"{pid}: exported shot '{role}' is not a storefront role ({', '.join(ROLE_USAGE)})")
            gates = img.get("qa") or {}
            dst = target_root / pid / src.name
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
            art.append({
                "id": paths.slugify(f"{pid}-{src.stem}"), "product_id": pid, "path": rel(dst), "sha256": paths.sha256_file(dst),
                "role": "art_directed", "usage": [ROLE_USAGE[role]],
                "alt": alts.get(role) or f"{product['name']} in the {role.replace('_', ' ')} setting",
                "source": {"path": factual[0]["path"], "sha256": factual[0]["sha256"]},
                "generation": {"tool": "image_agent", "job": job["studio_id"], "mockup": role, "brief_sha256": brief_sha,
                               "listing": listing_ref, **{k: img[k] for k in ("engine", "model") if img.get(k)}},
                "qa": {"approved": bool(gates.get("approved")), "factual": gates.get("factual", "fail"),
                       "fidelity": gates.get("visual", "fail"), "creative": gates.get("creative", "fail"), "record": qa_ref,
                       "baked_text": baked(img["sha256"], img["file"])},
                "provenance": {"visible": False, "record": "admin_metadata", "admin_field": admin_field,
                               "note": f"image_agent {job['studio_id']}/{role} attempt {img.get('attempt')}: art-directed derivative of "
                                       f"{factual[0]['path']}; fidelity gate {gates.get('visual')}; exported {listing.get('exported_at')}."},
            })
        assets += factual + art

    manifest_file = client_path(root, a.manifest)
    previous = paths.read_json(manifest_file, {"assets": []})
    keep = [x for x in previous.get("assets", []) if x.get("product_id") not in products]
    manifest = {"schema_version": 1, "client_id": brief["client_id"], "brief": {"path": a.brief, "sha256": brief_sha},
                "assets": keep + assets}
    paths.write_json(manifest_file, manifest)
    out({"manifest": a.manifest, "factual": sum(x["role"] == "factual" for x in assets),
         "art_directed": sum(x["role"] == "art_directed" for x in assets), "kept_other_products": len(keep),
         "next": "in the client repo: python3 .agents/harness/cli.py validate-assets --require"})


def main(argv=None):
    ap = argparse.ArgumentParser(prog="harness_bridge.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    def cmd(name, fn, help_):
        s = sub.add_parser(name, help=help_)
        s.set_defaults(fn=fn)
        s.add_argument("client_root", help="root of the client repository (the folder that holds context/)")
        s.add_argument("--brief", default=BRIEF, help=f"asset brief, relative to the client root (default {BRIEF})")
        s.add_argument("--jobs-dir", default=JOBS, help=f"where Product Studio jobs are written (default {JOBS})")
        return s

    cmd("prepare", cmd_prepare, "asset brief -> one Product Studio job per product (design system, design.json, brief.md)")
    s = cmd("qa-text", cmd_qa_text, "check factual photos and exported images for baked-in text (OCR, else a recorded review)")
    s.add_argument("--reviewed-by", help="who looked at every image (required without tesseract; OCR still runs when it is installed)")
    s.add_argument("--seen", action="append", help="without tesseract, one per image: FILE=TEXT the reviewer saw, or FILE= for no text; repeatable")
    s = cmd("collect", cmd_collect, "approved exports -> client context/media/art-directed + asset-manifest.json")
    s.add_argument("--target", default=TARGET)
    s.add_argument("--manifest", default=MANIFEST)
    a = ap.parse_args(argv)
    a.fn(a)


if __name__ == "__main__":
    main()
