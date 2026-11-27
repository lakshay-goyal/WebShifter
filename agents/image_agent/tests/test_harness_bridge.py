"""Harness bridge: storefront asset brief -> studio jobs -> approved exports -> client asset manifest.

The client repository is a temp folder; the studio pipeline runs for real with the agent's parts faked."""
import copy
import importlib.util
import json
import shutil

import pytest
from PIL import Image

import harness_bridge as bridge
from conftest import INTAKE, REPO
from lib import paths


def sha(p):
    return paths.sha256_file(p)


@pytest.fixture
def client(st):
    root = st.root / "client"
    photo = root / "context/data/products/HF-001/front.png"
    photo.parent.mkdir(parents=True)
    Image.new("RGB", (300, 300), "#555555").save(photo)
    direction = root / "context/design/client-design.json"
    direction.parent.mkdir(parents=True)
    direction.write_text('{"approved": true}')
    brief = {
        "schema_version": 1, "client_id": "heeman", "platform": "wordpress",
        "direction": {
            "source": {"path": "context/design/client-design.json", "sha256": sha(direction)},
            "approval": {"approved_by": "Client owner", "approved_at": "2026-11-20"},
            "signature": {"name": "colour-field", "theme": "Bold cutouts on saturated colour fields", "medium": "studio photography",
                          "backgrounds": ["#F2C14E", "#2F5D50"], "accent": ["#E4572E"], "plinth": "low matte plinth",
                          "crop": "Product fills 70% of the frame height.", "room_scene": "warm oak workspace, late daylight",
                          "treatment": "cutout on colour field, oversized type behind in CSS"}},
        "products": [{"id": "HF-001", "name": "Grey executive chair", "category": "office chair", "fidelity": "exact",
                      "factual_images": [{"path": "context/data/products/HF-001/front.png", "sha256": sha(photo)}],
                      "must_keep": ["chrome loop armrests"],
                      "deliverables": [{"role": "hero", "aspect": "4:5", "width": 320, "height": 400, "alt": "Grey executive chair on a mustard field"},
                                       {"role": "room_scene", "aspect": "16:9", "width": 480, "height": 270}]}],
    }
    (root / "context/media").mkdir(parents=True)
    (root / bridge.BRIEF).write_text(json.dumps(brief))
    return root, brief


def run(st, *argv):
    st._capsys.readouterr()
    bridge.main([str(a) for a in argv])
    return json.loads(st._capsys.readouterr().out)


def produce(st, job):
    """The studio run the agent does per job, with the image tool faked."""
    name = job.name
    st.run("init", job)
    intake = copy.deepcopy(INTAKE)
    intake.update(facts_needed={"needed": False, "reason": "merchandising imagery"},
                  photos=[{"file": "01-front.png", "angle": "front three-quarter"}])
    st.write(f"output/{name}/intake.json", intake)
    st.run("intake", job)
    for stage in ("research", "factcheck"):
        st.run("skip", job, "--stage", stage, "--reason", "no facts on merchandising images")
    resolved = st.run("design", job)
    st.run("metadata", job)
    for m in resolved["mockups"]:
        st.write(f"output/{name}/creative/prompts/{m['name']}.md", "Image 1 is the exact chair.")
        img = st.render(job, m["name"], size=(m["output"]["width"], m["output"]["height"]))
        assert st.approve(job, img)["approved"] is True
    st.run("qa-set", job, "--consistency", "pass")
    st.run("export", job)
    return resolved


