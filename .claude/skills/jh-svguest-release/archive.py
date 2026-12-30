"""Archive an exact published svguest release on the user's Mac."""

import argparse
import hashlib
import json
import os
import re
import subprocess
import tempfile
from datetime import datetime
from pathlib import Path


ROOT = Path.home() / "a" / "proj" / "svguest4tb"
REPO = "JieqiangHe/svguest"


def release_command(action, tag, *options):
    return subprocess.check_output(["gh", "release", action, tag, "--repo", REPO, *options])


def destination(tag, published):
    if not ROOT.is_dir():
        raise SystemExit(f"Archive root unavailable: {ROOT}")
    matches = list(ROOT.glob(f"[0-9][0-9][0-9][0-9][0-9][0-9]_svguest_{tag}"))
    if len(matches) > 1 or any(p.is_symlink() or not p.is_dir() for p in matches):
        raise SystemExit(f"Check existing archive paths for {tag}: {matches}")
    if matches:
        return matches[0]
    local_date = datetime.fromisoformat(published.replace("Z", "+00:00")).astimezone()
    return ROOT / f"{local_date:%y%m%d}_svguest_{tag}"


def release_files(tag, release, folder, source):
    assets = {a["name"]: a for a in release["assets"]}
    files = {}
    records = []
    for name in (f"app_{tag}.html", f"svguest_{tag}.plugin"):
        asset = assets.get(name)
        if not asset or asset["state"] != "uploaded" or not asset["size"]:
            raise SystemExit(f"Missing or incomplete GitHub asset: {name}")
        candidate = source / name if source and (source / name).is_file() else folder / name
        data = candidate.read_bytes() if candidate.is_file() else None
        digest = asset.get("digest")
        if data is None or not digest:
            downloaded = release_command("download", tag, "--pattern", name, "--output", "-")
            if data is not None and data != downloaded:
                raise SystemExit(f"Different from GitHub: {candidate}")
            data = downloaded
        actual = "sha256:" + hashlib.sha256(data).hexdigest()
        if len(data) != asset["size"] or (digest and digest != actual):
            raise SystemExit(f"Size or SHA-256 mismatch for {name} from {candidate}")
        files[name] = data
        records.append(dict(name=name, size=len(data), digest=actual))

    manifest = {k: release[k] for k in ("tagName", "url", "isDraft", "isPrerelease")}
    manifest["assets"] = records
    files["sgrelease.json"] = (json.dumps(manifest, sort_keys=True, separators=(",", ":")) + "\n").encode()
    return files


def save(folder, files):
    for name, data in files.items():
        path = folder / name
        if path.is_symlink() or (path.exists() and path.read_bytes() != data):
            raise SystemExit(f"Archive conflict, existing file preserved: {path}")
    folder.mkdir(exist_ok=True)
    # Stage on the same filesystem. Linking a completed file cannot overwrite a concurrent writer.
    with tempfile.TemporaryDirectory(dir=folder) as staging:
        for name, data in files.items():
            target = folder / name
            if not target.exists():
                staged = Path(staging) / name
                staged.write_bytes(data)
                os.link(staged, target)
            if target.read_bytes() != data:
                raise SystemExit(f"Archive copy differs: {target}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tag")
    parser.add_argument("--source", type=Path, help="Directory containing the uploaded files")
    parser.add_argument("--images", type=Path, nargs=2, metavar=("EN_PNG", "ZH_JPEG"))
    args = parser.parse_args()
    tag = args.tag
    if not re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+", tag):
        parser.error("Expected a release tag such as v1.40.1")
    fields = "tagName,url,isDraft,isPrerelease,publishedAt,assets"
    release = json.loads(release_command("view", tag, "--json", fields))
    if release["tagName"] != tag or release["isDraft"] or release["isPrerelease"] or not release["publishedAt"]:
        raise SystemExit(f"Expected a published production release for {tag}")
    folder = destination(tag, release["publishedAt"])
    files = release_files(tag, release, folder, args.source)
    if args.images:
        card, poster = args.images
        minor = tag[1:].rsplit(".", 1)[0]
        if card.name != "whatsnew-en-dark.png" or not poster.match(f"svguest-{minor}-*-dark.jpg"):
            parser.error(f"Expected whatsnew-en-dark.png and svguest-{minor}-<feature>-dark.jpg")
        for image in args.images:
            files[image.name] = image.read_bytes()
            if not files[image.name]:
                raise SystemExit(f"Empty artwork: {image}")
    save(folder, files)
    print(folder)


if __name__ == "__main__":
    main()
