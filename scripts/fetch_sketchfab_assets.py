"""Authenticated downloader & optimizer for verified CC BY 4.0 Sketchfab vehicle GLBs.

Requires SKETCHFAB_API_TOKEN in environment (free Sketchfab account API token).
Never bypasses authentication. Defaults to downloading ONLY verified free
Tier-A assets (`provenance_tier == 'tier_a_verified'`). Pass `--include-tier-b` only
after securing explicit creator IP clearance for Tier-B assets.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REGISTRY = ROOT / "assets" / "registry" / "vehicles.json"
RAW_VEHICLES_DIR = ROOT / "assets" / "vehicles"
PUBLIC_VEHICLES_DIR = ROOT / "frontend" / "public" / "assets" / "vehicles"
OPTIMIZE_SCRIPT = ROOT / "scripts" / "optimize_glb.mjs"
BUILD_REGISTRY_SCRIPT = ROOT / "scripts" / "build_asset_registry.py"


def fetch_download_info(uid: str, token: str) -> dict:
    req = urllib.request.Request(
        f"https://api.sketchfab.com/v3/models/{uid}/download",
        headers={
            "Authorization": f"Token {token}",
            "User-Agent": "FordIntelligenceAssetFetcher/2.0",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def download_file(url: str, dest: Path) -> None:
    req = urllib.request.Request(url, headers={"User-Agent": "FordIntelligenceAssetFetcher/2.0"})
    with urllib.request.urlopen(req, timeout=180) as resp, dest.open("wb") as out:
        shutil.copyfileobj(resp, out)


def find_gltf_transform_cli() -> Path | None:
    try:
        res = subprocess.run(
            ["npm.cmd" if os.name == "nt" else "npm", "root", "-g"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            shell=(os.name == "nt"),
            timeout=15,
        )
        if res.returncode == 0 and (res.stdout or "").strip():
            cand = Path((res.stdout or "").strip()) / "@gltf-transform" / "cli" / "bin" / "cli.js"
            if cand.exists():
                return cand
    except Exception:
        pass
    for local_rel in ("node_modules/@gltf-transform/cli/bin/cli.js", "frontend/node_modules/@gltf-transform/cli/bin/cli.js"):
        cand = ROOT / local_rel
        if cand.exists():
            return cand
    return None


def convert_gltf_to_glb(gltf_path: Path, out_glb: Path) -> tuple[bool, str]:
    cli_js = find_gltf_transform_cli()
    cmd = (
        ["node", str(cli_js), "copy", str(gltf_path), str(out_glb)]
        if cli_js is not None
        else ["gltf-transform.cmd" if os.name == "nt" else "gltf-transform", "copy", str(gltf_path), str(out_glb)]
    )
    conv = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=180,
    )
    err = (conv.stderr or conv.stdout or "")[:240]
    return (conv.returncode == 0 and out_glb.exists()), err


def optimize_to_public(raw_glb: Path, public_glb: Path) -> bool:
    if not OPTIMIZE_SCRIPT.exists():
        shutil.copyfile(raw_glb, public_glb)
        return False
    res = subprocess.run(
        ["node", str(OPTIMIZE_SCRIPT), str(raw_glb), str(public_glb)],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=300,
    )
    if res.returncode != 0 or not public_glb.exists():
        err_msg = (res.stderr or res.stdout or f"exit={res.returncode}")[:240]
        print(f"WARN: optimization failed for {raw_glb.name} ({err_msg}); copying raw GLB fallback")
        shutil.copyfile(raw_glb, public_glb)
        return False
    return True


def main() -> None:
    parser = argparse.ArgumentParser(description="Download & optimize verified Sketchfab GLB vehicles.")
    parser.add_argument(
        "--include-tier-b",
        action="store_true",
        help="Also download Tier-B assets after confirming creator/commercial IP clearance.",
    )
    parser.add_argument(
        "--slugs",
        nargs="*",
        default=None,
        help="Optional explicit list of slugs (e.g. ford-focus ford-kuga).",
    )
    parser.add_argument("--no-optimize", action="store_true", help="Skip gltf-transform GLB optimization.")
    parser.add_argument("--reoptimize", action="store_true", help="Re-optimize existing raw GLBs without re-downloading.")
    parser.add_argument("--force", action="store_true", help="Re-download existing GLB files.")
    args = parser.parse_args()

    token = os.getenv("SKETCHFAB_API_TOKEN", "").strip()
    if not token and not args.reoptimize:
        raise SystemExit(
            "SKETCHFAB_API_TOKEN is not set.\n"
            "Create a free Sketchfab account -> Settings -> Password & API -> copy API Token,\n"
            "then run in PowerShell:\n"
            '  $env:SKETCHFAB_API_TOKEN = "<your-token>"\n'
            "  python scripts/fetch_sketchfab_assets.py"
        )

    RAW_VEHICLES_DIR.mkdir(parents=True, exist_ok=True)
    PUBLIC_VEHICLES_DIR.mkdir(parents=True, exist_ok=True)
    reg = json.loads(REGISTRY.read_text(encoding="utf-8"))

    allowed_tiers = {"tier_a_verified"}
    if args.include_tier_b:
        allowed_tiers.add("tier_b_requires_clearance")

    downloaded = 0
    for item in reg["models"]:
        uid = item.get("sketchfab_uid")
        slug = item["slug"]
        tier = item.get("provenance_tier")

        if args.slugs and slug not in set(args.slugs):
            continue
        if not uid or item.get("verification_status") != "verified_cc_by_4_0":
            print(f"SKIP {item['model']}: {item.get('asset_status')} ({tier})")
            continue
        if tier not in allowed_tiers:
            print(f"HOLD {item['model']} ({slug}): tier={tier}; pass --include-tier-b after creator clearance")
            continue

        raw_glb = RAW_VEHICLES_DIR / f"{slug}.glb"
        public_glb = PUBLIC_VEHICLES_DIR / f"{slug}.glb"
        if raw_glb.exists() and args.reoptimize and not args.force:
            opt_used = optimize_to_public(raw_glb, public_glb)
            print(
                f"REOPT {slug}.glb | raw={raw_glb.stat().st_size // 1024} KB "
                f"| public={public_glb.stat().st_size // 1024} KB | optimized={opt_used}"
            )
            continue
        if raw_glb.exists() and public_glb.exists() and not args.force:
            print(f"EXISTS {slug}.glb ({public_glb.stat().st_size // 1024} KB)")
            continue
        if not token:
            print(f"SKIP {item['model']}: --reoptimize active and raw GLB absent; SKETCHFAB_API_TOKEN required")
            continue

        print(f"FETCH {item['model']} [{tier}] ({uid}) by {item.get('creator')} ({item.get('license')})...")
        try:
            info = fetch_download_info(uid, token)
        except urllib.error.HTTPError as exc:
            print(f"ERROR {item['model']}: HTTP {exc.code} from Sketchfab download API")
            continue

        glb_info = info.get("glb") or info.get("gltf")
        if not glb_info or not glb_info.get("url"):
            print(f"WARN {item['model']}: no GLB/glTF archive returned by Sketchfab")
            continue

        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            archive_path = tmp_path / "model.bin"
            download_file(glb_info["url"], archive_path)
            extracted_glb: Path | None = None
            if zipfile.is_zipfile(archive_path):
                unzip_dir = tmp_path / "unzipped"
                with zipfile.ZipFile(archive_path) as zf:
                    zf.extractall(unzip_dir)
                glbs = sorted(unzip_dir.rglob("*.glb"))
                gltfs = sorted(unzip_dir.rglob("*.gltf"))
                if glbs:
                    extracted_glb = glbs[0]
                elif gltfs:
                    # Convert extracted .gltf + external .bin/textures cleanly into a self-contained binary .glb
                    converted_glb = tmp_path / f"{slug}.raw.glb"
                    ok, err = convert_gltf_to_glb(gltfs[0], converted_glb)
                    if ok:
                        extracted_glb = converted_glb
                    else:
                        print(f"WARN {item['model']}: gltf->glb copy failed ({err})")
            else:
                extracted_glb = archive_path

            if not extracted_glb or not extracted_glb.exists():
                print(f"WARN {item['model']}: downloaded archive contains no .glb/.gltf; Blender conversion required")
                continue

            shutil.copyfile(extracted_glb, raw_glb)
            if args.no_optimize:
                shutil.copyfile(raw_glb, public_glb)
                opt_used = False
            else:
                opt_used = optimize_to_public(raw_glb, public_glb)
            downloaded += 1
            print(
                f"OK {slug}.glb | raw={raw_glb.stat().st_size // 1024} KB "
                f"| public={public_glb.stat().st_size // 1024} KB | optimized={opt_used}"
            )

    if BUILD_REGISTRY_SCRIPT.exists():
        subprocess.run(
            [sys.executable, str(BUILD_REGISTRY_SCRIPT)],
            check=True,
            encoding="utf-8",
            errors="replace",
        )
    print(f"Completed sync run: {downloaded} vehicle GLB(s) synced.")


if __name__ == "__main__":
    main()