def test_brief_to_jobs_to_manifest(st, client, monkeypatch):
    root, brief = client
    prepared = run(st, "prepare", root)
    job = root / "context/media/jobs/heeman-hf-001"
    assert prepared["jobs"][0]["job"] == str(job) and prepared["jobs"][0]["mockups"] == ["hero", "room_scene"]
    assert (job / "01-front.png").read_bytes() == (root / "context/data/products/HF-001/front.png").read_bytes()
    assert "Design system: " + prepared["design_system"] in (job / "brief.md").read_text()

    resolved = produce(st, job)
    by_name = {m["name"]: m for m in resolved["mockups"]}
    assert {k: by_name["hero"]["output"][k] for k in ("aspect", "width", "height")} == {"aspect": "4:5", "width": 320, "height": 400}
    assert resolved["overrides_blocked"] == []
    design = st.read(f"output/{job.name}/design/design.resolved.json")
    assert design["style"]["palette"]["primary"] == ["#F2C14E", "#2F5D50"]
    assert "Keep exactly: chrome loop armrests" in design["identity_constraints"]
    assert any("1 Hero" in x for x in design["must_avoid"])
    assert design["mockups"][1]["style"]["environment"] == "warm oak workspace, late daylight"

    monkeypatch.setattr(shutil, "which", lambda name: None)
    assert "tesseract is not installed" in str(pytest.raises(SystemExit, run, st, "qa-text", root).value)
    assert "no text-scan.json" in str(pytest.raises(SystemExit, run, st, "collect", root).value)
    # Without OCR an image with no `--seen` entry is never assumed text-free.
    err = str(pytest.raises(SystemExit, run, st, "qa-text", root, "--reviewed-by", "test reviewer").value)
    assert "every image needs a recorded review" in err and "01-front.png" in err
    assert not (root / "context/media/jobs/text-scan.json").exists()
    images = reviewed_images(st, job)
    err = str(pytest.raises(SystemExit, run, st, "qa-text", root, "--reviewed-by", "test reviewer", *seen_args(images[:-1])).value)
    assert "Missing: " + str(images[-1]) in err
    scan = run(st, "qa-text", root, "--reviewed-by", "test reviewer", *seen_args(images))
    assert scan["checked"] == 3 and scan["detected"] == [] and scan["method"] == "visual_review"

    result = run(st, "collect", root)
    assert (result["factual"], result["art_directed"]) == (1, 2)
    manifest = json.loads((root / bridge.MANIFEST).read_text())
    factual, *art = manifest["assets"]
    assert (factual["role"], factual["usage"], factual["path"]) == ("factual", ["pdp_primary"], "context/data/products/HF-001/front.png")
    assert manifest["brief"]["sha256"] == sha(root / bridge.BRIEF)
    for a in art:
        assert a["role"] == "art_directed" and a["usage"][0] in ("hero", "room_scene")
        assert a["path"].startswith("context/media/art-directed/HF-001/") and sha(root / a["path"]) == a["sha256"]
        assert a["source"] == {"path": factual["path"], "sha256": factual["sha256"]}
        assert a["generation"]["brief_sha256"] == manifest["brief"]["sha256"] and a["generation"]["tool"] == "image_agent"
        assert a["qa"]["approved"] is True and a["qa"]["fidelity"] == "pass" and a["qa"]["baked_text"]["result"] == "none"
        assert a["provenance"]["visible"] is False and "_agency_asset_provenance" in a["provenance"]["admin_field"]
        assert sha(root / a["qa"]["record"]["path"]) == a["qa"]["record"]["sha256"]
    hero = next(a for a in art if a["usage"] == ["hero"])
    assert hero["alt"] == "Grey executive chair on a mustard field" and "caption" not in hero

    # In the monorepo, the boilerplate harness gate must accept exactly what `collect` wrote.
    for platform in ("wordpress", "shopify"):
        cli = REPO.parents[1] / f"boilerplate/{platform}-boilerplate/.agents/harness/cli.py"
        if not cli.exists():
            continue
        spec = importlib.util.spec_from_file_location(f"harness_cli_{platform}", cli)
        h = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(h)
        (root / "context/project.json").write_text(json.dumps({"client_id": "heeman", "platform": "wordpress"}))
        result = h.validate_assets(root, require=True)
        assert (result["outcome"], result["factual"], result["art_directed"]) == ("passed", 1, 2)


def test_baked_in_label_blocks_collect(st, client, monkeypatch):
    root, _ = client
    run(st, "prepare", root)
    job = root / "context/media/jobs/heeman-hf-001"
    produce(st, job)
    hero = next(i for i in st.read(f"output/{job.name}/final/listing.json")["images"] if i["shot"] == "hero")
    monkeypatch.setattr(shutil, "which", lambda name: None)
    others = [i for i in reviewed_images(st, job) if i.name != paths.p(hero["file"]).name]
    scan = run(st, "qa-text", root, "--reviewed-by", "test reviewer", "--seen", f"{paths.p(hero['file']).name}=1 Hero", *seen_args(others))
    assert [d["flagged"] for d in scan["detected"]] == [["1 Hero"]]
    assert "baked-in text detected (1 Hero)" in str(pytest.raises(SystemExit, run, st, "collect", root).value)


def reviewed_images(st, job):
    """Every image qa-text checks for one job: the factual job copy, then the exported images."""
    listing = st.read(f"output/{job.name}/final/listing.json")
    return [job / "01-front.png", *(paths.p(i["file"]) for i in listing["images"])]


def seen_args(images, text=""):
    return [x for i in images for x in ("--seen", f"{i.name}={text}")]


def test_ocr_runs_when_tesseract_is_installed_even_with_a_reviewer(st, client, monkeypatch):
    root, _ = client
    run(st, "prepare", root)
    job = root / "context/media/jobs/heeman-hf-001"
    produce(st, job)
    monkeypatch.setattr(shutil, "which", lambda name: "/usr/bin/tesseract" if name == "tesseract" else None)
    calls = []
    monkeypatch.setattr(bridge, "ocr_tokens", lambda image: calls.append(image.name) or (["SALE"] if image.name != "01-front.png" else []))
    scan = run(st, "qa-text", root, "--reviewed-by", "test reviewer")
    assert scan["method"] == "ocr" and len(calls) == 3
    assert [d["flagged"] for d in scan["detected"]] == [["SALE"], ["SALE"]]
    entry = next(iter(json.loads((root / "context/media/jobs/text-scan.json").read_text()).values()))
    assert entry["method"] == "ocr" and entry["checked_by"] == "harness_bridge qa-text (tesseract)"


def test_review_entries_must_name_checked_images(st, client, monkeypatch):
    root, _ = client
    run(st, "prepare", root)
    job = root / "context/media/jobs/heeman-hf-001"
    produce(st, job)
    monkeypatch.setattr(shutil, "which", lambda name: None)
    images = reviewed_images(st, job)
    err = str(pytest.raises(SystemExit, run, st, "qa-text", root, "--reviewed-by", "r", "--seen", "typo.png=", *seen_args(images)).value)
    assert "typo.png: not one of the images" in err
    err = str(pytest.raises(SystemExit, run, st, "qa-text", root, "--reviewed-by", "r", "--seen", images[0].name, *seen_args(images)).value)
    assert "--seen needs FILE=TEXT" in err
    # A root-relative path works too (the factual job copy lives in the client repo; exports in the studio).
    rel = ["--seen", images[0].relative_to(root).as_posix() + "=", *seen_args(images[1:])]
    assert run(st, "qa-text", root, "--reviewed-by", "r", *rel)["detected"] == []


def test_collect_target_must_resolve_inside_context_media(st, client, monkeypatch):
    root, _ = client
    run(st, "prepare", root)
    job = root / "context/media/jobs/heeman-hf-001"
    produce(st, job)
    monkeypatch.setattr(shutil, "which", lambda name: None)
    run(st, "qa-text", root, "--reviewed-by", "r", *seen_args(reviewed_images(st, job)))
    for target in ("context/media/../data/products", "context/media", "context/design/art"):
        err = str(pytest.raises(SystemExit, run, st, "collect", root, "--target", target).value)
        assert "resolves outside context/media/" in err, target
    (root / "context/media/link").symlink_to(root / "context/data", target_is_directory=True)
    err = str(pytest.raises(SystemExit, run, st, "collect", root, "--target", "context/media/link/out").value)
    assert "resolves outside context/media/" in err
    assert not (root / "context/data/HF-001").exists() and not (root / "context/data/out").exists()
    assert "escapes the client repository" in str(pytest.raises(SystemExit, run, st, "collect", root, "--target", "../elsewhere").value)


def test_text_verdict_flags_labels_and_new_text_only():
    assert bridge.text_verdict(["HEEMAN"], ["HEEMAN"]) == ("none", [])
    assert bridge.text_verdict(["HEEMAN", "SALE"], ["HEEMAN"]) == ("detected", ["SALE"])
    assert bridge.text_verdict(["Seat Height (Estimated)"], None) == ("detected", ["Seat Height (Estimated)"])
    assert bridge.text_verdict(["HEEMAN"], None) == ("none", [])


def test_stale_inputs_are_refused(st, client):
    root, brief = client
    photo = root / "context/data/products/HF-001/front.png"
    run(st, "prepare", root)
    brief["direction"]["signature"]["theme"] = "changed"
    (root / bridge.BRIEF).write_text(json.dumps(brief))
    (root / "context/media/jobs/text-scan.json").write_text("{}")
    assert "brief changed after `prepare`" in str(pytest.raises(SystemExit, run, st, "collect", root).value)
    Image.new("RGB", (300, 300), "#FF0000").save(photo)
    assert "missing or changed" in str(pytest.raises(SystemExit, run, st, "prepare", root).value)


def test_jobs_never_written_into_studio_assets(st, client):
    root, _ = client
    err = str(pytest.raises(SystemExit, run, st, "prepare", root, "--jobs-dir", str(st.root / "assets/heeman")).value)
    assert "user-owned assets/" in err
